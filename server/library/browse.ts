import type { DB } from '../core/db.ts'
import { norm } from '../core/text.ts'
import { card, SELECT } from './card.ts'

export type Filter = {
  kind?: string
  status?: string
  q?: string
  tag?: string
  platform?: string
  favorite?: boolean
  unrated?: boolean
  sort?: string
  limit?: number
  offset?: number
}

/** Un canal no se termina ni se califica. */
const UNRATED = "e.status='done' and e.rating is null and w.kind<>'channel'"

function filtered(userId: number, f: Filter) {
  const w: string[] = [],
    p: (string | number)[] = [userId]
  if (f.kind) {
    w.push('w.kind=?')
    p.push(f.kind)
  }
  if (f.status) {
    w.push('e.status=?')
    p.push(f.status)
  }
  if (f.favorite) w.push('e.favorite=1')
  if (f.unrated) w.push(UNRATED)
  if (f.tag) {
    w.push('exists(select 1 from json_each(e.tags) where value=?)')
    p.push(f.tag)
  }
  if (f.platform) {
    w.push('exists(select 1 from events v where v.user_id=e.user_id and v.work_id=e.work_id and v.platform=?)')
    p.push(f.platform)
  }
  if (f.q) {
    w.push(
      "(exists(select 1 from aliases a where a.work_id=w.id and instr(a.norm,?)) or instr(lower(coalesce(w.creator,'')),lower(?)))",
    )
    p.push(norm(f.q), f.q)
  }
  const order =
    (
      {
        title: 'w.title collate nocase',
        rating: 'e.rating is null, e.rating desc',
        year: 'w.year is null, w.year desc',
        added: 'e.created_at desc',
        oldest: 'e.created_at',
        release: `coalesce((select min(u.air_date) from units u where u.work_id=w.id and u.season>0 and u.air_date>=date('now')),'9999'), w.title collate nocase`,
      } as Record<string, string>
    )[f.sort ?? ''] ?? 'e.updated_at desc'
  return { where: w.length ? ' and ' + w.join(' and ') : '', order, p }
}

export function library(db: DB, userId: number, f: Filter) {
  const { where, order, p } = filtered(userId, f)
  const total = db.get(
    `select count(*) n from entries e join works w on w.id=e.work_id where e.user_id=?${where}`,
    ...p,
  )!.n as number
  const rows = db.all(`${SELECT}${where} order by ${order}, w.id limit ? offset ?`, ...p, f.limit ?? 60, f.offset ?? 0)
  return { total, items: rows.map(r => card(db, r)) }
}

/** La siguiente terminada sin calificar, de lo más reciente a lo más viejo, sin las que se saltaron. */
export function nextUnrated(db: DB, userId: number, skip: number[]) {
  const rows = db.all(
      `select w.id from entries e join works w on w.id=e.work_id where e.user_id=? and ${UNRATED}
      order by (select max(v.at) from events v where v.user_id=e.user_id and v.work_id=e.work_id) desc, e.updated_at desc, w.id`,
      userId,
    ),
    left = rows.filter(r => !skip.includes(r.id)),
    row = left[0] && db.get(`${SELECT} and w.id=?`, userId, left[0].id)
  return { total: left.length, next: row ? card(db, row) : null }
}

/** Solo los números, para seleccionar todo lo que cumple el filtro sin cargarlo. */
export function libraryIds(db: DB, userId: number, f: Filter, max: number) {
  const { where, order, p } = filtered(userId, f)
  return db
    .all(
      `select w.id from entries e join works w on w.id=e.work_id where e.user_id=?${where} order by ${order}, w.id limit ?`,
      ...p,
      max,
    )
    .map(r => r.id as number)
}
