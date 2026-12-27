import type { DB, Row } from '../core/db.ts'
import type { Status } from './kinds.ts'
import { bestOpen, places, type Place } from '../sources/places.ts'
import { nextPage, showPages } from './pages.ts'
import { progressOf } from './progress.ts'

/** Lugares guardados. Las fichas anteriores solo tenían el nombre. */
export const placesOf = (row: Row) =>
  (JSON.parse(row.watch) as (Place | string)[]).map(p => (typeof p === 'string' ? { name: p } : p))
/** Los de la fuente más los que se aprendieron al abrir la obra en cada sitio. */
export const allPlaces = (db: DB, row: Row) => places(placesOf(row), showPages(db, row.work_id))

export function card(db: DB, row: Row, today?: string) {
  const last = db.get(
    'select platform from events where user_id=? and work_id=? and platform is not null order by id desc limit 1',
    row.user_id,
    row.work_id,
  )?.platform
  const progress = progressOf(db, row, today)
  const stamp = (row.refreshed_at ?? row.created_at).slice(0, 19)
  return {
    id: row.work_id as number,
    kind: row.kind as string,
    title: row.title as string,
    originalTitle: row.original_title,
    year: row.year,
    creator: row.creator,
    cover: row.cover_url || row.cover_file ? `/api/covers/${row.work_id}?v=${stamp}` : null,
    backdrop: row.backdrop_url ? `/api/backdrops/${row.work_id}?v=${stamp}` : null,
    status: row.status as Status,
    rating: row.rating,
    favorite: !!row.favorite,
    tags: JSON.parse(row.tags),
    resumeUrl: row.resume_url as string | null,
    // El que sigue antes que donde te quedaste: ese ya lo viste.
    open:
      nextPage(db, row, progress.next, last) ??
      bestOpen(allPlaces(db, row), { resume: row.resume_url, last, title: row.title }),
    saga: row.saga as string | null,
    run: row.run,
    addedAt: row.added_at,
    updatedAt: row.updated_at,
    ended: row.ended == null ? null : !!row.ended,
    runtime: row.runtime,
    progress,
  }
}

export type Card = ReturnType<typeof card>

export const SELECT =
  'select e.*, w.*, e.created_at as added_at from entries e join works w on w.id=e.work_id where e.user_id=?'
