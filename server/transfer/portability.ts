import { type DB, now } from '../core/db.ts'
import { AppError } from '../core/errors.ts'

const TABLES = [
  'works',
  'external_ids',
  'aliases',
  'units',
  'entries',
  'events',
  'captures',
  'ignored',
  'subscriptions',
] as const
/** Llegaron después: un respaldo anterior no las trae. */
const LISTS = ['lists', 'list_items'] as const
const MUSIC = ['albums', 'songs', 'listens'] as const
const MINE = 'select work_id from entries where user_id=?'

/** Todo lo del usuario, en un formato legible y restaurable. No incluye contraseña, sesiones ni tokens. */
export function exportAll(db: DB, userId: number) {
  const out: Record<string, any> = { app: 'voyen', version: 1, exportedAt: now(), kinds: db.all('select * from kinds') }
  for (const t of TABLES)
    out[t] =
      t === 'works'
        ? db.all(`select * from works where id in (${MINE})`, userId)
        : ['external_ids', 'aliases', 'units'].includes(t)
          ? db.all(`select * from ${t} where work_id in (${MINE})`, userId)
          : db.all(`select * from ${t} where user_id=?`, userId)
  out.lists = db.all('select * from lists where user_id=?', userId)
  out.list_items = db.all('select i.* from list_items i join lists l on l.id=i.list_id where l.user_id=?', userId)
  out.pages = db.all(`select * from pages where work_id in (${MINE})`, userId)
  for (const t of MUSIC) out[t] = db.all(`select * from ${t} where user_id=?`, userId)
  return out
}

/** Reemplaza la biblioteca actual por la del archivo. Todo o nada. */
export function restoreAll(db: DB, userId: number, d: any) {
  if (d?.app !== 'voyen' || d.version !== 1 || TABLES.some(t => !Array.isArray(d[t])))
    throw new AppError(422, 'No es un respaldo de Voyen')
  const cols = Object.fromEntries(
    ['kinds', 'pages', ...TABLES, ...LISTS, ...MUSIC].map(t => [
      t,
      new Set(db.all(`pragma table_info(${t})`).map(c => c.name as string)),
    ]),
  )
  const ids = new Map<number, number>()
  const insert = (t: string, r: any, verb = 'insert') => {
    const k = Object.keys(r).filter(c => cols[t].has(c)),
      v = k.map(c => r[c])
    if (v.some(x => x !== null && typeof x !== 'string' && typeof x !== 'number'))
      throw new AppError(422, 'El respaldo tiene datos dañados')
    return db.run(`${verb} into ${t}(${k.join(',')}) values(${k.map(() => '?').join(',')})`, ...v)
  }
  try {
    return db.tx(() => {
      db.run('delete from entries where user_id=?', userId)
      db.run('delete from works where user_id=?', userId)
      for (const t of ['captures', 'ignored', 'subscriptions', 'lists', 'shares', 'listens', 'songs', 'albums'])
        db.run(`delete from ${t} where user_id=?`, userId)
      for (const k of d.kinds ?? []) insert('kinds', k, 'insert or ignore')
      for (const { id, ...w } of d.works)
        ids.set(
          id,
          Number(insert('works', { ...w, user_id: userId, cover_file: null, backdrop_file: null }).lastInsertRowid),
        )
      const at = (r: any) => {
        const w = ids.get(r.work_id)
        if (!w) throw new AppError(422, 'El respaldo tiene datos dañados')
        return w
      }
      for (const t of ['external_ids', 'aliases', 'units'])
        for (const r of d[t]) insert(t, { ...r, work_id: at(r) }, 'insert or ignore')
      for (const r of d.pages ?? [])
        if (/^https?:\/\//i.test(r.url)) insert('pages', { ...r, work_id: at(r) }, 'insert or ignore')
      for (const r of d.entries) insert('entries', { ...r, user_id: userId, work_id: at(r) })
      for (const { id, ...r } of d.events) insert('events', { ...r, user_id: userId, work_id: at(r) })
      for (const { id, ...r } of d.captures) insert('captures', { ...r, user_id: userId })
      for (const r of d.ignored) insert('ignored', { ...r, user_id: userId })
      for (const { id, ...r } of d.subscriptions) insert('subscriptions', { ...r, user_id: userId })
      const listIds = new Map<number, number>()
      for (const { id, ...r } of d.lists ?? [])
        listIds.set(id, Number(insert('lists', { ...r, user_id: userId }).lastInsertRowid))
      for (const r of d.list_items ?? [])
        if (listIds.has(r.list_id)) insert('list_items', { ...r, list_id: listIds.get(r.list_id)!, work_id: at(r) })
      const albums = new Map<number, number>(),
        songs = new Map<number, number>()
      for (const { id, ...r } of d.albums ?? [])
        albums.set(id, Number(insert('albums', { ...r, user_id: userId, cover_file: null }).lastInsertRowid))
      for (const { id, ...r } of d.songs ?? [])
        songs.set(
          id,
          Number(insert('songs', { ...r, user_id: userId, album_id: albums.get(r.album_id) ?? null }).lastInsertRowid),
        )
      for (const { id, ...r } of d.listens ?? [])
        if (songs.has(r.song_id)) insert('listens', { ...r, user_id: userId, song_id: songs.get(r.song_id)! })
      return { works: d.works.length, events: d.events.length }
    })
  } catch (e) {
    throw e instanceof AppError ? e : new AppError(422, 'El respaldo tiene datos dañados')
  }
}

export function exportCsv(db: DB, userId: number) {
  const cell = (v: unknown) => {
    let s = v == null ? '' : String(v)
    if (/^[=+\-@\t\r]/.test(s) && typeof v === 'string') s = `'${s}` // evita que Excel lo ejecute como fórmula
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const rows = db.all(
    `select v.at,v.day,w.kind,w.title,w.year,v.season,v.number_from,v.number,v.label,round(v.minutes) minutes,v.platform,v.device,v.companions,v.note,e.rating,v.url,v.source,v.rating entry_rating,e.saga
    from events v join works w on w.id=v.work_id join entries e on e.work_id=v.work_id and e.user_id=v.user_id where v.user_id=? order by v.at`,
    userId,
  )
  const head = [
    'at',
    'day',
    'kind',
    'title',
    'year',
    'season',
    'number_from',
    'number',
    'label',
    'minutes',
    'platform',
    'device',
    'companions',
    'note',
    'rating',
    'url',
    'source',
    'entry_rating',
    'saga',
  ]
  return '\uFEFF' + [head.join(','), ...rows.map(r => head.map(h => cell(r[h])).join(','))].join('\r\n')
}
