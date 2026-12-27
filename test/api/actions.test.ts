import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { client, eps } from '../helpers.ts'
import { PROVIDERS } from '../../server/sources/providers.ts'
import { AppError } from '../../server/core/errors.ts'
import { complete, jobOf, refreshStale } from '../../server/sources/jobs.ts'

/** Una fuente que responde sin salir a internet. */
function source(t: TestContext) {
  const shows: Record<string, any> = {
      '1': { title: 'Dark', year: 2017, units: eps(1, 3) },
      '2': { title: 'Fargo', year: 2014, units: eps(1, 2) },
    },
    p = PROVIDERS.tvmaze
  t.mock.method(p, 'details', async (id: string, kind: string) => {
    if (!shows[id]) throw new Error('caída')
    return { kind, provider: 'tvmaze', externalId: id, total: shows[id].units.length, ...shows[id] }
  })
  t.mock.method(p, 'search', async (q: string, kind: string) =>
    Object.entries(shows)
      .filter(([, s]) => s.title.toLowerCase() === q.toLowerCase())
      .map(([externalId, s]) => ({ provider: 'tvmaze', externalId, kind, title: s.title, year: s.year })),
  )
  return shows
}
const start = async () => {
  const c = await client()
  await c.setup()
  const manual = async (title: string, kind = 'tv') =>
      (await c.call('POST', '/api/works', { status: 'active', manual: { kind, title } })).json.id as number,
    work = async (id: number) => (await c.call('GET', `/api/works/${id}`)).json
  return { c, manual, work }
}

test('buscar, agregar desde una fuente y no duplicar', async t => {
  source(t)
  const { c, work } = await start()
  const find = async () => (await c.call('GET', '/api/search?q=dark&kind=tv')).json
  assert.equal((await find()).items[0].workId, null)
  const pick = { provider: 'tvmaze', externalId: '1', kind: 'tv', status: 'active' },
    { id } = (await c.call('POST', '/api/works', pick)).json
  assert.equal((await c.call('POST', '/api/works', pick)).json.id, id)
  const r = await find()
  assert.deepEqual([r.items[0].workId, r.library[0].id], [id, id])
  assert.equal((await work(id)).units.length, 3)
})
test('enlazar completa la ficha; si la obra ya estaba, se unen', async t => {
  source(t)
  const { c, manual, work } = await start(),
    a = await manual('dark (visto)')
  await c.call('POST', `/api/works/${a}/events`, { season: 1, number: 1, at: null })
  const link = (id: number) =>
    c.call('POST', `/api/works/${id}/link`, { provider: 'tvmaze', externalId: '1', kind: 'tv' })
  assert.equal((await link(a)).json.id, a)
  assert.deepEqual([(await work(a)).units.length, (await work(a)).progress.next.number], [3, 2])
  const b = await manual('Dark repetida')
  await c.call('POST', `/api/works/${b}/events`, { season: 1, number: 2, at: null })
  await c.call('PATCH', `/api/works/${b}`, { tags: ['alemana'], saga: 'Winden', rating: 4 })
  await c.call('PATCH', `/api/works/${a}`, { tags: ['tiempo'] })
  assert.equal((await link(b)).json.id, a)
  const w = await work(a)
  assert.deepEqual([w.eventCount, w.rating, w.saga, w.tags.sort()], [2, 4, 'Winden', ['alemana', 'tiempo']])
  assert.equal((await c.call('GET', `/api/works/${b}`)).status, 404)
  assert.equal(
    (await c.call('POST', `/api/works/${a}/link`, { provider: 'nada', externalId: '1', kind: 'tv' })).status,
    422,
  )
})
test('si la fuente pide esperar, la obra se guarda y se completa después, aun tras reiniciar', async t => {
  let down = true
  t.mock.method(PROVIDERS.wikidata, 'details', async (externalId: string, kind: string) => {
    if (down) throw new AppError(502, 'www.wikidata.org pidió esperar 35 segundos')
    return { kind, provider: 'wikidata', externalId, title: 'Roma', year: 2018, summary: 'Una familia.' }
  })
  const { c, work } = await start(),
    pick = { provider: 'wikidata', externalId: 'Q1', kind: 'movie' }
  assert.equal((await c.call('POST', '/api/works', pick)).status, 502)
  const r = await c.call('POST', '/api/works', { ...pick, title: 'Roma', year: 2018 })
  assert.equal(r.status, 201)
  await c.call('POST', `/api/works/${r.json.id}/next`, {})
  assert.deepEqual([(await work(r.json.id)).title, (await work(r.json.id)).summary], ['Roma', null])
  down = false
  // El intento de fondo que lanzó el alta puede seguir en curso: se espera y se da otra vuelta, como al reiniciar.
  await complete(c.db)
  await complete(c.db)
  const w = await work(r.json.id)
  assert.deepEqual([w.summary, w.eventCount], ['Una familia.', 1])
  assert.equal(await refreshStale(c.db), 0)
})
test('unir a mano y volver a empezar conservan el historial', async () => {
  const { c, manual, work } = await start(),
    a = await manual('Uno'),
    b = await manual('Dos')
  await c.call('POST', `/api/works/${a}/events`, { season: 1, number: 1 })
  assert.equal((await c.call('POST', `/api/works/${a}/merge`, { into: a })).status, 422)
  assert.equal((await c.call('POST', `/api/works/${a}/merge`, { into: 999 })).status, 404)
  assert.equal((await c.call('POST', `/api/works/${a}/merge`, { into: b })).json.id, b)
  assert.equal((await c.call('POST', `/api/works/${b}/restart`, {})).status, 200)
  const w = await work(b)
  assert.deepEqual([w.eventCount, w.run, w.progress.seen], [1, 2, 0])
})
test('actualizar trae lo nuevo; si la fuente cae, la ficha no cambia', async t => {
  const shows = source(t),
    { c, manual, work } = await start(),
    own = await manual('Sin fuente')
  assert.equal((await c.call('POST', `/api/works/${own}/refresh`, {})).status, 422)
  const { id } = (await c.call('POST', '/api/works', { provider: 'tvmaze', externalId: '1', kind: 'tv' })).json
  shows['1'].units = eps(1, 5)
  assert.equal((await c.call('POST', `/api/works/${id}/refresh`, {})).status, 200)
  assert.equal((await work(id)).units.length, 5)
  delete shows['1']
  assert.ok((await c.call('POST', `/api/works/${id}/refresh`, {})).status >= 500)
  assert.equal((await work(id)).units.length, 5)
})
test('completar fichas enlaza solo lo inequívoco', async t => {
  source(t)
  const { c, manual, work } = await start(),
    a = await manual('Fargo'),
    b = await manual('Algo que nadie conoce')
  assert.equal((await c.call('GET', '/api/link-job')).json.unlinked, 2)
  assert.equal((await c.call('POST', '/api/link-job', {})).status, 202)
  while (jobOf(c.db, 1)?.running) await new Promise(r => setTimeout(r, 5))
  assert.deepEqual((await c.call('GET', '/api/link-job')).json.job, { running: false, done: 2, total: 2, matched: 1 })
  assert.deepEqual([(await work(a)).units.length, (await work(b)).units.length], [2, 0])
})
test('por confirmar: crear, elegir de una fuente, descartar e ignorar con vuelta atrás', async t => {
  source(t)
  const { c, work } = await start()
  const send = async (title: string) => {
      await c.call('POST', '/api/captures', { kind: 'tv', title, season: 1, number: 1 })
      return (await c.call('GET', '/api/captures')).json[0]?.id as number | undefined
    },
    solve = (id: number, b: object) => c.call('POST', `/api/captures/${id}/resolve`, b)
  const one = (await send('Mi serie rara'))!
  assert.equal((await work((await solve(one, { create: true })).json.workId)).title, 'Mi serie rara')
  assert.equal((await solve(one, { create: true })).status, 404)
  const two = (await send('Dunkel'))!,
    r = (await solve(two, { provider: 'tvmaze', externalId: '1', kind: 'tv' })).json
  assert.deepEqual([r.logged, (await work(r.workId)).title], [1, 'Dark'])
  await c.call('DELETE', `/api/captures/${await send('Anuncio')}`)
  assert.ok(await send('Anuncio'), 'descartar no es para siempre')
  await c.call('DELETE', `/api/captures/${await send('Anuncio')}?forever=1`)
  assert.equal(await send('Anuncio'), undefined)
  const [n] = (await c.call('GET', '/api/ignored')).json
  await c.call('DELETE', `/api/ignored/${encodeURIComponent(n)}`)
  assert.ok(await send('Anuncio'))
})
test('importar, exportar y restaurar por la API', async () => {
  const { c } = await start(),
    b = { format: 'netflix', text: 'Title,Date\n"Coco","24/12/2024"\n', dateOrder: 'dmy' }
  assert.equal((await c.call('POST', '/api/import/preview', b)).status, 200)
  assert.equal((await c.call('POST', '/api/import/run', b)).json.events, 1)
  assert.equal((await c.call('POST', '/api/import/run', b)).json.duplicates, 1)
  assert.match((await c.call('GET', '/api/export.csv')).json, /Coco/)
  const all = await c.call('GET', '/api/export.json')
  assert.match(all.headers.get('content-disposition')!, /attachment/)
  const [{ id }] = (await c.call('GET', '/api/library')).json.items
  await c.call('DELETE', `/api/works/${id}`)
  assert.equal((await c.call('POST', '/api/restore', '{mal')).status, 400)
  assert.equal((await c.call('POST', '/api/restore', all.json)).json.works, 1)
  assert.equal((await c.call('GET', '/api/library')).json.items[0].title, 'Coco')
  assert.equal((await c.call('GET', '/api/stats?year=2024')).status, 200)
})
test('suscripciones: alta, validación y baja', async () => {
  const { c } = await start(),
    list = async () => (await c.call('GET', '/api/stats')).json.subscriptions
  assert.equal(
    (await c.call('POST', '/api/subscriptions', { platform: 'Mubi', price: 149, currency: 'pesos' })).status,
    422,
  )
  assert.equal(
    (await c.call('POST', '/api/subscriptions', { platform: 'Mubi', price: 149, currency: 'MXN' })).status,
    201,
  )
  const [s] = await list()
  assert.deepEqual([s.platform, s.price], ['Mubi', 149])
  await c.call('DELETE', `/api/subscriptions/${s.id}`)
  assert.equal((await list()).length, 0)
})
test('portada: se sirve la copia local y 404 si no hay', async () => {
  const { c, manual } = await start(),
    id = await manual('Con portada')
  assert.equal((await c.call('GET', `/api/covers/${id}`)).status, 404)
  const { mkdirSync, writeFileSync } = await import('node:fs')
  mkdirSync(`${c.dataDir}/covers`, { recursive: true })
  writeFileSync(
    `${c.dataDir}/covers/${id}.webp`,
    await sharp({ create: { width: 2, height: 3, channels: 3, background: '#d6006f' } })
      .webp()
      .toBuffer(),
  )
  c.db.run('update works set cover_file=? where id=?', `${id}.webp`, id)
  const r = await c.call('GET', `/api/covers/${id}`)
  assert.deepEqual([r.status, r.headers.get('content-type')], [200, 'image/webp'])
  c.signOut()
  assert.equal((await c.call('GET', `/api/covers/${id}`)).status, 401)
})
