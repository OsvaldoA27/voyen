import type { DB } from '../core/db.ts'
import { AppError } from '../core/errors.ts'
import { entryRow } from './works.ts'
import { settle, resolveLabels } from './events.ts'
import { kindOf } from './kinds.ts'

/** Une dos fichas de la misma obra; se conserva `into`. */
export function mergeWorks(db: DB, userId: number, from: number, into: number) {
  if (from === into) throw new AppError(422, 'Es la misma ficha')
  db.tx(() => {
    const a = entryRow(db, userId, from),
      b = entryRow(db, userId, into)
    db.run('update events set work_id=?, run=min(run,?) where user_id=? and work_id=?', into, b.run, userId, from)
    db.run(
      'update entries set rating=coalesce(rating,?), notes=trim(notes||char(10)||?,char(10)), favorite=max(favorite,?), resume_url=coalesce(resume_url,?), saga=coalesce(saga,?), recommended_by=coalesce(recommended_by,?), hidden=max(hidden,?), review_spoiler=max(review_spoiler,?), reviewed_at=coalesce(reviewed_at,?), review=trim(review||char(10)||?,char(10)), tags=? where user_id=? and work_id=?',
      a.rating,
      a.notes,
      a.favorite,
      a.resume_url,
      a.saga,
      a.recommended_by,
      a.hidden,
      a.review_spoiler,
      a.reviewed_at,
      a.review,
      JSON.stringify([...new Set([...JSON.parse(b.tags), ...JSON.parse(a.tags)])]),
      userId,
      into,
    )
    db.run('update or ignore external_ids set work_id=? where work_id=?', into, from)
    db.run('update or ignore pages set work_id=? where work_id=?', into, from)
    db.run('update or ignore list_items set work_id=? where work_id=?', into, from)
    db.run("update shares set ref=? where kind='work' and ref=?", into, from)
    const g = kindOf(db, b.kind).group
    for (const x of db.all('select norm from aliases where work_id=?', from))
      db.run('insert or ignore into aliases values(?,?,?,1)', into, g, x.norm)
    db.run('delete from works where id=? and user_id=?', from, userId)
    resolveLabels(db, into)
    settle(db, userId, into, db.get('select 1 from events where work_id=?', into) != null)
  })
}
