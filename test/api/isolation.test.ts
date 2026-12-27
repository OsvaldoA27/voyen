import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDb } from '../../server/core/db.ts'
import * as L from '../../server/library/library.ts'
import { exportAll, restoreAll } from '../../server/transfer/portability.ts'
import { eps, setup } from '../helpers.ts'

const dark = { kind: 'tv', title: 'Dark', provider: 'tvmaze', externalId: '1', units: eps(1, 3), ended: true }
const two = () => {
  const s = setup()
  s.db.run("insert into users(username,password_hash,created_at) values('luis','x','2026-01-01')")
  const own = (u: number, d: any = dark) => {
    const id = L.saveWork(s.db, u, d)
    L.ensureEntry(s.db, u, id)
    return id
  }
  return { ...s, own }
}

test('dos personas con la misma obra: cada quien su ficha', () => {
  const { db, own } = two(),
    a = own(1),
    b = own(2)
  assert.notEqual(a, b)
  assert.equal(own(1), a, 'volver a agregarla no duplica')
  L.logEvent(db, 1, a, { season: 1, number: 2 })
  assert.deepEqual([L.workDetail(db, 1, a).progress.number, L.workDetail(db, 2, b).progress.number], [2, null])
  assert.throws(() => L.workDetail(db, 2, a), /no está en tu biblioteca/)
  assert.throws(() => L.logEvent(db, 2, a, { number: 1 }), /no está en tu biblioteca/)
})
test('unir, quitar y restaurar no tocan a la otra persona', () => {
  const { db, own } = two(),
    a = own(1),
    b = own(2)
  L.logEvent(db, 2, b, { season: 1, number: 1 })
  L.mergeWorks(db, 1, a, own(1, { kind: 'tv', title: 'Dark copia' }))
  const copy = exportAll(db, 1)
  L.removeEntry(db, 1, L.workBy(db, 1, 'tvmaze', '1')!)
  restoreAll(db, 1, copy)
  assert.equal(L.workDetail(db, 2, b).eventCount, 1)
  assert.equal(L.workBy(db, 2, 'tvmaze', '1'), b)
  assert.ok(L.workBy(db, 1, 'tvmaze', '1'))
  db.run('delete from users where id=2')
  assert.equal(db.get('select count(*) n from works')!.n, 1, 'borrar a la persona borra sus fichas')
})
test('una base de la versión anterior conserva todo al actualizar', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'voyen-')), 'v.db'),
    old = openDb(file, 5)
  old.run("insert into users(username,password_hash,created_at) values('ana','x','2026')")
  old.run("insert into works(id,kind,title,created_at) values(7,'tv','Dark','2026'),(8,'tv','Huérfana','2026')")
  old.run("insert into external_ids values('tvmaze','1',7)")
  old.run("insert into entries(user_id,work_id,status,created_at,updated_at) values(1,7,'active','2026','2026')")
  old.run("insert into events(user_id,work_id,season,number,created_at) values(1,7,1,3,'2026')")
  old.run("insert into sessions values('abc',1,'2999-01-01')")
  old.close()
  const db = openDb(file)
  assert.deepEqual([L.workBy(db, 1, 'tvmaze', '1'), L.workDetail(db, 1, 7).progress.number], [7, 3])
  assert.equal(db.get('select count(*) n from works')!.n, 1)
  assert.equal(db.get('select user_id u from sessions')!.u, 1)
  assert.deepEqual(db.all('pragma foreign_key_check'), [])
  db.close()
})
