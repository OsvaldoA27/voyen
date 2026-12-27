import { test } from 'node:test'
import assert from 'node:assert/strict'
import { client } from '../helpers.ts'
import { applyDetails } from '../../server/sources/jobs.ts'
import { isPrivate, safeGet } from '../../server/core/net.ts'

test('alta única, sesión, salida y token', async () => {
  const c = await client()
  assert.equal((await c.call('GET', '/api/home')).status, 401)
  assert.equal((await c.call('GET', '/api/state')).json.setup, true)
  assert.equal((await c.call('POST', '/api/setup', { username: 'ana', password: 'corta' })).status, 422)
  const r = await c.setup()
  assert.equal(r.status, 201)
  assert.match(r.headers.get('set-cookie')!, /HttpOnly/i)
  assert.match(r.headers.get('set-cookie')!, /SameSite=Lax/i)
  assert.equal((await c.setup()).status, 409)
  assert.equal((await c.call('GET', '/api/home')).json.empty, true)
  const { token, id } = (await c.call('POST', '/api/tokens', { name: 'ext' })).json,
    h = { authorization: `Bearer ${token}` }
  assert.equal(c.db.get('select token_hash h from tokens')!.h.includes(token), false)
  assert.equal((await c.call('GET', '/api/home', undefined, h)).status, 200)
  for (const [m, p] of [
    ['GET', '/api/tokens'],
    ['POST', '/api/me/password'],
    ['GET', '/api/export.json'],
    ['POST', '/api/restore'],
    ['PATCH', '/api/me/settings'],
  ])
    assert.equal((await c.call(m, p, m === 'GET' ? undefined : {}, h)).status, 403, p)
  await c.call('DELETE', `/api/tokens/${id}`)
  assert.equal((await c.call('GET', '/api/home', undefined, h)).status, 401)
  await c.call('POST', '/api/logout', {}, { keep: '1' })
  assert.equal((await c.call('GET', '/api/home')).status, 401)
})
test('límite de intentos de acceso', async () => {
  const c = await client(() => '9.9.9.9')
  await c.setup()
  c.signOut()
  const rs = []
  for (let i = 0; i < 9; i++) rs.push((await c.call('POST', '/api/login', { username: 'ana', password: 'mal' })).status)
  assert.deepEqual([rs[0], rs[8]], [401, 429])
  assert.equal((await c.call('POST', '/api/login', { username: 'ana', password: 'una-clave-larga' })).status, 429)
})
test('cambiar contraseña cierra otras sesiones', async () => {
  const c = await client()
  await c.setup()
  const other = (
    await c.app.request('/api/login', {
      method: 'POST',
      body: JSON.stringify({ username: 'ANA', password: 'una-clave-larga' }),
    })
  ).headers
    .get('set-cookie')!
    .split(';')[0]
  assert.equal((await c.call('POST', '/api/me/password', { current: 'no', next: 'otra-clave-larga' })).status, 403)
  assert.equal(
    (await c.call('POST', '/api/me/password', { current: 'una-clave-larga', next: 'otra-clave-larga' })).status,
    200,
  )
  assert.equal((await c.call('GET', '/api/home')).status, 200)
  assert.equal((await c.app.request('/api/home', { headers: { cookie: other } })).status, 401)
})
test('CSRF: origen ajeno rechazado', async () => {
  const c = await client()
  await c.setup()
  assert.equal(
    (await c.call('POST', '/api/works', { manual: { kind: 'movie', title: 'x' } }, { 'sec-fetch-site': 'cross-site' }))
      .status,
    403,
  )
  assert.equal(
    (
      await c.call(
        'POST',
        '/api/works',
        { manual: { kind: 'movie', title: 'x' } },
        { origin: 'https://evil.test', host: 'voyen.test' },
      )
    ).status,
    403,
  )
})
test('flujo por API: crear, avanzar, editar, deshacer y borrar', async () => {
  const c = await client()
  await c.setup()
  const { id } = (
    await c.call('POST', '/api/works', { status: 'planned', manual: { kind: 'manga', title: 'Vagabond', total: 327 } })
  ).json
  const e = (await c.call('POST', `/api/works/${id}/next`, {})).json
  let w = (await c.call('GET', `/api/works/${id}`)).json
  assert.deepEqual([w.status, w.progress.next.number, w.eventCount], ['active', 2, 1])
  w = (
    await c.call('PATCH', `/api/works/${id}`, {
      rating: 4.5,
      tags: ['a', 'a', 'b'],
      favorite: true,
      status: 'dropped',
      dropReason: 'Lento',
    })
  ).json
  assert.deepEqual([w.rating, w.tags, w.favorite, w.dropReason], [4.5, ['a', 'b'], true, 'Lento'])
  assert.equal((await c.call('PATCH', `/api/works/${id}`, { rating: 4.3 })).status, 422)
  await c.call('DELETE', `/api/events/${e.id}`)
  assert.equal((await c.call('GET', `/api/works/${id}`)).json.eventCount, 0)
  assert.equal((await c.call('DELETE', `/api/works/${id}`)).status, 200)
  assert.equal((await c.call('GET', `/api/works/${id}`)).status, 404)
})
test('entradas inválidas no rompen', async () => {
  const c = await client()
  await c.setup()
  for (const [m, p, b, s] of [
    ['POST', '/api/works', '{mal', 400],
    ['POST', '/api/works', { manual: { kind: 'nada', title: 'x' } }, 422],
    ['POST', '/api/works', { manual: { kind: 'movie', title: 'x', url: 'javascript:alert(1)' } }, 422],
    ['POST', '/api/works', { provider: '__proto__', externalId: '1', kind: 'movie' }, 422],
    ['GET', '/api/works/abc', undefined, 404],
    ['GET', '/api/nada', undefined, 404],
    ['PATCH', '/api/me/settings', { tz: 'Marte/Uno' }, 422],
    ['GET', '/api/library?q=%27%20or%201=1--&sort=;drop', undefined, 200],
    ['GET', '/api/history?before=x_y', undefined, 200],
  ] as const)
    assert.equal((await c.call(m, p, b)).status, s, `${m} ${p}`)
})
test('tipos propios', async () => {
  const c = await client()
  await c.setup()
  const { slug } = (
    await c.call('POST', '/api/kinds', {
      label: 'Obra de teatro',
      plural: 'Teatro',
      unit: 'función',
      mode: 'once',
      minutes: 120,
    })
  ).json
  const { id } = (await c.call('POST', '/api/works', { manual: { kind: slug, title: 'Hamlet' } })).json
  await c.call('POST', `/api/works/${id}/next`, {})
  assert.equal((await c.call('GET', `/api/works/${id}`)).json.status, 'done')
  assert.equal((await c.call('DELETE', `/api/kinds/${slug}`)).status, 409)
})
test('webhook con token en URL y captura por API', async () => {
  const c = await client()
  await c.setup()
  const { token } = (await c.call('POST', '/api/tokens', { name: 'j' })).json
  const b = { NotificationType: 'PlaybackStop', PlayedToCompletion: true, ItemType: 'Movie', Name: 'Heat', Year: 1995 }
  assert.equal((await c.call('POST', '/api/hooks/jellyfin?token=mal', b)).status, 401)
  assert.equal((await c.call('POST', `/api/hooks/jellyfin?token=${token}`, b)).json.status, 'pending')
  const f = new FormData()
  f.set('payload', JSON.stringify({ event: 'media.scrobble', Metadata: { type: 'movie', title: 'Ronin', year: 1998 } }))
  assert.equal(
    (await (await c.app.request(`/api/hooks/plex?token=${token}`, { method: 'POST', body: f })).json()).status,
    'pending',
  )
  const [p] = (await c.call('GET', '/api/captures')).json
  assert.equal((await c.call('POST', `/api/captures/${p.id}/resolve`, { create: true })).json.logged, 1)
})
test('la clave de TMDB nunca sale por la API', async () => {
  const c = await client()
  await c.setup()
  await c.call('PATCH', '/api/me/settings', { tmdbKey: 'secreto123' })
  const me = await c.call('GET', '/api/me')
  assert.equal(me.json.hasTmdb, true)
  assert.ok(!JSON.stringify(me.json).includes('secreto123'))
  assert.ok(!JSON.stringify((await c.call('GET', '/api/export.json')).json).includes('secreto123'))
})
test('SSRF: direcciones privadas bloqueadas', async () => {
  for (const ip of [
    '127.0.0.1',
    '10.1.1.1',
    '192.168.1.1',
    '169.254.169.254',
    '172.20.0.1',
    '100.64.1.1',
    '::1',
    'fd00::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '0.0.0.0',
  ])
    assert.ok(isPrivate(ip), ip)
  for (const ip of ['1.1.1.1', '2606:4700::1111', '172.32.0.1']) assert.ok(!isPrivate(ip), ip)
  for (const u of [
    'http://127.0.0.1:5432/',
    'http://localhost/',
    'http://[::1]/',
    'http://2130706433/',
    'http://0x7f.1/',
    'file:///etc/passwd',
    'gopher://x',
  ])
    await assert.rejects(safeGet(u, { maxBytes: 10 }), /permitida|admite|válida/, u)
})

test('bases para app móvil: acceso por dispositivo y reenvío sin duplicar', async () => {
  const c = await client()
  await c.setup()
  const cred = { username: 'ana', password: 'una-clave-larga', device: 'Teléfono' }
  const r = await c.call('POST', '/api/login', cred)
  assert.equal(r.status, 201)
  assert.equal(r.headers.get('set-cookie'), null)
  const h = { authorization: `Bearer ${r.json.token}` }
  const { id } = (
    await c.call('POST', '/api/works', { manual: { kind: 'manga', title: 'Berserk' }, status: 'active' }, h)
  ).json
  const log = { number: 1, clientId: '6f1c2c1e-2d0b-4b5a-9a3e-0c8f6f7b2a11' }
  assert.equal((await c.call('POST', `/api/works/${id}/events`, log, h)).json.duplicate, false)
  assert.equal((await c.call('POST', `/api/works/${id}/events`, log, h)).json.duplicate, true)
  assert.equal((await c.call('POST', '/api/login', { ...cred, password: 'mala' })).status, 401)
})

test('renovar datos guarda la imagen ancha y no cuenta como actividad', async () => {
  const c = await client()
  await c.setup()
  const { id } = (await c.call('POST', '/api/works', { manual: { kind: 'tv', title: 'Dark' }, status: 'active' })).json
  c.db.run("update entries set updated_at='2020-01-01T00:00:00.000Z'")
  applyDetails(c.db, id, { kind: 'tv', title: 'Dark', backdropUrl: 'https://example.com/a.jpg' })
  const w = (await c.call('GET', `/api/works/${id}`)).json
  assert.equal(w.updatedAt, '2020-01-01T00:00:00.000Z')
  assert.match(w.backdrop, /^\/api\/backdrops\//)
  c.db.run("update works set backdrop_file='1-ancha.jpg'")
  applyDetails(c.db, id, { kind: 'tv', title: 'Dark', backdropUrl: 'https://example.com/a.jpg' })
  assert.equal(c.db.get('select backdrop_file f from works')!.f, '1-ancha.jpg')
  applyDetails(c.db, id, { kind: 'tv', title: 'Dark', backdropUrl: 'https://example.com/b.jpg' })
  assert.equal(c.db.get('select backdrop_file f from works')!.f, null)
})

test('los intentos simultáneos de contraseña no evaden el límite', async () => {
  const c = await client(() => 'ataque')
  await c.setup()
  const codes = await Promise.all(
    Array.from({ length: 12 }, (_, i) =>
      c.call('POST', '/api/login', { username: 'ana', password: `mala-${i}` }).then(r => r.status),
    ),
  )
  assert.equal(codes.filter(x => x === 401).length, 8)
  assert.equal(codes.filter(x => x === 429).length, 4)
})
test('las imágenes se guardan reducidas y lo que no es imagen no rompe nada', async () => {
  const { default: sharp } = await import('sharp'),
    { artFile } = await import('../../server/sources/jobs.ts'),
    { mkdirSync, readdirSync, statSync, writeFileSync } = await import('node:fs'),
    { join } = await import('node:path')
  const c = await client()
  await c.setup()
  const dir = join(c.dataDir, 'covers')
  mkdirSync(dir)
  writeFileSync(
    join(dir, '1.png'),
    await sharp({ create: { width: 1400, height: 2100, channels: 3, background: '#c06' } })
      .png()
      .toBuffer(),
  )
  writeFileSync(join(dir, '2.jpg'), 'no soy una imagen')
  // Empieza como un JPEG, pero está dañada: se guarda como vino, para no bajarla en cada visita.
  writeFileSync(join(dir, '3.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]))
  for (const [id, f] of [
    [1, '1.png'],
    [2, '2.jpg'],
    [3, '3.jpg'],
  ] as const)
    c.db.run("insert into works(id,kind,title,created_at,cover_file) values(?,'movie','x','2024-01-01',?)", id, f)
  const f = (await artFile(c.db, dir, 1, 'cover'))!
  assert.equal((await sharp(f).metadata()).width, 480)
  assert.ok(statSync(f).size < 20_000)
  assert.equal(await artFile(c.db, dir, 2, 'cover'), null)
  assert.match((await artFile(c.db, dir, 3, 'cover'))!, /3-o\.jpg$/)
  assert.deepEqual(readdirSync(dir).sort(), ['1.webp', '2.jpg', '3-o.jpg'])
})
