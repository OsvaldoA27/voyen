import { strict as assert } from 'node:assert'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mock, test } from 'node:test'
import sharp from 'sharp'
import { createCloud } from '../../server/cloud/cloud.ts'
import { stripHtml } from '../../server/core/text.ts'
import { schedule } from '../../server/schedule.ts'
import { PublicProfile } from '../../server/social/profile.ts'
import { news, follows, refreshFollows } from '../../server/social/follow.ts'
import { artFile, isPicture, shrink } from '../../server/sources/jobs.ts'
import { parseFeed } from '../../server/sources/providers/podcast.ts'
import { client } from '../helpers.ts'

// Lo que encontró la revisión de la 0.5: una cuenta no debe poder detener a las demás ni dejar rastro de lo oculto.

const quick = (what: string, f: () => unknown) => {
  const t = performance.now()
  f()
  assert.ok(performance.now() - t < 1000, `${what}: ${Math.round(performance.now() - t)} ms`)
}
test('un RSS o un texto lleno de etiquetas sin cerrar no detiene el proceso', () => {
  const many = (s: string) => s.repeat(2e6 / s.length)
  quick('etiquetas', () => assert.equal(stripHtml(many('<'))!.length, 2e6))
  for (const s of ['<', '<title ', '<title>', '<![CDATA[', '<itunes:image ', '<enclosure ', '<item><enclosure url='])
    quick(s, () => {
      try {
        parseFeed(`<rss><channel><title>a</title>${many(s)}`)
        parseFeed(`<rss><channel><title>a</title><item><title>b</title>${many(s)}`)
      } catch {}
    })
  assert.equal(stripHtml('a <b>b</b> 1 < 2 &amp; c<br>d'), 'a b 1 < 2 & c\nd')
  const f = parseFeed(
    `<rss><channel><titles>no</titles><title lang="es"><![CDATA[Mi <b>programa</b>]]></title><itunes:image href="https://x.test/a.jpg?a=1&amp;b=2"/>
    <item><title>Uno</title><itunes:duration>1:00:00</itunes:duration><enclosure length="1" url="https://x.test/1.mp3?z" /></item></channel></rss>`,
  )
  assert.deepEqual(
    [f.title, f.image, f.units[0].title, f.units[0].runtime, f.media],
    ['Mi programa', 'https://x.test/a.jpg?a=1&b=2', 'Uno', 60, { 'x.test/1.mp3': 'Uno' }],
  )
})

test('solo entran imágenes de verdad, aunque digan serlo', async () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'
  for (const s of [svg, `<?xml version="1.0"?>${svg}`, `<!--ftypavif-->${svg}`, `\n${svg}`, 'hola', ''])
    await assert.rejects(shrink(Buffer.from(s), 'cover'), /no es una imagen/)
  const img = sharp({ create: { width: 20, height: 30, channels: 3, background: '#e0087a' } })
  for (const f of ['jpeg', 'png', 'webp', 'gif', 'avif'] as const) {
    const b = await img.clone().toFormat(f).toBuffer()
    assert.ok(isPicture(b), f)
    // Más de las que caben a la vez: todas terminan.
    for (const r of await Promise.all(Array.from({ length: 5 }, () => shrink(b, 'cover')))) assert.ok(isPicture(r), f)
  }
})

test('lo oculto tampoco se nota en los números ni en el año compartido', async () => {
  const c = await client()
  await c.setup()
  const add = async (title: string, hidden: boolean) => {
    const { id } = (
      await c.call('POST', '/api/works', { status: 'done', manual: { kind: 'movie', title, year: 2000 } })
    ).json
    const r = await c.call('POST', `/api/works/${id}/events`, {
      at: `${new Date().getUTCFullYear()}-01-01T12:00:00Z`,
      minutes: 100,
    })
    assert.ok(r.status < 300)
    if (hidden) await c.call('PATCH', `/api/works/${id}`, { hidden })
  }
  await add('OCULTA', true)
  await c.call('PUT', '/api/me/public', { handle: 'anita', live: true, sections: ['numbers', 'history'] })
  const nums = async () => (await (await c.app.request('/api/public/u/anita')).json()).numbers
  let n = await nums()
  assert.deepEqual([n.minutes, n.finished, n.activeDays, n.streak, n.kinds, n.days], [0, 0, 0, 0, [], []])
  const own = (await c.call('GET', `/api/stats?year=${n.year}`)).json
  assert.ok(own.minutes >= 100, 'sus propios números sí la cuentan')
  await add('Ran', false)
  n = await nums()
  assert.deepEqual([n.finished, n.kinds.length, n.kinds[0].works], [1, 1, 1])
})

const work = (n: number, more: object = {}) => ({
  n,
  kind: 'movie',
  title: `Obra ${n}`,
  cover: false,
  rating: 4,
  ids: [],
  ...more,
})
const page = (o: object = {}) => ({
  app: 'voyen',
  profile: 1,
  handle: 'vera',
  name: 'Vera',
  color: 1,
  bio: 'Hola',
  links: [],
  index: false,
  works: [work(1)],
  favorites: [],
  now: [],
  reviews: [],
  history: [],
  ratings: [1],
  planned: [],
  lists: [],
  numbers: null,
  ...o,
})
test('una página ajena con fechas o tipos inventados se rechaza', () => {
  const ok = (o: object) => PublicProfile.safeParse(page(o)).success
  const log = (day: string) => ({ history: [{ n: 1, season: null, number: null, from: null, day }] })
  assert.ok(ok({}) && ok(log('2026-02-03')))
  for (const d of ['zzz', '', '2026-99-99', '2026-02-03T00:00']) assert.ok(!ok(log(d)), d)
  for (const kind of ['__proto__', 'constructor!', 'A B', '']) assert.ok(!ok({ works: [work(1, { kind })] }), kind)
  assert.ok(!ok({ works: Array.from({ length: 3001 }, (_, i) => work(i)) }))
})
test('una obra con un año imposible no impide que te sigan', async () => {
  const c = await client()
  await c.setup()
  await c.call('POST', '/api/works', { status: 'planned', manual: { kind: 'movie', title: 'Futuro', year: 2000 } })
  c.db.run('update works set year=5000')
  await c.call('PUT', '/api/me/public', { handle: 'anita', live: true, sections: ['planned'] })
  const j = await (await c.app.request('/api/public/u/anita?full=1')).json()
  assert.equal(PublicProfile.parse(j).works[0].title, 'Futuro')
})

test('seguir muchas páginas grandes no las abre todas a la vez', async () => {
  const c = await client()
  await c.setup()
  const me = c.db.get('select id from users')!.id as number,
    at = '2026-01-01T00:00:00Z'
  // Una copia ilegible: si las listas la abrieran, fallarían.
  c.db.run(
    'insert into follows(user_id,url,name,bio,data,news,created_at,checked_at) values(?,?,?,?,?,?,?,?)',
    me,
    'https://a.test/u/vera',
    'Vera',
    'Hola',
    'NO ES JSON',
    JSON.stringify([{ day: '2026-02-03', w: work(1), review: null, at: null }]),
    at,
    at,
  )
  assert.equal(follows(c.db, me)[0].bio, 'Hola')
  assert.equal(news(c.db, me)[0].work.title, 'Obra 1')
})
test('lo que se sigue tiene un tope de espacio, también al actualizar', async () => {
  const c = await client()
  await c.setup()
  await c.call('PUT', '/api/me/public', { handle: 'anita', live: true, sections: ['planned'] })
  const id = (
    await c.call('POST', '/api/profiles', {
      name: 'Beto',
      username: 'beto',
      password: 'una-clave-larga',
      role: 'member',
    })
  ).json.id as number
  const beto = id ?? c.db.get("select id from users where username='beto'")!.id,
    old = '2020-01-01T00:00:00Z',
    add = (url: string, data: string) =>
      c.db.run(
        'insert into follows(user_id,url,name,data,created_at,checked_at) values(?,?,?,?,?,?)',
        beto,
        url,
        'x',
        data,
        old,
        old,
      )
  add('/u/anita', '{}')
  await refreshFollows(c.db, beto)
  assert.equal(c.db.get("select error from follows where url='/u/anita'")!.error, null)
  c.db.run('update follows set checked_at=?', old)
  add('https://lleno.test/u/otra', 'x'.repeat(40e6))
  c.db.run("update follows set checked_at='2999-01-01' where url like 'https%'")
  await refreshFollows(c.db, beto)
  assert.match(c.db.get("select error from follows where url='/u/anita'")!.error, /todo el espacio/)
})

test('una cuenta que no abre no detiene las tareas de las demás', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
  const err = mock.method(console, 'error', () => {})
  let runs = 0
  schedule(function* () {
    runs++
    throw new Error('base dañada')
  })
  for (let i = 0; i < 12; i++) {
    mock.timers.tick(15 * 60e3)
    await new Promise(r => setImmediate(r))
  }
  mock.timers.reset()
  err.mock.restore()
  assert.ok(runs > 20, String(runs))
})

test('una portada que termina de bajar tras borrar la obra o cerrar la cuenta no deja archivo', async () => {
  const c = await client()
  await c.setup()
  const { id } = (
      await c.call('POST', '/api/works', { status: 'planned', manual: { kind: 'movie', title: 'Ran', year: 1985 } })
    ).json,
    dir = mkdtempSync(join(tmpdir(), 'voyen-portadas-')),
    png = await sharp({ create: { width: 9, height: 9, channels: 3, background: '#fff' } })
      .png()
      .toBuffer()
  // Una portada de antes, por convertir: recorre el mismo camino que una recién bajada.
  const covers = join(dir, 'covers')
  mkdirSync(covers)
  writeFileSync(join(covers, `${id}.png`), png)
  c.db.run('update works set cover_file=? where id=?', `${id}.png`, id)
  const p = artFile(c.db, covers, id, 'cover')
  c.db.close()
  assert.equal(await p, null)
  assert.deepEqual(readdirSync(covers), [`${id}.png`])
})

test('nube: arrancar limpia lo cerrado y lo que quedó a medias, y nada más', async () => {
  const root = mkdtempSync(join(tmpdir(), 'voyen-arranque-')),
    make = () => createCloud({ root, host: 'nube.test' })
  let c = make()
  const post = (host: string, path: string, b: object) =>
      c.fetch(
        new Request(`http://${host}${path}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(b),
        }),
      ),
    create = (handle: string, invite: string) =>
      post('nube.test', '/api/cloud/homes', { invite, handle, password: 'una-clave-larga', tz: 'UTC', lang: 'es' })
  assert.equal((await create('ana', c.registry.invite())).status, 201)
  assert.equal((await create('eva', c.registry.invite())).status, 201)
  const code = c.registry.invite()
  c.registry.claim(code, 'beto', 9) // Se cortó la luz aquí.
  const eva = c.registry.find('eva')!.dir
  c.registry.closed('eva') // Y aquí, antes de borrar la carpeta.
  mkdirSync(join(root, 'homes', 'ajena'))
  c.close()
  c = make()
  assert.ok(!existsSync(join(root, 'homes', eva)))
  assert.ok(existsSync(join(root, 'homes', 'ajena')), 'lo desconocido no se toca')
  assert.ok(existsSync(join(root, 'homes', c.registry.find('ana')!.dir, 'voyen.db')))
  assert.equal((await create('beto', code)).status, 201, 'la invitación y el nombre vuelven a servir')
  c.close()
})
