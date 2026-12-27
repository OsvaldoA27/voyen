import type { DB } from '../core/db.ts'
import { norm } from '../core/text.ts'
import { findExact } from '../library/capture.ts'
import { resolveLabels, settle } from '../library/events.ts'
import { kindOf } from '../library/kinds.ts'
import { ensureEntry, entryRow, saveWork } from '../library/works.ts'
import { type Named, readTitles } from './series.ts'

/** Películas que solo existen por un historial de Netflix y que ninguna fuente reconoció. */
const suspects = (db: DB, userId: number) =>
  db.all(
    `select w.id, w.title text, min(v.day) day from works w join events v on v.work_id=w.id
    where w.user_id=? and w.kind='movie' and w.title like '%: %'
    and not exists(select 1 from external_ids x where x.work_id=w.id)
    group by w.id having sum(v.source<>'netflix')=0 order by min(v.id)`,
    userId,
  ) as { id: number; text: string; day: string | null }[]

/** Hasta la versión 0.3 un episodio sin la palabra "Temporada" entraba como película. Dice cuáles y de qué serie son. */
export const misread = (db: DB, userId: number) => ({ series: readTitles(suspects(db, userId)).groups })

/** Convierte esas películas en episodios de su serie, con su fecha, calificación y notas. */
export function repairSeries(db: DB, userId: number, series: string[]) {
  const found = suspects(db, userId),
    { list } = readTitles(found, series),
    works = new Map<string, number>()
  let episodes = 0
  const into = (x: Named) => {
    const k = norm(x.title)
    if (works.has(k)) return works.get(k)!
    const own = findExact(db, userId, { kind: 'tv', title: x.title, season: 1 }).filter(
      id => kindOf(db, entryRow(db, userId, id).kind).mode === 'episodes',
    )
    const id = own.length === 1 ? own[0] : saveWork(db, userId, { kind: 'tv', title: x.title })
    if (own.length !== 1) ensureEntry(db, userId, id, 'active')
    works.set(k, id)
    return id
  }
  db.tx(() => {
    list.forEach((x, i) => {
      if (x.kind !== 'tv') return
      const from = found[i].id,
        old = entryRow(db, userId, from),
        id = into(x),
        row = entryRow(db, userId, id)
      db.run(
        `update events set work_id=?, run=?, season=?, number=?, label=?, rating=coalesce(rating,?), note=coalesce(note,?),
        minutes=case when estimated=1 then ? else minutes end where user_id=? and work_id=?`,
        id,
        row.run,
        x.season ?? 1,
        x.number ?? null,
        x.label ?? null,
        old.rating,
        old.notes || null,
        row.runtime ?? kindOf(db, 'tv').minutes,
        userId,
        from,
      )
      db.run('update or ignore list_items set work_id=? where work_id=?', id, from)
      db.run('delete from works where id=? and user_id=?', from, userId)
      episodes++
    })
    for (const id of works.values()) {
      resolveLabels(db, id)
      settle(db, userId, id, false)
    }
  })
  return { episodes, series: works.size }
}
