import { strict as assert } from 'node:assert'
import { existsSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'

process.env.CLOUD_HOST = 'nube.test'
const { createCloud } = await import('../../server/cloud/cloud.ts')
const PASS = 'una-clave-larga'
const clouds: { close: () => void }[] = []
after(() => clouds.forEach(c => c.close()))

function cloud(o: { max?: number; quotaMb?: number } = {}) {
  const ip = `9.9.9.${clouds.length}`,
    root = mkdtempSync(join(tmpdir(), 'voyen-nube-')),
    c = createCloud({ root, host: 'nube.test', ip: () => ip, ...o })
  clouds.push(c)
  const at = (sub: string) => {
    let cookie = ''
    return async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
      const r = await c.fetch(
        new Request(`http://${sub ? `${sub}.` : ''}nube.test${path}`, {
          method,
          redirect: 'manual',
          headers: { 'content-type': 'application/json', ...(cookie && { cookie }), ...headers },
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
      )
      const set = r.headers.get('set-cookie')
      if (set) cookie = set.split(';')[0]
      const text = await r.text()
      return {
        status: r.status,
        cookie,
        headers: r.headers,
        json: text.startsWith('{') || text.startsWith('[') ? JSON.parse(text) : text,
      }
    }
  }
  const create = (handle: string, invite = c.registry.invite()) =>
    at('')('POST', '/api/cloud/homes', { invite, handle, password: PASS, tz: 'UTC', lang: 'es' })
  const enter = async (handle: string) => {
    const call = at(handle),
      r = await call('POST', '/api/login', { username: handle, password: PASS })
    assert.equal(r.status, 200)
    return call
  }
  return { c, root, at, create, enter }
}
const movie = (title: string) => ({ status: 'done', manual: { kind: 'movie', title, year: 2000 } })

test('crear cuenta: hace falta una invitación, sirve una vez y no se pierde si algo falla', async () => {
  const { c, create, at } = cloud(),
    code = c.registry.invite()
  assert.equal((await create('ana', 'inventada')).status, 403)
  for (const bad of ['An a', '-ana', 'a', '../x', 'ana.b']) assert.equal((await create(bad, code)).status, 422, bad)
  assert.equal((await create('www', code)).status, 409)
  const r = await create('ana', code)
  assert.deepEqual([r.status, r.json.url], [201, 'http://ana.nube.test'])
  assert.equal((await create('beto', code)).status, 403, 'ya se usó')
  assert.equal((await create('ana')).status, 409, 'ocupado')
  const old = c.registry.invite(-1)
  assert.equal((await create('beto', old)).status, 403, 'venció')
  assert.equal((await at('ana')('POST', '/api/setup', { username: 'x', password: PASS })).status, 404)
  assert.equal((await at('nadie')('GET', '/api/state')).status, 404)
  const ask = async (d: string) => (await at('')('GET', `/api/cloud/ask?domain=${d}`)).status
  assert.deepEqual(
    [await ask('nube.test'), await ask('ana.nube.test'), await ask('nadie.nube.test'), await ask('ana.otro.test')],
    [200, 200, 404, 404],
    'certificados solo para lo que existe',
  )
})

test('dos solicitudes a la vez con la misma invitación crean una sola cuenta', async () => {
  const { c, create } = cloud(),
    code = c.registry.invite(),
    r = await Promise.all([create('uno', code), create('dos', code)])
  assert.deepEqual(r.map(x => x.status).sort(), [201, 403])
})

test('una cuenta no alcanza nada de otra: ni sesión, ni accesos, ni obras, ni intentos fallidos', async () => {
  const { create, enter, at } = cloud()
  await create('ana')
  await create('beto')
  const ana = await enter('ana'),
    beto = await enter('beto'),
    id = (await ana('POST', '/api/works', movie('Secreta'))).json.id
  assert.equal((await beto('GET', `/api/works/${id}`)).status, 404, 'mismo número, otra base')
  const { cookie } = await ana('GET', '/api/me'),
    { token } = (await ana('POST', '/api/tokens', { name: 'x' })).json
  assert.equal((await at('beto')('GET', '/api/me', undefined, { cookie })).status, 401)
  assert.equal((await at('beto')('GET', '/api/me', undefined, { authorization: `Bearer ${token}` })).status, 401)
  assert.equal((await at('ana')('GET', '/api/me', undefined, { authorization: `Bearer ${token}` })).status, 200)
  // Los dos son el perfil 1: agotar los intentos de una no bloquea a la otra.
  for (let i = 0; i < 9; i++) await beto('POST', '/api/me/password', { current: 'no', next: PASS })
  assert.equal((await beto('POST', '/api/me/password', { current: PASS, next: PASS })).status, 429)
  assert.equal((await ana('POST', '/api/me/password', { current: PASS, next: PASS })).status, 200)
  const csrf = { 'sec-fetch-site': 'same-site' }
  assert.equal((await ana('POST', '/api/works', movie('X'), csrf)).status, 403, 'otro subdominio no escribe')
})

test('nadie usa la nube para mirar la red del servidor ni cambia ajustes de todos', async () => {
  const { create, enter } = cloud()
  await create('ana')
  const ana = await enter('ana')
  const kodi = await ana('POST', '/api/links', {
    kind: 'kodi',
    config: { url: 'http://127.0.0.1:1', user: 'a', password: 'b' },
  })
  assert.match(kodi.json.error, /la nube no la alcanza/)
  const jelly = await ana('POST', '/api/import/jellyfin', {
    server: 'http://169.254.169.254',
    key: 'a'.repeat(32),
    user: 'x',
  })
  assert.match(jelly.json.error, /red privada/)
  const follow = await ana('POST', '/api/follows', { url: 'http://127.0.0.1:4750/u/alguien' })
  assert.match(follow.json.error, /red privada/)
  assert.equal((await ana('PATCH', '/api/server', { contact: 'x' })).status, 403)
  assert.equal((await ana('GET', '/api/me')).json.private.server, null)
})

test('página pública en la raíz del subdominio, y seguirse entre cuentas sin salir a la red', async () => {
  const { create, enter, at, c } = cloud()
  await create('ana')
  await create('beto')
  const ana = await enter('ana'),
    beto = await enter('beto')
  assert.notEqual((await at('ana')('GET', '/')).status, 302, 'sin página no hay a dónde ir')
  const id = (await ana('POST', '/api/works', movie('Joya'))).json.id
  await ana('PATCH', `/api/works/${id}`, { rating: 5 })
  const page = { handle: 'anita', live: true, bio: '', links: [], sections: ['ratings'], index: false }
  assert.equal((await ana('PUT', '/api/me/public', page)).status, 200)
  const root = await at('ana')('GET', '/')
  assert.deepEqual([root.status, root.headers.get('location')], [302, '/u/anita'])
  assert.notEqual((await ana('GET', '/')).status, 302, 'su dueña entra a la app')
  const f = await beto('POST', '/api/follows', { url: 'http://ana.nube.test/u/anita' })
  assert.equal(f.status, 201)
  const d = (await beto('GET', `/api/follows/${f.json.id}`)).json
  assert.deepEqual(
    d.forYou.map((w: any) => w.title),
    ['Joya'],
  )
  c.registry.suspend('ana', true)
  assert.equal((await at('ana')('GET', '/u/anita')).status, 404)
  assert.equal((await ana('GET', '/api/me')).status, 404, 'suspendida, ni con sesión')
  c.registry.suspend('ana', false)
  assert.equal((await ana('GET', '/api/me')).status, 200)
})

test('cerrar la cuenta borra sus archivos y aparta el nombre', async () => {
  const { create, enter, at, c, root } = cloud({ max: 2 })
  await create('ana')
  await create('beto')
  assert.equal((await create('carla')).status, 409, 'ya no cabe')
  const ana = await enter('ana'),
    dir = join(root, 'homes', c.registry.find('ana')!.dir)
  assert.ok(existsSync(join(dir, 'voyen.db')))
  assert.equal((await ana('POST', '/api/cloud/close', { password: 'otra' })).status, 403)
  assert.ok(existsSync(dir))
  assert.equal((await ana('POST', '/api/cloud/close', { password: PASS })).status, 200)
  assert.ok(!existsSync(dir))
  assert.equal(readdirSync(join(root, 'homes')).length, 1)
  assert.equal((await at('ana')('GET', '/api/state')).status, 404)
  assert.equal((await create('ana')).status, 409, 'nadie hereda a sus seguidores')
  assert.equal((await create('carla')).status, 201, 'su lugar sí se libera')
  assert.deepEqual([...c.places()].length, 2)
})

test('con el espacio lleno se puede leer y borrar, pero no guardar', async () => {
  const { create, enter, c, root } = cloud({ quotaMb: 2 })
  await create('ana')
  const dir = join(root, 'homes', c.registry.find('ana')!.dir)
  writeFileSync(join(dir, 'relleno'), Buffer.alloc(3 * 2 ** 20))
  const ana = await enter('ana')
  assert.match((await ana('POST', '/api/works', movie('X'))).json.error, /límite de espacio/)
  assert.equal((await ana('GET', '/api/me')).status, 200)
  assert.equal((await ana('GET', '/api/export.json')).status, 200)
  assert.equal((await ana('POST', '/api/logout')).status, 200)
})

test('crear cuentas sin parar desde un mismo lugar se frena', async () => {
  const { create } = cloud()
  for (let i = 0; i < 10; i++) assert.equal((await create('ana', 'inventada')).status, 403)
  assert.equal((await create('ana', 'inventada')).status, 429)
})

test('equivocarse en una cuenta no bloquea a las demás de la misma red, pero probar en todas sí se frena', async () => {
  const { create, at } = cloud()
  await create('ana')
  await create('beto')
  const bad = (h: string) => at(h)('POST', '/api/login', { username: h, password: 'otra-cosa' })
  for (let i = 0; i < 8; i++) assert.equal((await bad('ana')).status, 401)
  assert.equal((await bad('ana')).status, 429)
  assert.equal((await at('beto')('POST', '/api/login', { username: 'beto', password: PASS })).status, 200)
})
test('cerrar dos veces a la vez cierra una', async () => {
  const { create, enter, root, c } = cloud()
  await create('ana')
  const ana = await enter('ana'),
    dir = c.registry.find('ana')!.dir
  const r = await Promise.all([1, 2].map(() => ana('POST', '/api/cloud/close', { password: PASS })))
  assert.ok(r.every(x => x.status === 200))
  assert.ok(!existsSync(join(root, 'homes', dir)))
})
