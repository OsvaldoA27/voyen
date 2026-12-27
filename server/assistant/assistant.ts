import { type DB, type Row, now } from '../core/db.ts'
import { deleteEvent } from '../library/events.ts'
import { removeEntry } from '../library/works.ts'
import { AppError, notFound } from '../core/errors.ts'

/** Lo que cambió un asistente, con lo necesario para deshacerlo. */
type Undo = {
  added?: true
  event?: [id: number, createdAt: string]
  before?: Record<string, string | number | null>
  after?: Record<string, string | number | null>
}
export type Change = {
  id: number
  who: string
  action: 'add' | 'log' | 'edit'
  workId: number | null
  title: string
  detail: string
  at: string
  undone: boolean
}

export function record(
  e: { db: DB; user: number; who: string },
  workId: number,
  action: Change['action'],
  detail: string,
  undo: Undo,
) {
  // La ficha recién agregada solo se quita si nadie la tocó después: se guarda su estado exacto.
  const x = undo.added ? { ...undo, after: entry(e.db, e.user, workId) } : undo
  return Number(
    e.db.run(
      'insert into ai_changes(user_id,who,action,work_id,title,detail,undo,created_at) select ?,?,?,id,title,?,?,? from works where id=?',
      e.user,
      e.who,
      action,
      detail,
      JSON.stringify(x),
      now(),
      workId,
    ).lastInsertRowid,
  )
}
const entry = (db: DB, user: number, work: number) =>
  db.get(
    'select status,rating,favorite,notes,tags,saga,drop_reason,run from entries where user_id=? and work_id=?',
    user,
    work,
  ) as Row | undefined

export const changes = (db: DB, user: number, limit = 50) =>
  db.all('select * from ai_changes where user_id=? order by id desc limit ?', user, limit).map((r): Change => ({
    id: r.id,
    who: r.who,
    action: r.action,
    workId: r.work_id,
    title: r.title,
    detail: r.detail,
    at: r.created_at,
    undone: !!r.undone_at,
  }))

/** Deshace un cambio sin pisar lo que la persona haya hecho después. */
export function undo(db: DB, user: number, id: number) {
  return db.tx(() => {
    const r = db.get('select * from ai_changes where id=? and user_id=?', id, user)
    if (!r) throw notFound('Ese cambio no existe')
    if (r.undone_at) throw new AppError(409, 'Ese cambio ya se deshizo')
    const u: Undo = JSON.parse(r.undo),
      cur = r.work_id && entry(db, user, r.work_id)
    if (!cur) throw new AppError(409, 'Esa obra ya no está en tu biblioteca')
    const kept: string[] = []
    if (u.added) {
      const touched =
        db.get('select 1 from events where user_id=? and work_id=?', user, r.work_id) ||
        Object.entries(u.after!).some(([k, v]) => cur[k] !== v)
      if (touched) throw new AppError(409, 'Esa obra ya tiene registros o cambios. Quítala desde su ficha')
      db.run('update ai_changes set undone_at=? where id=?', now(), id)
      removeEntry(db, user, r.work_id)
      return { undone: true, kept }
    }
    if (u.event && db.get('select 1 from events where id=? and created_at=? and user_id=?', ...u.event, user))
      deleteEvent(db, user, u.event[0])
    for (const [k, v] of Object.entries(u.before ?? {}))
      if (cur[k] === u.after![k]) db.run(`update entries set ${k}=? where user_id=? and work_id=?`, v, user, r.work_id)
      else kept.push(k)
    db.run('update ai_changes set undone_at=? where id=?', now(), id)
    return { undone: true, kept }
  })
}
