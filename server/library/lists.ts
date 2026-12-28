import { type DB, now } from '../core/db.ts'
import { AppError, notFound } from '../core/errors.ts'
import { type Card, SELECT, card } from './card.ts'
import { entryRow } from './works.ts'

export type List = {
  id: number
  name: string
  description: string
  count: number
  public: boolean
  covers: { kind: string; src: string | null }[]
}
export type ListDetail = {
  id: number
  name: string
  description: string
  /** Sale en mi perfil público. */
  public: boolean
  updatedAt: string
  items: (Card & { note: string })[]
}
const own = (db: DB, me: number, id: number) => {
  const l = db.get('select * from lists where id=? and user_id=?', id, me)
  if (!l) throw notFound('Esa lista ya no existe')
  return l
}
const touch = (db: DB, id: number) => db.run('update lists set updated_at=? where id=?', now(), id)

export const lists = (db: DB, me: number, workId?: number): (List & { has: boolean })[] =>
  db
    .all(
      'select l.*,(select count(*) from list_items where list_id=l.id) n,exists(select 1 from list_items where list_id=l.id and work_id=?) has from lists l where user_id=? order by updated_at desc',
      workId ?? 0,
      me,
    )
    .map(l => ({
      id: l.id,
      name: l.name,
      description: l.description,
      count: l.n,
      public: !!l.public,
      has: !!l.has,
      covers: db
        .all(
          'select w.id,w.kind,w.cover_url,w.cover_file from list_items i join works w on w.id=i.work_id where i.list_id=? order by i.position limit 4',
          l.id,
        )
        .map(w => ({ kind: w.kind, src: w.cover_url || w.cover_file ? `/api/covers/${w.id}` : null })),
    }))
export function listDetail(db: DB, me: number, id: number): ListDetail {
  const l = own(db, me, id)
  return {
    id,
    name: l.name,
    description: l.description,
    public: !!l.public,
    updatedAt: l.updated_at,
    items: db
      .all('select work_id,note from list_items where list_id=? order by position', id)
      .map(i => ({ ...card(db, db.get(`${SELECT} and w.id=?`, me, i.work_id)!), note: i.note })),
  }
}
export function createList(db: DB, me: number, name: string, description = '') {
  if ((db.get('select count(*) n from lists where user_id=?', me)!.n as number) >= 500)
    throw new AppError(422, 'Ya tienes 500 listas')
  return Number(
    db.run(
      'insert into lists(user_id,name,description,created_at,updated_at) values(?,?,?,?,?)',
      me,
      name,
      description,
      now(),
      now(),
    ).lastInsertRowid,
  )
}
export function editList(db: DB, me: number, id: number, d: { name?: string; description?: string; public?: boolean }) {
  const l = own(db, me, id)
  db.run(
    'update lists set name=?,description=?,public=?,updated_at=? where id=?',
    d.name ?? l.name,
    d.description ?? l.description,
    +(d.public ?? !!l.public),
    now(),
    id,
  )
}
export function removeList(db: DB, me: number, id: number) {
  own(db, me, id)
  db.tx(() => {
    db.run("delete from shares where user_id=? and kind='list' and ref=?", me, id)
    db.run('delete from lists where id=?', id)
  })
}
export function addToList(db: DB, me: number, id: number, workId: number) {
  own(db, me, id)
  entryRow(db, me, workId)
  const { n, last } = db.get('select count(*) n,coalesce(max(position),0) last from list_items where list_id=?', id)!
  if (n >= 1000) throw new AppError(422, 'Una lista admite hasta 1000 obras')
  db.run('insert or ignore into list_items(list_id,work_id,position) values(?,?,?)', id, workId, last + 1)
  touch(db, id)
}
export function dropFromList(db: DB, me: number, id: number, workId: number) {
  own(db, me, id)
  db.run('delete from list_items where list_id=? and work_id=?', id, workId)
  touch(db, id)
}
export function noteInList(db: DB, me: number, id: number, workId: number, note: string) {
  own(db, me, id)
  db.run('update list_items set note=? where list_id=? and work_id=?', note, id, workId)
  touch(db, id)
}
/** Recibe el orden completo. Lo que no venga (se agregó en otra pestaña) queda al final. */
export function orderList(db: DB, me: number, id: number, order: number[]) {
  own(db, me, id)
  db.tx(() => {
    const cur = db.all('select work_id from list_items where list_id=? order by position', id).map(i => i.work_id)
    ;[...new Set(order.filter(x => cur.includes(x))), ...cur.filter(x => !order.includes(x))].forEach((w, i) =>
      db.run('update list_items set position=? where list_id=? and work_id=?', i + 1, id, w),
    )
    touch(db, id)
  })
}
