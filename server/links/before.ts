import type { DB } from '../core/db.ts'
import { type CaptureInput, capture, findExact } from '../library/capture.ts'

/** Sin tocarlo en este tiempo ya no es algo en lo que vayas. */
const IDLE = 60 * 864e5

/** Anota algo de antes de conectar la cuenta. Que lo hayas visto un día no significa que lo sigas viendo ahora. */
export function captureBefore(db: DB, user: number, c: CaptureInput, last: number) {
  const ids = findExact(db, user, c),
    was = ids.length === 1 && db.get('select status s from entries where user_id=? and work_id=?', user, ids[0])!.s,
    // Un pendiente que resulta ya empezado deja de serlo.
    had = was !== 'planned' && was
  const r = capture(db, user, { ...c, at: c.at ?? null })
  if (r.status === 'logged' && (had || last < Date.now() - IDLE))
    // Lo que con esto quedó terminado, así se queda.
    db.run(
      "update entries set status=? where user_id=? and work_id=? and status='active'",
      had || 'paused',
      user,
      r.workId!,
    )
  return r
}
