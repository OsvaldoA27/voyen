import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { type DB, now, perDb } from '../core/db.ts'
import { shrink } from '../sources/jobs.ts'
import { tzOf } from '../core/config.ts'
import { fetchJson, patient, safeGet } from '../core/net.ts'
import { localDay, norm } from '../core/text.ts'

/** Una reproducción, venga de donde venga. `at` es cuando empezó. */
export type Listen = {
  at: string
  title: string
  artist: string
  album?: string | null
  /** Lo que sonó de verdad; si no se sabe, lo que dura; si tampoco, una estimación. */
  seconds?: number | null
  coverUrl?: string | null
  /** Cuando un mismo envío trae más de una fuente. */
  source?: string
}
/** Una canción sin duración conocida cuenta como tres minutos y medio. */
const TYPICAL = 210
/** Dos servicios anotan la misma reproducción con minutos de diferencia: uno al empezar y otro al acabar. */
const SAME = 10 * 60e3

/** "Rosalía feat. Travis Scott" cuenta para Rosalía. El nombre completo se conserva en la canción. */
export const mainArtist = (a: string) => a.split(/\s+[([]?(?:feat|ft|featuring)\b\.?\s/i)[0].trim() || a
const tidy = (s: string, max = 300) => s.trim().slice(0, max)

/** Anota reproducciones. Repetir el envío, o traer lo mismo de otra fuente, no duplica. */
export function addListens(db: DB, userId: number, rows: Listen[], from: string) {
  const tz = tzOf(db, userId),
    out = { added: 0, duplicates: 0, skipped: 0 },
    limit = Date.now() + 864e5
  db.tx(() => {
    for (const r of rows) {
      const source = r.source ?? from,
        t = Date.parse(r.at),
        title = tidy(r.title ?? ''),
        artist = tidy(r.artist ?? '')
      if (!title || !artist || Number.isNaN(t) || t > limit || t < 0) {
        out.skipped++
        continue
      }
      const at = new Date(t).toISOString(),
        who = norm(mainArtist(artist)),
        key = `${who}|${norm(title)}`,
        album = tidy(r.album ?? '')
      let song = db.get('select id,seconds,album_id from songs where user_id=? and key=?', userId, key)
      const albumId = album
        ? saveAlbum(db, userId, `${who}|${norm(album)}`, album, mainArtist(artist), r.coverUrl)
        : null
      if (!song) {
        const id = Number(
          db.run(
            'insert into songs(user_id,key,title,artist,artist_key,album_id) values(?,?,?,?,?,?)',
            userId,
            key,
            title,
            artist,
            who,
            albumId,
          ).lastInsertRowid,
        )
        song = { id, seconds: null, album_id: albumId }
      } else if (albumId && !song.album_id) db.run('update songs set album_id=? where id=?', albumId, song.id)
      const known = db.get(
        'select 1 from listens where user_id=? and song_id=? and source<>? and at between ? and ?',
        userId,
        song.id,
        source,
        new Date(t - SAME).toISOString(),
        new Date(t + SAME).toISOString(),
      )
      if (known) {
        out.duplicates++
        continue
      }
      const secs = r.seconds && r.seconds > 0 ? Math.min(r.seconds, 36e3) : null
      if (secs && secs > (song.seconds ?? 0)) db.run('update songs set seconds=? where id=?', secs, song.id)
      const { changes } = db.run(
        'insert or ignore into listens(user_id,song_id,at,day,seconds,estimated,source) values(?,?,?,?,?,?,?)',
        userId,
        song.id,
        at,
        localDay(at, tz),
        secs ?? song.seconds ?? TYPICAL,
        +!secs,
        source,
      )
      changes ? out.added++ : out.duplicates++
    }
  })
  return out
}
function saveAlbum(db: DB, userId: number, key: string, title: string, artist: string, cover?: string | null) {
  const url = cover && /^https:\/\//i.test(cover) && cover.length < 1000 ? cover : null,
    a = db.get('select id,cover_url from albums where user_id=? and key=?', userId, key)
  if (!a)
    return Number(
      db.run(
        'insert into albums(user_id,key,title,artist,cover_url) values(?,?,?,?,?)',
        userId,
        key,
        title,
        artist,
        url,
      ).lastInsertRowid,
    )
  if (url && !a.cover_url) db.run('update albums set cover_url=? where id=?', url, a.id)
  return a.id as number
}

/** Lo que ya se había anotado, para decirlo antes de importar. Solo mira las repeticiones exactas. */
export function previewListens(db: DB, userId: number, rows: Listen[]) {
  const artists = new Set<string>()
  let from = '',
    to = '',
    seconds = 0
  for (const r of rows) {
    artists.add(norm(mainArtist(tidy(r.artist))))
    const d = r.at.slice(0, 10)
    if (!from || d < from) from = d
    if (d > to) to = d
    seconds += r.seconds ?? TYPICAL
  }
  return { listens: rows.length, artists: artists.size, minutes: seconds / 60, from: from || null, to: to || null }
}

// ---------- Lo que suena ahora ----------

type Playing = { title: string; artist: string; album: string | null; until: number }
// Solo en memoria: al reiniciar, lo que sonaba ya no importa.
const playing = perDb(() => new Map<number, Playing>())
export const setPlaying = (db: DB, userId: number, l: Omit<Listen, 'at'>) =>
  playing(db).set(userId, {
    title: tidy(l.title),
    artist: tidy(l.artist),
    album: l.album ? tidy(l.album) : null,
    until: Date.now() + Math.min(l.seconds || 600, 3600) * 1000,
  })
export const playingNow = (db: DB, userId: number) => {
  const p = playing(db).get(userId)
  if (!p || p.until < Date.now()) return null
  const { until, ...x } = p
  return x
}

// ---------- Consultas ----------

export type Span = { period?: string; artist?: string }
/** '' es todo; '7', '30' y '365', los últimos días; '2026', ese año. */
function range(period: string, today: string) {
  if (/^\d{4}$/.test(period)) return { from: `${period}-01-01`, to: `${period}-12-31` }
  const n = +period
  if (!n) return null
  const day = (back: number) => new Date(Date.parse(today) - back * 864e5).toISOString().slice(0, 10)
  return { from: day(n - 1), to: today, before: { from: day(2 * n - 1), to: day(n) } }
}
const FROM = 'from listens l join songs s on s.id=l.song_id'
export function music(db: DB, userId: number, { period = '', artist }: Span = {}) {
  const today = localDay(now(), tzOf(db, userId)),
    span = range(period, today),
    who = artist ? norm(mainArtist(artist)) : ''
  const where = (r?: { from: string; to: string } | null) => ({
    sql: `where l.user_id=?${r ? ' and l.day between ? and ?' : ''}${who ? ' and s.artist_key=?' : ''}`,
    p: [userId, ...(r ? [r.from, r.to] : []), ...(who ? [who] : [])] as (string | number)[],
  })
  const w = where(span),
    q = (sql: string) => db.all(sql.replace('$W', w.sql), ...w.p)
  const total = q(
    `select coalesce(sum(l.seconds),0)/60 minutes, count(*) plays, count(distinct l.song_id) songs,
    count(distinct s.artist_key) artists, coalesce(sum(case when l.estimated=1 then l.seconds end),0)/60 guess ${FROM} $W`,
  )[0]
  const past = span?.before && where(span.before)
  const topAlbums = q(
    `select a.id, a.title, a.artist, sum(l.seconds)/60 minutes, count(*) plays, a.cover_url is not null cover,
    a.cover_url is null and a.tried_at is null looking
    ${FROM} join albums a on a.id=s.album_id $W group by a.id order by plays desc, minutes desc limit 18`,
  )
  const names = db.all(
    'select artist, artist_key k, count(*) n from songs where user_id=? group by artist_key, artist order by n',
    userId,
  )
  const shown = new Map(names.map(r => [r.k as string, mainArtist(r.artist)]))
  const topArtists = q(
    `select s.artist_key k, sum(l.seconds)/60 minutes, count(*) plays, count(distinct l.song_id) songs ${FROM} $W group by 1 order by plays desc, minutes desc limit 12`,
  ).map(({ k, ...r }) => ({ ...r, name: shown.get(k)! }))
  const topSongs = q(
    `select s.id, s.title, s.artist, s.album_id album, count(*) plays, sum(l.seconds)/60 minutes ${FROM} $W group by s.id order by plays desc, minutes desc limit 12`,
  )
  // A quién oíste por primera vez en este periodo.
  const fresh = span
    ? (db.get(
        `select count(*) n from (select s.artist_key, min(l.day) d ${FROM} where l.user_id=? group by 1) where d between ? and ?`,
        userId,
        span.from,
        span.to,
      )!.n as number)
    : null
  return {
    period,
    artist: who ? (shown.get(who) ?? artist!) : null,
    ...(total as { minutes: number; plays: number; songs: number; artists: number; guess: number }),
    before: past
      ? (db.get(`select coalesce(sum(l.seconds),0)/60 m ${FROM} ${past.sql}`, ...past.p)!.m as number)
      : null,
    fresh,
    first: who
      ? ((db.get(`select min(l.day) d ${FROM} where l.user_id=? and s.artist_key=?`, userId, who)?.d as string) ?? null)
      : null,
    days: q(`select l.day, sum(l.seconds)/60 minutes ${FROM} $W group by l.day order by l.day`),
    years: db
      .all('select distinct substr(day,1,4) y from listens where user_id=? order by y desc', userId)
      .map(r => r.y as string),
    topArtists: topArtists as { name: string; minutes: number; plays: number; songs: number }[],
    topAlbums: topAlbums as {
      id: number
      title: string
      artist: string
      minutes: number
      plays: number
      cover: number
      looking: number
    }[],
    topSongs: topSongs as {
      id: number
      title: string
      artist: string
      album: number | null
      plays: number
      minutes: number
    }[],
    playing: playingNow(db, userId),
  }
}
export const hasMusic = (db: DB, userId: number) => !!db.get('select 1 from listens where user_id=? limit 1', userId)

export function recent(db: DB, userId: number, o: { before?: string; artist?: string; limit?: number } = {}) {
  const [at, id] = (o.before ?? '').split('_'),
    limit = Math.min(o.limit ?? 25, 200),
    p: (string | number)[] = [userId]
  let sql = `select l.id, l.at, l.day, l.source, s.title, s.artist, a.title album, s.album_id albumId, a.cover_url is not null cover ${FROM} left join albums a on a.id=s.album_id where l.user_id=?`
  if (o.artist) {
    sql += ' and s.artist_key=?'
    p.push(norm(mainArtist(o.artist)))
  }
  if (at) {
    sql += ' and (l.at<? or (l.at=? and l.id<?))'
    p.push(at, at, +id || 0)
  }
  const items = db.all(`${sql} order by l.at desc, l.id desc limit ?`, ...p, limit) as {
    id: number
    at: string
    day: string
    source: string
    title: string
    artist: string
    album: string | null
    albumId: number | null
    cover: number
  }[]
  const last = items.at(-1)
  return { items, next: items.length === limit && last ? `${last.at}_${last.id}` : null }
}
/** Quita una reproducción, o todas las de una canción. Lo que queda sin uso se va también. */
export function removeListen(db: DB, userId: number, id: number, all = false) {
  return db.tx(() => {
    const l = db.get('select song_id s from listens where id=? and user_id=?', id, userId)
    if (!l) return 0
    const { changes } = all
      ? db.run('delete from listens where user_id=? and song_id=?', userId, l.s)
      : db.run('delete from listens where id=?', id)
    prune(db, userId)
    return Number(changes)
  })
}
export function clearMusic(db: DB, userId: number) {
  db.tx(() => {
    for (const t of ['listens', 'songs', 'albums']) db.run(`delete from ${t} where user_id=?`, userId)
  })
}
const prune = (db: DB, userId: number) => {
  db.run('delete from songs where user_id=? and not exists(select 1 from listens l where l.song_id=songs.id)', userId)
  db.run('delete from albums where user_id=? and not exists(select 1 from songs s where s.album_id=albums.id)', userId)
}

// ---------- Portadas de discos ----------

const looking = perDb((): { now: Promise<void> | null } => ({ now: null }))
/** Busca en MusicBrainz la portada de lo que se está viendo y no la trae. De a una por segundo, como pide su servicio. */
export function findCovers(db: DB, ids: number[]) {
  const l = looking(db)
  return (l.now ??= patient
    .run(true, async () => {
      for (const id of ids) {
        const a = db.get('select title,artist from albums where id=? and cover_url is null and tried_at is null', id)
        if (!a) continue
        const quote = (s: string) => `"${s.replace(/[\\"]/g, ' ')}"`
        let url: string | null = null
        try {
          const r = await fetchJson(
            `https://musicbrainz.org/ws/2/release-group/?fmt=json&limit=5&query=${encodeURIComponent(`releasegroup:${quote(a.title)} AND artist:${quote(a.artist)}`)}`,
          )
          // Solo una coincidencia clara: una portada equivocada es peor que ninguna.
          const hit = (r['release-groups'] ?? []).find((g: any) => g.score >= 90 && norm(g.title) === norm(a.title))
          if (hit) url = `https://coverartarchive.org/release-group/${hit.id}/front-500`
        } catch {
          return // Sin red no se marca como buscada.
        }
        db.run('update albums set cover_url=?, tried_at=? where id=?', url, now(), id)
      }
    })
    .finally(() => (l.now = null)))
}

const inflight = perDb(() => new Map<number, Promise<string | null>>())
export function albumArt(db: DB, dir: string, userId: number, id: number): Promise<string | null> {
  const a = db.get('select cover_url url,cover_file file from albums where id=? and user_id=?', id, userId)
  if (a?.file && existsSync(join(dir, a.file))) return Promise.resolve(join(dir, a.file))
  if (!a?.url) return Promise.resolve(null)
  const cur = inflight(db).get(id)
  if (cur) return cur
  const p = patient
    .run(true, async () => {
      const { body } = await safeGet(a.url, { maxBytes: 8e6, accept: /^image\/(jpeg|png|webp|gif|avif)$/ })
      const small = await shrink(body, 'cover')
      // El disco o la cuenta pudieron borrarse mientras bajaba.
      if (!db.get('select 1 from albums where id=?', id)) return null
      mkdirSync(dir, { recursive: true })
      // El número se reutiliza al borrar: la fecha evita enseñar la portada de otro disco.
      const f = `disco-${id}-${Date.now().toString(36)}.webp`
      writeFileSync(join(dir, f), small)
      db.run('update albums set cover_file=? where id=?', f, id)
      return join(dir, f)
    })
    .catch(() => {
      // No hay portada en esa dirección: no se vuelve a pedir en cada visita.
      db.run('update albums set cover_url=null, tried_at=? where id=?', now(), id)
      return null
    })
    // Con la cuenta cerrada tampoco hay dónde anotarlo.
    .catch(() => null)
    .finally(() => inflight(db).delete(id))
  inflight(db).set(id, p)
  return p
}
