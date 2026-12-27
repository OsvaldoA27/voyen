// La página de una serie: qué enseña el sitio, qué tienes anotado y qué falta.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { client, eps, setup } from '../helpers.ts'
import { capture, check, pending, resolveCapture } from '../../server/library/capture.ts'

const seen = (n: number, from: number, season?: number) => ({ season, number: n, numberFrom: from, at: null })
const range = (a: number, b: number, season?: number) =>
  Array.from({ length: b - a + 1 }, (_, i) => ({ season, number: a + i }))

test('dice dónde vas y qué falta, y anota solo eso, sin fecha', () => {
  const { db, add, prog } = setup()
  const id = add({ kind: 'tv', title: 'Georgie & Mandy', units: [...eps(1, 22), ...eps(2, 20), ...eps(3, 9)] })
  const c = { kind: 'tv', title: 'Georgie & Mandy', platform: 'HBO Max' }
  capture(db, 1, { ...c, season: 3, number: 4 })
  const r = check(db, 1, { ...c, season: 3, episodes: range(1, 8, 3) })
  assert.deepEqual([r.work?.id, r.work?.season, r.work?.number], [id, 3, 4])
  assert.deepEqual(
    r.missing.map(e => e.number),
    [1, 2, 3, 5, 6, 7, 8],
  )
  const got = capture(db, 1, { ...c, ...seen(8, 1, 3) })
  assert.deepEqual([got.status, got.count], ['logged', 7])
  assert.equal(capture(db, 1, { ...c, ...seen(8, 1, 3) }).status, 'duplicate')
  assert.equal(prog(id).seen, 8)
  assert.deepEqual(
    db.all('select number_from f,number n,at from events order by id').map(e => [e.f, e.n, !!e.at]),
    [
      [null, 4, true],
      [1, 3, false],
      [5, 8, false],
    ],
  )
})
test('numeración corrida: el E171 de la temporada 2 es el 1 de tu ficha', () => {
  const { db, add, prog } = setup()
  const id = add({ kind: 'tv', title: 'Black Clover', units: [...eps(1, 170), ...eps(2, 13)] })
  const c = { kind: 'anime', title: 'Black Clover' }
  capture(db, 1, { ...c, season: 2, number: 171 })
  assert.deepEqual([prog(id).season, prog(id).number], [2, 1])
  assert.equal(check(db, 1, { ...c, season: 2, episodes: range(171, 183, 2) }).missing.length, 12)
  assert.equal(capture(db, 1, { ...c, ...seen(183, 171, 2) }).count, 12)
  assert.equal(prog(id).number, 13)
})
test('un estreno que la fuente aún no trae no se confunde con numeración corrida', () => {
  const { db, add, prog } = setup()
  const id = add({ kind: 'tv', title: 'Corta', units: [...eps(1, 6), ...eps(2, 8)] })
  capture(db, 1, { kind: 'tv', title: 'Corta', season: 2, number: 9 })
  assert.deepEqual([prog(id).season, prog(id).number], [2, 9])
})
test('anime con una ficha por temporada: se resta lo de la anterior', () => {
  const { db, add, prog } = setup()
  add({ kind: 'anime', title: 'Black Clover', total: 170, also: [{ provider: 'kitsu', externalId: '1' }] } as any)
  const rel = { provider: 'kitsu', externalId: '1', kind: 'anime', title: 'Black Clover', role: 'before' as const }
  for (const [title, total] of [
    ['Black Clover Season 2', 13],
    ['Black Clover Season 3', null],
  ] as const) {
    const id = add({ kind: 'anime', title, total, relations: [rel] })
    const c = { kind: 'anime', title: 'Black Clover', season: +title.at(-1)! }
    capture(db, 1, { ...c, number: 171 })
    assert.equal(prog(id).number, 1, title)
    capture(db, 1, { ...c, number: 172 })
    assert.equal(prog(id).number, 2, title)
  }
})
test('lo que no tienes espera en la bandeja y el tramo completo se anota al confirmar', () => {
  const { db, add, prog } = setup()
  const c = { kind: 'anime', title: 'Black Clover (ES)' }
  assert.equal(check(db, 1, { ...c, episodes: range(1, 13) }).work, null)
  assert.equal(capture(db, 1, { ...c, ...seen(13, 1) }).status, 'pending')
  const p = pending(db, 1)[0]
  assert.deepEqual([p.count, p.numbers], [13, [1, 13]])
  const id = add({ kind: 'anime', title: 'Black Clover' })
  resolveCapture(db, 1, p.id, id)
  assert.equal(prog(id).number, 13)
})
test('la API revisa el tramo', async () => {
  const c = await client()
  await c.setup()
  const post = async (path: string, b: object) => (await c.call('POST', path, b)).status
  const base = { kind: 'tv', title: 'X' }
  assert.equal(await post('/api/captures', { ...base, number: 3, numberFrom: 5, at: null }), 422)
  assert.equal(await post('/api/captures', { ...base, number: 90_000, numberFrom: 1, at: null }), 422)
  const r = await c.call('POST', '/api/captures/check', { ...base, episodes: [{ number: 1 }] })
  // Si no llevan el mismo número, la extensión avisaría siempre de una versión nueva.
  const { version } = JSON.parse(readFileSync('extension/manifest.json', 'utf8'))
  assert.deepEqual([r.status, r.json.extension], [200, version])
})
