import { type DB, now } from '../core/db.ts'
import { type Status, kindOf } from './kinds.ts'
import { addAlias, entryRow } from './works.ts'
import { settle } from './events.ts'

/** Lo que se puede corregir a mano de una ficha. Lo que no viene, no cambia. */
export type WorkEdit = Partial<{
  status: Status
  rating: number | null
  favorite: boolean
  notes: string
  review: string
  reviewSpoiler: boolean
  hidden: boolean
  tags: string[]
  resumeUrl: string | null
  dropReason: string | null
  saga: string | null
  title: string
  year: number | null
  creator: string | null
  total: number | null
  runtime: number | null
  coverUrl: string | null
  ended: boolean | null
  kind: string
}>
export function updateWork(db: DB, userId: number, workId: number, b: WorkEdit) {
  entryRow(db, userId, workId)
  db.tx(() => {
    const set = (t: string, col: string, v: any) =>
      t === 'works'
        ? db.run(`update works set ${col}=? where id=?`, v, workId)
        : db.run(`update entries set ${col}=? where user_id=? and work_id=?`, v, userId, workId)
    const E = {
        status: 'status',
        rating: 'rating',
        favorite: 'favorite',
        notes: 'notes',
        tags: 'tags',
        resumeUrl: 'resume_url',
        dropReason: 'drop_reason',
        saga: 'saga',
        review: 'review',
        reviewSpoiler: 'review_spoiler',
        hidden: 'hidden',
      } as const,
      W = {
        title: 'title',
        year: 'year',
        creator: 'creator',
        total: 'total',
        runtime: 'runtime',
        coverUrl: 'cover_url',
        ended: 'ended',
        kind: 'kind',
      } as const
    for (const [k, v] of Object.entries(b)) {
      if (v === undefined) continue
      const val = typeof v === 'boolean' ? +v : Array.isArray(v) ? JSON.stringify([...new Set(v)]) : v
      if (k in E) set('entries', E[k as keyof typeof E], val)
      else set('works', W[k as keyof typeof W], val)
    }
    if (b.review !== undefined)
      db.run(
        "update entries set reviewed_at=case when ?='' then null else coalesce(reviewed_at,?) end where user_id=? and work_id=?",
        b.review,
        now(),
        userId,
        workId,
      )
    if (b.kind) {
      const g = kindOf(db, b.kind).group
      db.run('update or replace aliases set grp=? where work_id=?', g, workId)
    }
    if (b.title) addAlias(db, workId, kindOf(db, entryRow(db, userId, workId).kind).group, b.title)
    if ('coverUrl' in b) db.run('update works set cover_file=null where id=?', workId)
    if (b.total !== undefined && b.status === undefined) settle(db, userId, workId, false)
    db.run('update entries set updated_at=? where user_id=? and work_id=?', now(), userId, workId)
  })
}
