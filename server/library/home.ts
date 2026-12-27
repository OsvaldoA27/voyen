import { type DB, now } from '../core/db.ts'
import { localDay } from '../core/text.ts'
import { entryRow } from './works.ts'
import { card, type Card, SELECT } from './card.ts'
import { history } from './history.ts'
import { tzOf } from '../core/config.ts'
import { misread } from '../transfer/repair.ts'

/** Lo que hacías este mismo día en otros años, una vez por obra. Los canales no: son ruido. */
const memories = (db: DB, userId: number, today: string) =>
  db
    .all(
      `select v.work_id w, max(v.day) day from events v join works w on w.id=v.work_id
      where v.user_id=? and substr(v.day,6)=? and v.day<? and w.kind<>'channel' group by v.work_id order by day desc limit 8`,
      userId,
      today.slice(5),
      today,
    )
    .map(r => ({ ...card(db, entryRow(db, userId, r.w), today), day: r.day as string }))

export function home(db: DB, userId: number) {
  const today = localDay(now(), tzOf(db, userId))
  const active = db
    .all(`${SELECT} and e.status='active' order by e.updated_at desc limit 400`, userId)
    .map(r => card(db, r, today))
  const upcoming = db.all(
    `select u.season,u.number,u.title as episode,min(u.air_date) as date,w.id,w.title,w.kind from units u join works w on w.id=u.work_id
    join entries e on e.work_id=w.id and e.user_id=? where e.status in ('active','planned') and u.air_date>=? and u.season>0 group by w.id order by date limit 12`,
    userId,
    today,
  )
  const planned = db
    .all(`${SELECT} and e.status='planned' order by e.created_at desc limit 12`, userId)
    .map(r => card(db, r, today))
  const going = active.filter(c => !c.progress.upToDate && c.kind !== 'channel')
  return {
    featured: featured(db, userId, going, today),
    // Inicio enseña veinte; el resto está en la biblioteca.
    continue: going.slice(0, 24),
    continueTotal: going.length,
    upToDate: active.filter(c => c.progress.upToDate && c.kind !== 'channel').length,
    upcoming,
    planned,
    pending: db.get('select count(*) n from captures where user_id=?', userId)!.n as number,
    suggested: db.get('select count(*) n from suggestions where user_id=?', userId)!.n as number,
    recent: history(db, userId, { limit: 6 }).items,
    memories: memories(db, userId, today),
    misread: misread(db, userId).series.reduce((n, g) => n + (g.on ? g.count : 0), 0),
    empty: !db.get('select 1 from entries where user_id=?', userId),
    start: start(db, userId),
  }
}

/** Qué ha probado un perfil nuevo. Pasado el primer mes ya no se ofrece. */
function start(db: DB, userId: number) {
  if (db.get('select created_at c from users where id=?', userId)!.c < new Date(Date.now() - 30 * 864e5).toISOString())
    return null
  const some = (sql: string) => !!db.get(sql, userId)
  return {
    added: some('select 1 from entries where user_id=?'),
    logged: some('select 1 from events where user_id=?'),
    imported: some(
      "select 1 from events where user_id=? and source in ('netflix','youtube','letterboxd','goodreads','myanimelist','trakt','tvtime')",
    ),
    connected: some("select 1 from tokens where user_id=? and scope='app'"),
  }
}

export type Reason = 'last' | 'new' | 'ending' | 'idle' | 'planned' | 'active'

/**
 * Lo que conviene ver primero, no lo último agregado: donde te quedaste, episodios recién salidos,
 * lo que está por terminar, lo que dejaste olvidado y un pendiente que cambia cada día.
 */
export function featured(db: DB, userId: number, going: Card[], today: string) {
  const out: (Card & { reason: Reason; genres: string[]; summary: string | null })[] = [],
    ago = (n: number) => new Date(Date.parse(today) - n * 864e5).toISOString().slice(0, 10)
  const put = (reason: Reason, c?: Card) => {
    if (c && out.length < 6 && !out.some(x => x.id === c.id)) {
      const w = db.get('select summary, genres from works where id=?', c.id)!
      out.push({ ...c, reason, genres: JSON.parse(w.genres), summary: w.summary })
    }
  }
  // Una portada vacía no invita a nada: lo que no tiene imagen se queda en la fila de abajo.
  const art = going.filter(c => c.backdrop || c.cover),
    pool = art.length ? art : going
  const free = () => pool.filter(c => !out.some(x => x.id === c.id))
  put('last', pool[0])
  for (const c of free()
    .filter(c => c.progress.next?.date && c.progress.next.date >= ago(14))
    .sort((a, b) => b.progress.next!.date!.localeCompare(a.progress.next!.date!))
    .slice(0, 2))
    put('new', c)
  put(
    'ending',
    free()
      .filter(c => (c.progress.percent ?? 0) >= 80)
      .sort((a, b) => b.progress.percent! - a.progress.percent!)[0],
  )
  put(
    'idle',
    free()
      .filter(c => c.progress.seen && c.updatedAt.slice(0, 10) < ago(30))
      .sort((a, b) => b.progress.minutes - a.progress.minutes)[0],
  )
  const planned = db.all(
    `${SELECT} and e.status='planned' order by w.backdrop_url is null, w.cover_url is null, e.created_at limit 30`,
    userId,
  )
  if (planned.length) put('planned', card(db, planned[Math.floor(Date.parse(today) / 864e5) % planned.length], today))
  for (const c of free()) if (out.length < 5) put('active', c)
  return out
}
