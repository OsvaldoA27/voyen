import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as L from '../../server/library/library.ts'
import { calendar } from '../../server/library/notices.ts'
import { stats } from '../../server/library/stats.ts'
import { eps, setup } from '../helpers.ts'

const back = (years: number, days = 0) => {
  const d = new Date(Date.now() - days * 864e5)
  return `${d.getUTCFullYear() - years}${d.toISOString().slice(4)}`
}
test('un día como hoy: otros años, una vez por obra, sin hoy ni canales', () => {
  const { db } = setup()
  db.run("update users set settings=json_set(settings,'$.tz','UTC')")
  const add = (kind: string, title: string) => {
    const id = L.saveWork(db, 1, { kind, title })
    L.ensureEntry(db, 1, id)
    return id
  }
  const a = add('movie', 'Coco'),
    b = add('manga', 'Monster'),
    c = add('channel', 'Canal')
  L.logEvent(db, 1, a, { at: back(1), minutes: 100 })
  L.logEvent(db, 1, b, { at: back(3), number: 1 })
  L.logEvent(db, 1, b, { at: back(3), number: 2 })
  L.logEvent(db, 1, b, { at: back(1, 5), number: 3 })
  L.logEvent(db, 1, b, { at: back(0), number: 4 })
  L.logEvent(db, 1, c, { at: back(1), label: 'x' })
  // El 29 de febrero solo tiene recuerdos cada cuatro años.
  if (back(0).slice(5, 10) !== '02-29')
    assert.deepEqual(
      L.home(db, 1).memories.map(m => m.title),
      ['Coco', 'Monster'],
    )
  const y = +back(0).slice(0, 4),
    s = stats(db, 1, y)
  assert.ok(s.before! >= 100, 'el año pasado hasta hoy')
  assert.equal(stats(db, 1).before, null)
})
test('ocultar títulos también vale para el calendario', () => {
  const { db } = setup(),
    soon = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10),
    id = L.saveWork(db, 1, {
      kind: 'tv',
      title: 'Dark',
      units: eps(1, 1).map(u => ({ ...u, title: 'Secretos', airDate: soon })),
    })
  L.ensureEntry(db, 1, id, 'active')
  assert.match(calendar(db, 1), /Secretos/)
  db.run("update users set settings=json_set(settings,'$.hideTitles',json('true'))")
  assert.doesNotMatch(calendar(db, 1), /Secretos/)
  assert.match(calendar(db, 1), /Dark/)
})
test('una fecha sin hora no cambia de día por la zona horaria', () => {
  const { db } = setup()
  for (const tz of ['America/Mexico_City', 'Pacific/Kiritimati', 'UTC']) {
    db.run("update users set settings=json_set(settings,'$.tz',?)", tz)
    const id = L.saveWork(db, 1, { kind: 'movie', title: tz })
    L.ensureEntry(db, 1, id)
    L.logEvent(db, 1, id, { at: '2025-12-27' })
    assert.equal(db.get('select day from events where work_id=?', id)!.day, '2025-12-27', tz)
  }
})
