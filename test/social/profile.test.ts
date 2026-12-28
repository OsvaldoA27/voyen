import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Server } from 'node:http'
import { serve } from '@hono/node-server'
import sharp from 'sharp'
import { client, family } from '../helpers.ts'
import { createPublicApp } from '../../server/app.ts'
import { page } from '../../server/routes/page.ts'
import { refreshFollows } from '../../server/social/follow.ts'
import { keepCover } from '../../server/sources/jobs.ts'
import { join } from 'node:path'

const ALL = ['favorites', 'now', 'reviews', 'history', 'ratings', 'planned', 'lists', 'numbers']
type Client = Awaited<ReturnType<typeof client>>
async function start(live: object = {}) {
  const c = await client()
  await c.setup()
  const add = async (title: string, more: object = {}, entry: object = {}, status = 'planned') => {
    const id = (await c.call('POST', '/api/works', { status, manual: { kind: 'movie', title, ...more } })).json
      .id as number
    if (Object.keys(entry).length) assert.equal((await c.call('PATCH', `/api/works/${id}`, entry)).status, 200)
    return id
  }
  const publish = async (b: object = {}) =>
    c.call('PUT', '/api/me/public', { handle: 'anita', live: true, sections: ALL, ...live, ...b })
  const open = async (path = '/api/public/u/anita') => {
    const r = await c.app.request(path),
      text = await r.text()
    return { status: r.status, text, headers: r.headers, json: () => JSON.parse(text) }
  }
  return { c, call: c.call, add, publish, open }
}
/** Levanta un Voyen de verdad en un puerto libre. */
const listen = (c: Client) =>
  new Promise<{ url: string; close: () => void }>(ok => {
    const s = serve({ fetch: c.app.fetch, port: 0, hostname: '127.0.0.1' }, i =>
      ok({ url: `http://127.0.0.1:${i.port}`, close: () => (s.close(), (s as Server).closeAllConnections()) }),
    )
  })

test('la página nace apagada, y al encenderla enseña solo lo elegido', async () => {
  const { c, call, add, publish, open } = await start(),
    ran = await add(
      'Ran',
      { year: 1985 },
      { rating: 5, favorite: true, notes: 'NOTA', tags: ['ETIQUETA'], review: 'Enorme.' },
    ),
    oculta = await add('OCULTA', {}, { rating: 5, favorite: true, hidden: true, review: 'nada' })
  await call('POST', `/api/works/${ran}/events`, {
    at: '2026-03-04T21:37:00Z',
    companions: 'EVA',
    device: 'TELE',
    platform: 'PLATAFORMA',
    note: 'SECRETO',
  })
  await call('POST', `/api/works/${oculta}/events`, { at: '2026-03-05T12:00:00Z' })
  const mine = (await call('GET', '/api/me/public')).json
  assert.deepEqual([mine.handle, mine.live], ['ana', false])
  assert.equal((await open('/api/public/u/ana')).status, 404)
  assert.equal((await publish({ live: false })).status, 200)
  assert.equal((await open()).status, 404, 'guardada pero apagada')
  await publish({ bio: 'Cine viejo', links: [{ label: 'Blog', url: 'https://ejemplo.org' }] })
  const r = await open(),
    d = r.json()
  assert.match(r.headers.get('x-robots-tag')!, /noindex/)
  assert.deepEqual([d.name, d.bio, d.links.length], ['ana', 'Cine viejo', 1])
  assert.deepEqual(
    d.works.map((w: any) => [w.title, w.rating]),
    [['Ran', 5]],
  )
  assert.deepEqual(
    d.reviews.map((x: any) => x.text),
    ['Enorme.'],
  )
  assert.deepEqual(d.history, [{ n: ran, day: '2026-03-04', season: null, from: null, number: null }])
  for (const no of ['OCULTA', 'NOTA', 'ETIQUETA', 'EVA', 'TELE', 'PLATAFORMA', 'SECRETO', '21:37', 'username'])
    assert.ok(!r.text.includes(no), no)
  // Las portadas siguen la misma regla.
  const img = await sharp({ create: { width: 20, height: 30, channels: 3, background: '#a00' } })
    .png()
    .toBuffer()
  for (const w of [ran, oculta]) await keepCover(c.db, join(c.dataDir, 'covers'), w, img)
  assert.equal((await open(`/api/public/u/anita/covers/${ran}`)).status, 200)
  assert.equal((await open(`/api/public/u/anita/covers/${oculta}`)).status, 404)
  assert.equal((await open('/api/public/u/anita/card.jpg')).headers.get('content-type'), 'image/jpeg')
  // Sin el apartado de calificaciones no salen estrellas en ningún lado.
  await publish({ sections: ['favorites'] })
  const less = (await open()).json()
  assert.deepEqual([less.works[0].rating, less.reviews, less.history, less.numbers], [null, [], [], null])
  await publish({ sections: [] })
  assert.equal((await open(`/api/public/u/anita/covers/${ran}`)).status, 404)
})
test('dirección: válida, única y sin revelar el usuario; un perfil infantil no tiene', async () => {
  const { c, ana, asLuis, mia } = await family(),
    put = (who: typeof ana, b: object) => who('PUT', '/api/me/public', { live: true, ...b })
  for (const handle of ['a', '-ana', 'ana_1', '../x', 'a'.repeat(31)])
    assert.equal((await put(ana, { handle })).status, 422)
  assert.equal((await put(ana, { handle: 'Cine-Raro' })).status, 200)
  assert.equal((await put(asLuis, { handle: 'cine-raro' })).status, 409)
  for (const url of ['javascript:alert(1)', 'data:text/html,x'])
    assert.equal((await put(ana, { handle: 'cine-raro', links: [{ label: 'x', url }] })).status, 422)
  c.db.run("insert into public_profiles(user_id,handle,live) values(?,'mia',1)", mia)
  assert.equal((await c.app.request('/api/public/u/mia')).status, 404)
  await put(asLuis, { handle: 'luisito' })
  const luis = c.db.get("select user_id u from public_profiles where handle='luisito'")!.u
  await ana('PATCH', `/api/profiles/${luis}`, { role: 'child' })
  assert.equal(c.db.get('select 1 from public_profiles where user_id=?', luis), undefined)
})
test('reseñas: con fecha, con aviso de spoilers, y viajan en el respaldo', async () => {
  const { c, call, add, publish, open } = await start(),
    a = await add('Ran', {}, { review: 'Muere al final', reviewSpoiler: true })
  const at = () => c.db.get('select reviewed_at a from entries where work_id=?', a)!.a
  const first = at()
  assert.ok(first)
  await call('PATCH', `/api/works/${a}`, { review: 'Corregida' })
  assert.equal(at(), first, 'corregir no la vuelve nueva')
  const all = (await call('GET', '/api/export.json')).json
  await call('PATCH', `/api/works/${a}`, { review: '' })
  assert.equal(at(), null)
  await call('POST', '/api/restore', all)
  await publish()
  const d = (await open()).json()
  assert.deepEqual([d.reviews[0].text, d.reviews[0].spoiler], ['Corregida', true])
  const feed = (await open('/api/public/u/anita/feed.xml')).text
  assert.ok(!feed.includes('Corregida'), 'el canal no suelta spoilers')
})
test('página y canal: sin HTML ajeno, y buscadores solo si se permite', async () => {
  const { c, add, publish, open } = await start()
  await add('</title><script>&\u0007', {}, { review: '<b>x</b>', favorite: true })
  await publish({ bio: '"><script>alert(1)</script>' })
  const html =
      '<head><title>x</title><meta property="og:title" content="x" /><meta property="og:description" content="x" /></head>',
    at = () => page(c.db, html, new URL('https://v.test/u/anita'))
  assert.ok(!at().includes('<script>'))
  assert.match(at(), /noindex/)
  assert.match(at(), /application\/atom\+xml/)
  const feed = (await open('/api/public/u/anita/feed.xml')).text
  assert.ok(!/<script|<b>|\u0007/i.test(feed))
  await publish({ index: true })
  assert.ok(!at().includes('noindex'))
  assert.equal((await open()).headers.get('x-robots-tag'), null)
  assert.ok(!page(c.db, html, new URL('https://v.test/u/nadie')).includes('og:image" content="https'))
})
test('seguir a alguien de otro Voyen: comparar, novedades, portadas y que la apague', async () => {
  const a = await start(),
    b = await start({ handle: 'beto' }),
    img = await sharp({ create: { width: 20, height: 30, channels: 3, background: '#0a0' } })
      .png()
      .toBuffer()
  const mk = async (who: typeof a, l: [string, number, string][]) => {
    for (const [t, r, s] of l) await who.add(t, { year: 2000 }, r ? { rating: r } : {}, s)
  }
  await mk(a, [
    ['Ran', 5, 'done'],
    ['Vivir', 4.5, 'done'],
    ['Mala', 1, 'done'],
    ['Joya', 5, 'done'],
    ['Juntos', 0, 'planned'],
  ])
  await mk(b, [
    ['Ran', 4.5, 'done'],
    ['Vivir', 4.5, 'done'],
    ['Mala', 4, 'done'],
    ['Juntos', 0, 'planned'],
  ])
  const joya = a.c.db.get("select id from works where title='Joya'")!.id
  await a.call('PATCH', `/api/works/${joya}`, { review: 'Véanla' })
  await keepCover(a.c.db, join(a.c.dataDir, 'covers'), joya, img)
  await a.publish()
  const s = await listen(a.c)
  try {
    assert.equal((await b.call('POST', '/api/follows', { url: 'https://ejemplo.org/x' })).status, 422)
    assert.equal((await b.call('POST', '/api/follows', { url: `${s.url}/u/nadie` })).status, 422)
    const r = await b.call('POST', '/api/follows', { url: `${s.url}/u/anita` })
    assert.equal(r.status, 201, JSON.stringify(r.json))
    const id = r.json.id
    assert.equal((await b.call('POST', '/api/follows', { url: `${s.url}/u/anita/` })).status, 409)
    const x = (await b.call('GET', `/api/follows/${id}`)).json,
      names = (l: any[]) => l.map(w => w.title).sort()
    assert.deepEqual([x.both, x.agree], [3, 2])
    assert.deepEqual(
      [names(x.loved), names(x.apart), names(x.forYou), names(x.together)],
      [['Ran', 'Vivir'], ['Mala'], ['Joya'], ['Juntos']],
    )
    const [n] = (await b.call('GET', '/api/follows/news')).json
    assert.deepEqual([n.work.title, n.review.text, n.work.workId], ['Joya', 'Véanla', null])
    const cover = await b.call('GET', `/api/follows/${id}/covers/${joya}`)
    assert.equal(cover.headers.get('content-type'), 'image/webp')
    assert.equal((await b.call('GET', `/api/follows/${id}/covers/99999`)).status, 404)
    // Un corte conserva la copia; apagar la página se la lleva.
    const again = async () => {
      b.c.db.run("update follows set checked_at='2020-01-01'")
      await refreshFollows(b.c.db)
      return b.c.db.get('select data,error from follows')!
    }
    a.c.db.run("update users set name='Anabel'")
    assert.equal((await again()).error, null)
    assert.equal((await b.call('GET', '/api/follows')).json[0].name, 'Anabel')
    await a.publish({ live: false })
    const off = await again()
    assert.match(off.error, /apagó/)
    assert.ok(!off.data.includes('Joya'))
    await a.publish()
    assert.equal((await again()).error, null)
    s.close()
    const down = await again()
    assert.ok(down.error && down.data.includes('Joya'))
  } finally {
    s.close()
  }
})
test('seguir dentro de casa no sale a la red, y solo quien administra alcanza una red privada', async () => {
  const { ana, asLuis, work } = await family()
  await work(ana, { kind: 'movie', title: 'Ran' }, 'planned')
  await ana('PUT', '/api/me/public', { handle: 'anita', live: true, sections: ALL })
  assert.equal((await ana('POST', '/api/follows', { url: 'http://localhost/u/anita' })).status, 422, 'a mí no')
  const r = await asLuis('POST', '/api/follows', { url: 'http://localhost/u/anita' })
  assert.equal(r.status, 201)
  assert.equal((await asLuis('GET', '/api/follows')).json[0].url, '/u/anita')
  assert.equal((await ana('GET', `/api/follows/${r.json.id}`)).status, 404, 'es de Luis')
  const no = await asLuis('POST', '/api/follows', { url: 'http://127.0.0.1:9/u/otra' })
  assert.equal(no.status, 422)
  assert.match(no.json.error, /red privada/)
})
test('puerto público: enseña lo compartido y lo privado ahí no existe', async () => {
  const { c, call, add, publish } = await start(),
    ran = await add('Ran', {}, { favorite: true }),
    s = (await call('POST', '/api/shares', { kind: 'work', ref: ran })).json
  await publish()
  const { token } = (await call('POST', '/api/tokens', { name: 'x' })).json,
    only = createPublicApp(c.db, { dataDir: c.dataDir }),
    at = async (path: string, init?: RequestInit) => (await only.request(path, init)).status
  assert.equal(await at('/api/public/u/anita'), 200)
  assert.equal(await at(`/api/public/${s.path.split('-').at(-1)}`), 200)
  const auth = { headers: { authorization: `Bearer ${token}` } }
  assert.equal((await c.app.request('/api/me', auth)).status, 200, 'el acceso sirve en el puerto privado')
  for (const p of ['/api/me', '/api/works', '/api/export.json', '/api/profiles', '/api/profiles/pick', '/api/follows'])
    assert.equal(await at(p, auth), 404, p)
  for (const p of ['/api/login', '/api/setup', '/api/restore', '/api/public/u/anita'])
    assert.equal(await at(p, { ...auth, method: 'POST', body: '{}' }), 404, p)
})
