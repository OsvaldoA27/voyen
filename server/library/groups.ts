import type { DB, Row } from '../core/db.ts'
import { SELECT, card, type Card } from './library.ts'
import { norm } from '../core/text.ts'

export type Relation = {
  provider: string
  externalId: string
  kind: string
  title: string
  year?: number | null
  role: 'before' | 'after' | 'adaptation' | 'related'
}
export type Group = { name: string; count: number; minutes: number; items: Card[] }
const FLIP = { before: 'after', after: 'before', adaptation: 'adaptation', related: 'related' } as const
const key = (x: Pick<Relation, 'provider' | 'externalId'>) => `${x.provider}:${x.externalId}`

/** Todo lo que cuenta la misma historia: lo que dicen las fuentes, en ambos sentidos, más tu saga. */
export function relatedTo(db: DB, userId: number, row: Row) {
  const mine = db.all(
      'select provider,external_id externalId from external_ids where work_id=?',
      row.work_id,
    ) as unknown as Relation[],
    keys = new Set(mine.map(key))
  const owned = new Map<string, number>(
    db
      .all(
        'select x.provider,x.external_id externalId,x.work_id from external_ids x join entries e on e.work_id=x.work_id and e.user_id=?',
        userId,
      )
      .map(x => [key(x as unknown as Relation), x.work_id]),
  )
  const have = new Map<number, Relation['role']>()
  const missing: Relation[] = []
  for (const r of JSON.parse(row.relations) as Relation[]) {
    const id = owned.get(key(r))
    if (id === row.work_id) continue
    id ? have.set(id, r.role) : missing.push(r)
  }
  for (const w of db.all(`${SELECT} and w.relations<>'[]' and w.id<>?`, userId, row.work_id)) {
    const r = (JSON.parse(w.relations) as Relation[]).find(r => keys.has(key(r)))
    if (r && !have.has(w.work_id)) have.set(w.work_id, FLIP[r.role])
  }
  if (row.saga)
    for (const w of db.all(
      'select work_id from entries where user_id=? and saga=? collate nocase and work_id<>?',
      userId,
      row.saga,
      row.work_id,
    ))
      if (!have.has(w.work_id)) have.set(w.work_id, 'related')
  const order = ['before', 'after', 'adaptation', 'related'],
    by = (a: { role: Relation['role']; year?: number | null }, b: { role: Relation['role']; year?: number | null }) =>
      order.indexOf(a.role) - order.indexOf(b.role) || (a.year ?? 9999) - (b.year ?? 9999)
  return {
    owned: [...have].map(([id, role]) => ({ ...card(db, db.get(`${SELECT} and w.id=?`, userId, id)!), role })).sort(by),
    missing: missing.sort(by).slice(0, 12),
  }
}

/** Biblioteca agrupada. Una obra vista en dos plataformas aparece en ambas. */
export function groups(db: DB, userId: number, by: 'platform' | 'saga'): Group[] {
  const cards = (ids: number[], max: number) =>
    ids.slice(0, max).map(id => card(db, db.get(`${SELECT} and w.id=?`, userId, id)!))
  if (by === 'platform') {
    const m = new Map<string, { name: string; ids: number[]; minutes: number }>()
    for (const r of db.all(
      'select platform,work_id,sum(minutes) minutes from events where user_id=? and platform is not null group by platform,work_id order by max(coalesce(at,created_at)) desc',
      userId,
    )) {
      const k = r.platform.toLowerCase(),
        g = m.get(k) ?? { name: r.platform as string, ids: [] as number[], minutes: 0 }
      if (!g.ids.includes(r.work_id)) g.ids.push(r.work_id)
      g.minutes += r.minutes
      m.set(k, g)
    }
    return [...m.values()]
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, 24)
      .map(g => ({ name: g.name, count: g.ids.length, minutes: g.minutes, items: cards(g.ids, 14) }))
  }
  // Saga: se unen las obras enlazadas entre sí, directa o indirectamente.
  const rows = db.all(
      'select e.work_id id,e.saga,w.title,w.year,w.relations,(select sum(minutes) from events v where v.user_id=e.user_id and v.work_id=e.work_id) minutes from entries e join works w on w.id=e.work_id where e.user_id=?',
      userId,
    ),
    parent = new Map<number, number>(rows.map(r => [r.id, r.id])),
    root = (x: number): number => (parent.get(x) === x ? x : root(parent.get(x)!)),
    first = new Map<string, number>(),
    join = (k: string, id: number) => (first.has(k) ? parent.set(root(id), root(first.get(k)!)) : first.set(k, id))
  for (const r of rows) if (r.saga) join(`saga:${norm(r.saga)}`, r.id)
  for (const x of db.all(
    'select x.provider,x.external_id externalId,x.work_id from external_ids x join entries e on e.work_id=x.work_id and e.user_id=?',
    userId,
  ))
    join(key(x as unknown as Relation), x.work_id)
  for (const r of rows) for (const x of JSON.parse(r.relations) as Relation[]) join(key(x), r.id)
  const m = new Map<number, Row[]>()
  for (const r of rows) m.set(root(r.id), [...(m.get(root(r.id)) ?? []), r])
  return [...m.values()]
    .filter(g => g.length > 1)
    .map(g => ({
      // Sin nombre propio, el título más corto suele ser el de la historia.
      name: g.find(r => r.saga)?.saga ?? g.map(r => r.title as string).sort((a, b) => a.length - b.length)[0],
      count: g.length,
      minutes: g.reduce((s, r) => s + (r.minutes ?? 0), 0),
      items: cards(
        g.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999)).map(r => r.id),
        40,
      ),
    }))
    .sort((a, b) => b.minutes - a.minutes)
}
