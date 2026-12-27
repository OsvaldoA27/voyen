import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eps, setup } from '../helpers.ts'
import * as L from '../../server/library/library.ts'
import { stats } from '../../server/library/stats.ts'

test('serie: avance, siguiente, hueco y al día', () => {
  const { db, add, prog, status } = setup()
  const id = add({ kind: 'tv', title: 'Dark', ended: true, units: [...eps(1, 3), ...eps(2, 2)] })
  assert.deepEqual(prog(id).next, { season: 1, number: 1, title: 'T1 Ep 1', date: '2020-01-01' })
  L.logNext(db, 1, id, {})
  L.logEvent(db, 1, id, { season: 1, number: 3 })
  assert.equal(status(id), 'active')
  assert.deepEqual([prog(id).seen, prog(id).next?.season, prog(id).next?.number, prog(id).percent], [2, 2, 1, 40]) // el hueco del 2 no regresa
  L.logEvent(db, 1, id, { season: 2, numberFrom: 1, number: 2 })
  assert.equal(prog(id).upToDate, true)
  assert.equal(status(id), 'done')
  assert.throws(() => L.logNext(db, 1, id, {}), /al día/)
})
test('serie en emisión: al día no es terminada y vuelve sola con episodio nuevo', () => {
  const { db, add, prog, status } = setup()
  const id = add({ kind: 'tv', title: 'The Pitt', ended: false, units: eps(1, 3, '2026-01-01') })
  L.logEvent(db, 1, id, { season: 1, numberFrom: 1, number: 2 })
  const p = prog(id, '2026-01-09')
  assert.equal(p.upToDate, true)
  assert.deepEqual([p.nextAir?.number, p.nextAir?.date], [3, '2026-01-15'])
  assert.equal(prog(id, '2026-01-15').next?.number, 3)
  assert.equal(status(id), 'active')
})
test('manga: rango, decimales y minutos', () => {
  const { db, add, prog } = setup()
  const id = add({ kind: 'manga', title: 'Berserk', total: 380, ended: false })
  L.logEvent(db, 1, id, { numberFrom: 1, number: 120 })
  L.logEvent(db, 1, id, { number: 120.5 })
  assert.deepEqual([prog(id).number, prog(id).next?.number, prog(id).minutes], [120.5, 121, 121 * 6])
  assert.throws(() => L.logEvent(db, 1, id, { numberFrom: 9, number: 3 }), /rango/)
})
test('manga al día en publicación sigue activo; terminado pasa a visto', () => {
  const { db, add, status } = setup()
  const a = add({ kind: 'manga', title: 'A', total: 10, ended: false }),
    b = add({ kind: 'manga', title: 'B', total: 10, ended: true })
  for (const id of [a, b]) L.logEvent(db, 1, id, { numberFrom: 1, number: 10 })
  assert.deepEqual([status(a), status(b)], ['active', 'done'])
})
test('libro: páginas acumuladas y límite', () => {
  const { db, add, prog, status } = setup()
  const id = add({ kind: 'book', title: 'Dune', total: 600 })
  L.logEvent(db, 1, id, { number: 100 })
  L.logEvent(db, 1, id, { number: 150 })
  assert.deepEqual([prog(id).seen, prog(id).percent, prog(id).minutes], [150, 25, 240])
  assert.throws(() => L.logEvent(db, 1, id, { number: 601 }), /600/)
  L.logEvent(db, 1, id, { number: 600 })
  assert.equal(status(id), 'done')
})
test('película: repetir abre vuelta y borrar regresa a pendiente', () => {
  const { db, add, prog, status } = setup()
  const id = add({ kind: 'movie', title: 'Roma', runtime: 135 })
  const a = L.logEvent(db, 1, id, { at: '2026-01-01T03:00:00Z' })
  assert.equal(status(id), 'done')
  L.restart(db, 1, id)
  assert.equal(prog(id).seen, 0)
  const b = L.logEvent(db, 1, id, {})
  assert.deepEqual([prog(id).views, prog(id).minutes], [2, 270])
  L.deleteEvent(db, 1, b.id)
  L.deleteEvent(db, 1, a.id)
  assert.equal(status(id), 'planned')
})
test('juego exige tiempo; el día usa la zona del usuario', () => {
  const { db, add } = setup()
  const id = add({ kind: 'game', title: 'Hades' })
  assert.throws(() => L.logEvent(db, 1, id, {}), /tiempo/)
  L.logEvent(db, 1, id, { minutes: 90, at: '2026-03-02T04:00:00Z' })
  assert.equal(L.history(db, 1, {}).items[0].day, '2026-03-01')
})
test('deduplicación por clave', () => {
  const { db, add } = setup()
  const id = add({ kind: 'movie', title: 'X' })
  const a = L.logEvent(db, 1, id, { dedupeKey: 'k' }),
    b = L.logEvent(db, 1, id, { dedupeKey: 'k' })
  assert.deepEqual([b.duplicate, b.id], [true, a.id])
})
test('editar un evento recalcula minutos y avance', () => {
  const { db, add, prog } = setup()
  const id = add({ kind: 'manga', title: 'M' }),
    e = L.logEvent(db, 1, id, { number: 5 })
  L.updateEvent(db, 1, e.id, { numberFrom: 1, number: 10, at: '2026-01-02T18:00:00Z' })
  assert.deepEqual([prog(id).number, prog(id).minutes], [10, 60])
  L.updateEvent(db, 1, e.id, { minutes: 33 })
  L.updateEvent(db, 1, e.id, { note: 'x' })
  assert.equal(prog(id).minutes, 33)
})
test('unir fichas conserva historial, alias y nota', () => {
  const { db, add, prog } = setup()
  const a = add({ kind: 'manga', title: 'Shingeki no Kyojin' }),
    b = add({ kind: 'manga', title: 'Attack on Titan' })
  L.logEvent(db, 1, a, { number: 12 })
  L.logEvent(db, 1, b, { number: 10 })
  L.mergeWorks(db, 1, a, b)
  assert.equal(prog(b).number, 12)
  assert.throws(() => L.entryRow(db, 1, a))
  assert.equal(L.library(db, 1, { q: 'shingeki' }).items[0].id, b)
})
test('títulos importados toman número: por nombre y por cantidad', () => {
  const { db, add, prog } = setup()
  const a = add({ kind: 'tv', title: 'A' }),
    b = add({ kind: 'tv', title: 'B' })
  L.logEvent(db, 1, a, { season: 1, label: 't1 EP 2' })
  for (const [i, l] of ['Uno', 'Dos', 'Tres'].entries())
    L.logEvent(db, 1, b, { season: 1, label: l, at: `2026-01-0${i + 1}T12:00:00Z` })
  for (const id of [a, b]) {
    L.saveWork(db, 1, { kind: 'tv', title: 'S', units: eps(1, 3), ended: true }, id)
    L.resolveLabels(db, id)
  }
  assert.deepEqual([prog(a).number, prog(b).seen], [2, 3])
})
test('podcast: un RSS recortado no cambia la numeración', () => {
  const { db, add } = setup()
  const u = (t: string, n: number) => ({ season: 1, number: n, title: t })
  const id = add({ kind: 'podcast', title: 'P', units: [u('a', 1), u('b', 2)] })
  L.saveWork(db, 1, { kind: 'podcast', title: 'P', units: [u('b', 1), u('c', 2)] }, id)
  assert.deepEqual(
    L.workDetail(db, 1, id).units.map(x => [x.number, x.title]),
    [
      [1, 'a'],
      [2, 'b'],
      [3, 'c'],
    ],
  )
})
test('inicio separa al día, próximos y pendientes', () => {
  const { db, add } = setup()
  const far = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10)
  const a = add({
      kind: 'tv',
      title: 'A',
      ended: false,
      units: [...eps(1, 1), { season: 1, number: 2, title: 'z', airDate: far }],
    }),
    b = add({ kind: 'manga', title: 'B', total: 9 })
  add({ kind: 'movie', title: 'C' })
  L.logNext(db, 1, a, {})
  L.logNext(db, 1, b, {})
  const h = L.home(db, 1)
  assert.deepEqual(
    [h.continue.map(c => c.id), h.upToDate, h.upcoming.map(u => [u.id, u.number, u.date]), h.planned.length],
    [[b], 1, [[a, 2, far]], 1],
  )
})
test('números: rango, rachas, plataformas y costo por hora', () => {
  const { db, add } = setup()
  const id = add({ kind: 'manga', title: 'M' }),
    day = (n: number) => new Date(Date.now() - n * 864e5).toISOString()
  L.logEvent(db, 1, id, { numberFrom: 1, number: 10, at: day(1), platform: 'Kindle' })
  L.logEvent(db, 1, id, { number: 11, at: day(0), platform: 'Kindle' })
  L.logEvent(db, 1, id, { number: 12 })
  db.run("insert into subscriptions(user_id,platform,price,currency) values(1,'kindle',110,'MXN')")
  const s = stats(db, 1)
  assert.deepEqual(
    [s.byKind[0].units, s.minutes, s.streak.best, s.platforms[0].platform, Math.round(s.subscriptions[0].perHour!)],
    [12, 72, 2, 'Kindle', 100],
  )
  assert.equal(stats(db, 1, 1999).minutes, 0)
})
