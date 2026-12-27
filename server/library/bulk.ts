import { type DB, now } from '../core/db.ts'
import { AppError } from '../core/errors.ts'
import type { Status } from './kinds.ts'
import { entryRow, removeEntry } from './library.ts'
import { addToList } from './lists.ts'

export type Bulk =
  | { do: 'status'; status: Status }
  | { do: 'favorite'; on: boolean }
  | { do: 'tag' | 'untag'; tag: string }
  | { do: 'list'; list: number }
  | { do: 'remove' }
/** Cómo estaba lo que cambió de cada obra. Solo eso: deshacer no debe pisar lo que se editó después. */
export type Before = { id: number; status?: Status; favorite?: boolean; tags?: string[] }[]
export const MAX_BULK = 1000

/** Lo mismo sobre muchas obras. O se hace todo en todas, o nada. Devuelve cómo estaban. */
export const bulk = (db: DB, userId: number, ids: number[], actions: Bulk[]) =>
  db.tx(() => {
    const did = (...d: Bulk['do'][]) => actions.some(a => d.includes(a.do)),
      before = actions.map(a => apply(db, userId, ids, a))[0]
    return before.map(b => ({
      id: b.id,
      ...(did('status') && { status: b.status }),
      ...(did('favorite') && { favorite: b.favorite }),
      ...(did('tag', 'untag') && { tags: b.tags }),
    })) as Before
  })
function apply(db: DB, userId: number, ids: number[], a: Bulk): Before {
  const before: Before = []
  for (const id of new Set(ids)) {
    const e = entryRow(db, userId, id),
      tags = JSON.parse(e.tags || '[]') as string[]
    before.push({ id, status: e.status, favorite: !!e.favorite, tags })
    const set = (col: string, v: string | number) =>
      db.run(`update entries set ${col}=?, updated_at=? where user_id=? and work_id=?`, v, now(), userId, id)
    if (a.do === 'status') set('status', a.status)
    else if (a.do === 'favorite') set('favorite', +a.on)
    else if (a.do === 'list') addToList(db, userId, a.list, id)
    else if (a.do === 'remove') removeEntry(db, userId, id)
    else if (a.do === 'untag') set('tags', JSON.stringify(tags.filter(x => x !== a.tag)))
    else {
      if (!tags.includes(a.tag) && tags.length >= 30) throw new AppError(422, `${e.title} ya tiene 30 etiquetas`)
      set('tags', JSON.stringify([...new Set([...tags, a.tag])]))
    }
  }
  return before
}
export function restoreBulk(db: DB, userId: number, before: Before) {
  db.tx(() => {
    for (const b of before)
      db.run(
        'update entries set status=coalesce(?,status), favorite=coalesce(?,favorite), tags=coalesce(?,tags) where user_id=? and work_id=?',
        b.status ?? null,
        b.favorite == null ? null : +b.favorite,
        b.tags ? JSON.stringify(b.tags) : null,
        userId,
        b.id,
      )
  })
}
