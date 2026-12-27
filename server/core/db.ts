import { DatabaseSync, type SQLInputValue, type StatementSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

// Cada elemento es una migración; nunca se edita una ya publicada, se agrega otra.
const MIGRATIONS = [
  `
create table users (
  id integer primary key, username text not null unique collate nocase, password_hash text not null,
  settings text not null default '{}', created_at text not null
);
create table sessions (token_hash text primary key, user_id integer not null references users on delete cascade, expires_at text not null);
create table tokens (
  id integer primary key, user_id integer not null references users on delete cascade, name text not null,
  token_hash text not null unique, created_at text not null, last_used_at text
);
create table kinds (
  slug text primary key, label text not null, plural text not null, unit text not null, mode text not null, minutes real not null
);
create table works (
  id integer primary key, kind text not null, title text not null, original_title text, year integer, creator text,
  cover_url text, cover_file text, summary text, runtime real, total real, ended integer, genres text not null default '[]',
  links text not null default '[]', watch text not null default '[]', refreshed_at text, created_at text not null
);
create table external_ids (
  provider text not null, external_id text not null, work_id integer not null references works on delete cascade,
  primary key (provider, external_id)
);
create index external_ids_work on external_ids(work_id);
create table aliases (
  work_id integer not null references works on delete cascade, grp text not null, norm text not null,
  learned integer not null default 0, primary key (work_id, norm)
);
create index aliases_norm on aliases(norm, grp);
create table units (
  work_id integer not null references works on delete cascade, season integer not null, number real not null,
  title text, runtime real, air_date text, primary key (work_id, season, number)
);
create index units_air on units(air_date);
create table entries (
  user_id integer not null references users on delete cascade, work_id integer not null references works on delete cascade,
  status text not null, rating real, favorite integer not null default 0, notes text not null default '',
  tags text not null default '[]', resume_url text, drop_reason text, run integer not null default 1,
  created_at text not null, updated_at text not null, primary key (user_id, work_id)
);
create table events (
  id integer primary key, user_id integer not null, work_id integer not null, run integer not null default 1,
  season integer, number_from real, number real, label text, minutes real not null default 0, estimated integer not null default 1,
  at text, day text, platform text, device text, companions text, note text, url text,
  source text not null default 'manual', dedupe_key text, created_at text not null,
  foreign key (user_id, work_id) references entries(user_id, work_id) on delete cascade
);
create unique index events_dedupe on events(user_id, dedupe_key) where dedupe_key is not null;
create index events_work on events(user_id, work_id, run);
create index events_day on events(user_id, day);
create table captures (
  id integer primary key, user_id integer not null references users on delete cascade, kind text not null, title text not null,
  norm text not null, payload text not null, at text, dedupe_key text not null, created_at text not null,
  unique (user_id, dedupe_key)
);
create table ignored (user_id integer not null references users on delete cascade, norm text not null, primary key (user_id, norm));
create table subscriptions (
  id integer primary key, user_id integer not null references users on delete cascade, platform text not null,
  price real not null, currency text not null default 'MXN'
);
`,
  `
alter table works add column backdrop_url text;
alter table works add column backdrop_file text;
create index events_stats on events(user_id, day, platform, device, companions, minutes, estimated, work_id, number, number_from);
`,
  `
alter table works add column relations text not null default '[]';
alter table entries add column saga text;
alter table events add column rating real;
`,
  `create table config (key text primary key, value text not null);`,
  `
alter table tokens add column scope text not null default 'app';
create table ai_changes (
  id integer primary key, user_id integer not null references users on delete cascade, who text not null, action text not null,
  work_id integer references works on delete set null, title text not null, detail text not null, undo text not null,
  created_at text not null, undone_at text
);
create index ai_changes_user on ai_changes(user_id, id);
create index ai_changes_work on ai_changes(work_id);
drop index events_work;
create index events_work on events(user_id, work_id, run, platform, minutes);
create index events_at on events(user_id, at, id);
`,
  // Cada persona tiene su propia ficha: corregir, unir o borrar nunca toca la de otra (docs/09-decisiones.md, D1).
  `
alter table works add column user_id integer references users on delete cascade;
update works set user_id=(select min(user_id) from entries where work_id=works.id);
delete from works where user_id is null;
create index works_user on works(user_id);
create table external_ids_2 (
  work_id integer not null references works on delete cascade, provider text not null, external_id text not null,
  primary key (work_id, provider, external_id)
);
insert into external_ids_2 select work_id,provider,external_id from external_ids;
drop table external_ids;
alter table external_ids_2 rename to external_ids;
create index external_ids_key on external_ids(provider, external_id);
`,
  // Perfiles, listas, recomendaciones entre perfiles y enlaces públicos.
  `
alter table users add column name text not null default '';
alter table users add column role text not null default 'member';
alter table users add column pin_hash text;
alter table users add column color integer not null default 0;
update users set name=username;
update users set role='admin' where id=(select min(id) from users);
create table sessions_2 (
  token_hash text primary key, user_id integer references users on delete cascade, expires_at text not null,
  home integer not null default 0
);
insert into sessions_2(token_hash,user_id,expires_at) select token_hash,user_id,expires_at from sessions;
drop table sessions;
alter table sessions_2 rename to sessions;
alter table entries add column recommended_by text;
create table suggestions (
  id integer primary key, user_id integer not null references users on delete cascade,
  from_name text not null, item text not null, note text not null default '', created_at text not null
);
create index suggestions_user on suggestions(user_id);
create table lists (
  id integer primary key, user_id integer not null references users on delete cascade, name text not null,
  description text not null default '', created_at text not null, updated_at text not null
);
create index lists_user on lists(user_id);
create table list_items (
  list_id integer not null references lists on delete cascade, work_id integer not null references works on delete cascade,
  position integer not null, note text not null default '', primary key (list_id, work_id)
);
create index list_items_work on list_items(work_id);
create table shares (
  id integer primary key, user_id integer not null references users on delete cascade, code text not null unique,
  kind text not null, ref integer not null, options text not null default '{}', created_at text not null, expires_at text
);
create index shares_user on shares(user_id);
`,
  // SQLite reutiliza el número de lo borrado: sin esto, un enlace viejo enseñaría otra obra u otra lista.
  `
create trigger works_shares after delete on works begin delete from shares where kind='work' and ref=old.id; end;
create trigger lists_shares after delete on lists begin delete from shares where kind='list' and ref=old.id; end;
delete from shares where (kind='work' and ref not in (select id from works)) or (kind='list' and ref not in (select id from lists));
`,
  // Música: aparte de las obras. Miles de canciones no son miles de fichas (docs/09-decisiones.md, D24).
  `
create table albums (
  id integer primary key autoincrement, user_id integer not null references users on delete cascade, key text not null, title text not null,
  artist text not null, cover_url text, cover_file text, tried_at text, unique (user_id, key)
);
create table songs (
  id integer primary key, user_id integer not null references users on delete cascade, key text not null, title text not null,
  artist text not null, artist_key text not null, album_id integer references albums on delete set null, seconds real,
  unique (user_id, key)
);
create index songs_artist on songs(user_id, artist_key);
create index songs_album on songs(album_id);
create table listens (
  id integer primary key, user_id integer not null references users on delete cascade,
  song_id integer not null references songs on delete cascade, at text not null, day text not null, seconds real not null,
  estimated integer not null default 0, source text not null, unique (user_id, song_id, at)
);
create index listens_day on listens(user_id, day, song_id, seconds);
create index listens_at on listens(user_id, at);
create table links (
  id integer primary key autoincrement, user_id integer not null references users on delete cascade, kind text not null, name text not null,
  config text not null, cursor text not null default '', created_at text not null, synced_at text, error text
);
create index links_user on links(user_id);
`,
  // A dónde lleva cada episodio en cada servicio, según la lista del propio sitio.
  `
create table pages (
  work_id integer not null references works on delete cascade, season integer not null, number real not null,
  name text not null, url text not null, primary key (work_id, season, number, name)
) without rowid;
`,
  // Perfil público, reseñas y a quién se sigue. La reseña es otra cosa que las notas: esas nunca salen (D53).
  `
alter table entries add column review text not null default '';
alter table entries add column review_spoiler integer not null default 0;
alter table entries add column reviewed_at text;
alter table entries add column hidden integer not null default 0;
alter table lists add column public integer not null default 0;
create table public_profiles (
  user_id integer primary key references users on delete cascade, handle text not null unique collate nocase,
  live integer not null default 0, options text not null default '{}'
);
create table follows (
  id integer primary key autoincrement, user_id integer not null references users on delete cascade, url text not null,
  name text not null, color integer not null default 0, bio text not null default '', data text not null,
  news text not null default '[]', created_at text not null, checked_at text not null, error text,
  unique (user_id, url)
);
`,
]

export type DB = ReturnType<typeof openDb>
export type Row = Record<string, any>

/** `upTo` solo lo usan las pruebas, para partir de una base antigua. */
export function openDb(file: string, upTo = MIGRATIONS.length) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true })
  const raw = new DatabaseSync(file)
  raw.exec('pragma journal_mode=wal; pragma foreign_keys=on; pragma busy_timeout=5000; pragma synchronous=normal')
  const { user_version: v } = raw.prepare('pragma user_version').get() as { user_version: number }
  if (v > MIGRATIONS.length) throw new Error(`La base de datos es de una versión más nueva (${v}). Actualiza Voyen.`)
  let depth = 0
  // Preparar una consulta cuesta más que correrla, y una lista repite las mismas decenas de veces.
  const ready = new Map<string, StatementSync>()
  const prepare = (sql: string) => {
    let s = ready.get(sql)
    if (!s) {
      if (ready.size > 400) ready.clear()
      ready.set(sql, (s = raw.prepare(sql)))
    }
    return s
  }
  const db = {
    raw,
    get: (sql: string, ...p: SQLInputValue[]) => prepare(sql).get(...p) as Row | undefined,
    all: (sql: string, ...p: SQLInputValue[]) => prepare(sql).all(...p) as Row[],
    run: (sql: string, ...p: SQLInputValue[]) => prepare(sql).run(...p),
    // Anidable: solo la transacción externa confirma. `fn` debe ser síncrona.
    tx<T>(fn: () => T): T {
      if (depth) return fn()
      raw.exec('begin immediate')
      depth++
      try {
        const r = fn()
        raw.exec('commit')
        return r
      } catch (e) {
        raw.exec('rollback')
        throw e
      } finally {
        depth--
      }
    },
    close: () => raw.close(),
  }
  for (let i = v; i < upTo; i++)
    db.tx(() => {
      raw.exec(MIGRATIONS[i])
      raw.exec(`pragma user_version=${i + 1}`)
    })
  return db
}
export const now = () => new Date().toISOString()

/**
 * Estado en memoria de una base. En modo nube hay varias en el mismo proceso y sus números se repiten:
 * el perfil 1 de una no es el perfil 1 de otra.
 */
export function perDb<T>(make: () => T) {
  const all = new WeakMap<DB, T>()
  return (db: DB) => {
    let v = all.get(db)
    if (v === undefined) all.set(db, (v = make()))
    return v
  }
}
