import { test } from 'node:test'
import assert from 'node:assert/strict'
import { client } from '../helpers.ts'
import { page } from '../../server/routes/page.ts'

async function start() {
  const c = await client()
  await c.setup()
  const add = async (title: string, more: object = {}) =>
    (await c.call('POST', '/api/works', { manual: { kind: 'movie', title, ...more } })).json.id as number
  return { c, add, call: c.call }
}
const codeOf = (path: string) => path.split('-').at(-1)!

test('listas: orden, notas, repetidos y borrar una obra', async () => {
  const { call, add } = await start(),
    [a, b, d] = [await add('A'), await add('B'), await add('C')],
    { id } = (await call('POST', '/api/lists', { name: 'Kurosawa para empezar' })).json,
    titles = async () => (await call('GET', `/api/lists/${id}`)).json.items.map((i: any) => i.title)
  for (const w of [a, b, d, a]) await call('POST', `/api/lists/${id}/items`, { workId: w })
  assert.deepEqual(await titles(), ['A', 'B', 'C'])
  await call('PUT', `/api/lists/${id}/order`, [d, a, 999])
  assert.deepEqual(await titles(), ['C', 'A', 'B'], 'lo que no viene en el orden no se pierde')
  await call('PATCH', `/api/lists/${id}/items/${d}`, { note: 'La mejor' })
  assert.equal((await call('GET', `/api/lists/${id}`)).json.items[0].note, 'La mejor')
  await call('DELETE', `/api/works/${a}`)
  assert.deepEqual(await titles(), ['C', 'B'])
  assert.equal((await call('GET', `/api/lists?work=${b}`)).json[0].has, true)
  assert.equal((await call('POST', `/api/lists/${id}/items`, { workId: 999 })).status, 404)
  assert.equal((await call('POST', '/api/lists', { name: ' ' })).status, 422)
  // El respaldo las lleva y las trae.
  const all = (await call('GET', '/api/export.json')).json
  await call('DELETE', `/api/lists/${id}`)
  assert.equal((await call('GET', `/api/lists/${id}`)).status, 404)
  await call('POST', '/api/restore', all)
  const [l] = (await call('GET', '/api/lists')).json
  assert.deepEqual([l.name, l.count], ['Kurosawa para empezar', 2])
})
test('un enlace enseña solo lo elegido, y revocarlo lo apaga', async () => {
  const { c, call, add } = await start(),
    a = await add('Ran', { year: 1985 }),
    b = await add('Vivir')
  await call('PATCH', `/api/works/${a}`, { rating: 5, notes: 'NOTA PRIVADA', tags: ['ETIQUETA'] })
  await call('POST', `/api/works/${a}/events`, { companions: 'EVA', device: 'TELE', note: 'SECRETO', at: null })
  const { id } = (await call('POST', '/api/lists', { name: 'Kurosawa: lo básico' })).json
  await call('POST', `/api/lists/${id}/items`, { workId: a })
  const s = (await call('POST', '/api/shares', { kind: 'list', ref: id, message: 'Empieza por aquí' })).json
  assert.match(s.path, /^\/c\/kurosawa-lo-basico-[a-f0-9]{24}$/)
  const open = (path: string) => c.app.request(path),
    code = codeOf(s.path),
    r = await open(`/api/public/${code}`),
    text = await r.text(),
    d = JSON.parse(text)
  assert.match(r.headers.get('x-robots-tag')!, /noindex/)
  assert.deepEqual(
    [d.title, d.by, d.message, d.items.length, d.items[0].rating],
    ['Kurosawa: lo básico', 'ana', 'Empieza por aquí', 1, 5],
  )
  for (const no of ['NOTA PRIVADA', 'ETIQUETA', 'EVA', 'TELE', 'SECRETO']) assert.ok(!text.includes(no), no)
  assert.equal((await open(`/api/public/${code}/covers/${b}`)).status, 404, 'ni la portada de lo que no está')
  assert.equal((await open(`/api/public/${'0'.repeat(24)}`)).status, 404)
  assert.equal((await open('/api/public/abc')).status, 404)
  const img = await open(`/api/public/${code}/card.jpg`)
  assert.equal(img.headers.get('content-type'), 'image/jpeg')
  const quiet = (await call('POST', '/api/shares', { kind: 'work', ref: a, name: false, ratings: false })).json,
    q: any = await (await open(`/api/public/${codeOf(quiet.path)}`)).json()
  assert.deepEqual([q.by, q.items[0].rating], [null, null])
  await call('DELETE', `/api/shares/${s.id}`)
  assert.equal((await open(`/api/public/${code}`)).status, 404)
  c.db.run("update shares set expires_at='2020-01-01' where id=?", quiet.id)
  assert.equal((await open(`/api/public/${codeOf(quiet.path)}`)).status, 404, 'vencido')
})
test('tu año: números sin detalle privado', async () => {
  const { c, call, add } = await start(),
    a = await add('Coco', { runtime: 105 })
  await call('POST', `/api/works/${a}/events`, { at: '2026-03-04T12:00:00Z' })
  const s = (await call('POST', '/api/shares', { kind: 'year', ref: 2026 })).json,
    d: any = await (await c.app.request(`/api/public/${codeOf(s.path)}`)).json()
  assert.deepEqual([d.year.minutes, d.year.finished, d.year.days.length, d.items[0].title], [105, 1, 1, 'Coco'])
})
test('la tarjeta del enlace no deja pasar HTML', async () => {
  const { c, call, add } = await start(),
    a = await add('"><script>alert(1)</script>$&'),
    s = (await call('POST', '/api/shares', { kind: 'work', ref: a })).json
  const html = `<head><title>x</title><meta property="og:title" content="x" /><meta property="og:image" content="/og.jpg" /></head>`,
    out = page(c.db, html, new URL(`https://v.test${s.path}`))
  assert.ok(!out.includes('<script>'))
  assert.match(out, /&#62;&#60;script/)
  assert.match(out, new RegExp(`https://v.test/api/public/${codeOf(s.path)}/card.jpg`))
  assert.match(out, /noindex/)
})
test('recibir de otro Voyen: se revisa antes, no duplica y conserva el orden', async () => {
  const { c, call, add } = await start(),
    a = await add('Ran', { year: 1985 }),
    b = await add('Vivir', { year: 1952 }),
    { id } = (await call('POST', '/api/lists', { name: 'K' })).json
  for (const w of [b, a]) await call('POST', `/api/lists/${id}/items`, { workId: w })
  const s = (await call('POST', '/api/shares', { kind: 'list', ref: id })).json
  const file = await (await c.app.request(`/api/public/${codeOf(s.path)}?download=1`)).json()
  // Quien recibe es otra instalación.
  const o = await start()
  await o.add('ran', { year: 1985 })
  const p = (await o.call('POST', '/api/receive/preview', { file })).json
  assert.deepEqual(
    p.items.map((i: any) => [i.title, !!i.workId]),
    [
      ['Vivir', false],
      ['Ran', true],
    ],
  )
  const n = () => o.c.db.get('select count(*) n from works')!.n
  assert.equal(n(), 1, 'ver no agrega')
  const r = (await o.call('POST', '/api/receive', { items: p.items, action: 'planned', by: 'ana', list: 'K' })).json
  assert.equal(n(), 2)
  assert.deepEqual(
    (await o.call('GET', `/api/lists/${r.list}`)).json.items.map((i: any) => i.title),
    ['Vivir', 'ran'],
  )
  assert.equal((await o.call('GET', `/api/works/${r.ids[0]}`)).json.recommendedBy, 'ana')
  // Enlace del mismo Voyen, basura y red privada.
  const here = await call('POST', '/api/receive/preview', { url: `http://localhost${s.path}` }, { host: 'localhost' })
  assert.equal(here.json.items.length, 2)
  for (const url of ['https://example.com/x', 'http://127.0.0.1:1/c/x-' + '0'.repeat(24)])
    assert.equal((await o.call('POST', '/api/receive/preview', { url })).status, 422, url)
  assert.match(
    (await o.call('POST', '/api/receive/preview', { url: `http://192.168.1.5/c/x-${'0'.repeat(24)}` })).json.error,
    /red privada/,
  )
  for (const bad of [{}, { ...(file as object), items: [{ title: 1 }] }, 'x'])
    assert.equal((await o.call('POST', '/api/receive/preview', { file: bad })).status, 422)
})
