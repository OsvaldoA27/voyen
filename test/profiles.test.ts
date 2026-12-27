import { test } from 'node:test'
import assert from 'node:assert/strict'
import { client } from './helpers.ts'

/** Otra persona o equipo contra el mismo servidor, con su propia cookie. */
function device(c: Awaited<ReturnType<typeof client>>) {
  let cookie = ''
  return async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const r = await c.app.request(path, {
      method,
      headers: { cookie, 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    cookie = r.headers.get('set-cookie')?.split(';')[0] ?? cookie
    return { status: r.status, json: (await r.json().catch(() => null)) as any }
  }
}
export async function family() {
  const c = await client()
  await c.setup()
  await c.call('PATCH', '/api/me/profile', { name: 'Ana' })
  const make = async (b: object) => (await c.call('POST', '/api/profiles', b)).json.id as number,
    luis = await make({ name: 'Luis', role: 'member', password: 'otra-clave-larga', username: 'luis' }),
    mia = await make({ name: 'Mía', role: 'child' }),
    asLuis = device(c)
  assert.equal((await asLuis('POST', '/api/login', { username: 'luis', password: 'otra-clave-larga' })).status, 200)
  const work = async (who: typeof c.call, b: object, status = 'planned') =>
    (await who('POST', '/api/works', { status, manual: b })).json.id as number
  return { c, ana: c.call, asLuis: asLuis as unknown as typeof c.call, luis, mia, work, device: () => device(c) }
}

test('permisos: administrar es de quien administra, y un perfil infantil no abre puertas', async () => {
  const { c, asLuis, mia, luis, device } = await family()
  for (const [m, p, b] of [
    ['POST', '/api/profiles', { name: 'X', role: 'member' }],
    ['PATCH', `/api/profiles/${mia}`, { name: 'X' }],
    ['DELETE', `/api/profiles/${mia}`, undefined],
    ['PATCH', '/api/server', { contact: 'x' }],
    ['POST', '/api/home-device', { on: true }],
  ] as const)
    assert.equal((await asLuis(m, p, b)).status, 403, p)
  assert.equal((await asLuis('GET', '/api/me')).json.private.server, null)
  assert.equal((await asLuis('GET', '/api/profiles')).json[0].username, undefined)
  // Un infantil solo entra desde un equipo de la casa.
  const kid = device()
  assert.equal((await kid('POST', '/api/login', { username: 'mia', password: '' })).status, 401)
  await kid('POST', '/api/login', { username: 'ana', password: 'una-clave-larga' })
  await kid('POST', '/api/home-device', { on: true })
  assert.equal((await kid('POST', `/api/profiles/${mia}/enter`, {})).status, 200)
  assert.equal((await kid('GET', '/api/me')).json.name, 'Mía')
  for (const [m, p, b] of [
    ['POST', '/api/tokens', { name: 'x' }],
    ['GET', '/api/export.json', undefined],
    ['POST', '/api/restore', {}],
    ['POST', '/api/shares', { kind: 'year', ref: 2026 }],
    ['POST', '/api/me/password', { current: '', next: 'una-clave-larga-9' }],
    ['PATCH', '/api/me/settings', { notifyUrl: 'https://example.com' }],
    ['POST', '/api/profiles', { name: 'X', role: 'admin', password: 'una-clave-larga' }],
  ] as const)
    assert.equal((await kid(m, p, b)).status, 403, p)
  assert.equal((await kid('PATCH', '/api/me/settings', { theme: 'dark' })).status, 200)
  assert.equal((await c.call('POST', '/api/profiles', { name: 'Y', role: 'admin' })).status, 422)
  assert.equal((await c.call('PATCH', `/api/profiles/${1}`, { role: 'member' })).status, 409)
  assert.equal((await c.call('DELETE', '/api/profiles/1')).status, 409)
  // Volver infantil a alguien cierra sus accesos.
  const { token } = (await asLuis('POST', '/api/tokens', { name: 'x' })).json
  await c.call('PATCH', `/api/profiles/${luis}`, { role: 'child' })
  assert.equal((await asLuis('GET', '/api/me')).status, 401)
  assert.equal((await c.call('GET', '/api/home', undefined, { authorization: `Bearer ${token}` })).status, 401)
})
test('equipo de la casa: elegir, PIN con límite, salir y no subir de permisos', async () => {
  const { c, luis, mia, device } = await family(),
    tv = device()
  assert.equal((await tv('GET', '/api/profiles/pick')).status, 401, 'un desconocido no ve quién vive aquí')
  assert.equal((await tv('POST', `/api/profiles/${mia}/enter`, {})).status, 403)
  await c.call('PATCH', `/api/profiles/${luis}`, { pin: '4321' })
  await tv('POST', '/api/login', { username: 'ana', password: 'una-clave-larga' })
  assert.equal(
    (await tv('POST', `/api/profiles/${luis}/enter`, { secret: '4321' })).status,
    403,
    'aún no es de la casa',
  )
  await tv('POST', '/api/home-device', { on: true })
  await tv('POST', '/api/profiles/leave')
  const st = (await tv('GET', '/api/state')).json
  assert.deepEqual([st.signedIn, st.home], [false, true])
  assert.equal((await tv('GET', '/api/home')).status, 401)
  assert.deepEqual(
    (await tv('GET', '/api/profiles/pick')).json.map((p: any) => p.lock),
    ['password', 'pin', null],
  )
  assert.equal((await tv('POST', `/api/profiles/${mia}/enter`, {})).status, 200)
  // Desde un perfil sin clave no se puede saltar al de quien administra.
  assert.equal((await tv('POST', '/api/profiles/1/enter', {})).status, 403)
  assert.equal((await tv('GET', '/api/me')).json.name, 'Mía', 'fallar no saca del perfil actual')
  for (let i = 0; i < 5; i++) await tv('POST', `/api/profiles/${luis}/enter`, { secret: '0000' })
  assert.equal((await tv('POST', `/api/profiles/${luis}/enter`, { secret: '4321' })).status, 429)
  assert.equal((await tv('POST', '/api/profiles/1/enter', { secret: 'una-clave-larga' })).status, 200)
  await tv('POST', '/api/profiles/sign-out')
  assert.equal((await tv('GET', '/api/profiles/pick')).status, 401)
})
test('una pestaña con el perfil anterior no anota en el de otra persona', async () => {
  const { ana } = await family()
  assert.equal((await ana('GET', '/api/home', undefined, { 'x-voyen-profile': '1' })).status, 200)
  assert.equal((await ana('POST', '/api/lists', { name: 'x' }, { 'x-voyen-profile': '2' })).status, 409)
})
test('borrar un perfil se lleva solo lo suyo y deja copia', async () => {
  const { c, ana, asLuis, luis, work } = await family(),
    { readdirSync } = await import('node:fs')
  const mine = await work(ana, { kind: 'movie', title: 'Coco' })
  await work(asLuis, { kind: 'movie', title: 'Coco' })
  assert.equal((await ana('DELETE', `/api/profiles/${luis}`)).status, 200)
  assert.equal((await asLuis('GET', '/api/home')).status, 401)
  assert.equal((await ana('GET', `/api/works/${mine}`)).status, 200)
  assert.equal(c.db.get('select count(*) n from works')!.n, 1)
  assert.equal(readdirSync(`${c.dataDir}/backups/antes-de-borrar-perfil`).length, 1)
})
test('qué vemos hoy: solo cruza lo que cada quien comparte', async () => {
  const { ana, asLuis, luis, mia, work } = await family()
  await work(ana, { kind: 'movie', title: 'Coco', year: 2017, runtime: 105 })
  await work(ana, { kind: 'movie', title: 'Roma', year: 2018, runtime: 135 })
  await work(asLuis, { kind: 'movie', title: 'coco', year: 2017 })
  await work(asLuis, { kind: 'movie', title: 'Secreta' })
  const ask = async (q = '') => (await ana('GET', `/api/tonight?with=${luis},${mia}${q}`)).json
  let r = await ask()
  assert.deepEqual(r.closed, ['Luis', 'Mía'])
  assert.ok(!JSON.stringify(r).includes('Secreta'))
  await asLuis('PATCH', '/api/me/settings', { shareHome: 'planned' })
  r = await ask()
  assert.deepEqual([r.items[0].title, r.items[0].who], ['Coco', ['Ana', 'Luis']])
  assert.equal(r.items.length, 3)
  assert.deepEqual(
    (await ask('&minutes=110')).items.map((i: any) => i.title),
    ['Coco'],
  )
  assert.equal((await ana('GET', '/api/tonight?with=99')).status, 404)
})
test('lo vimos juntos: cada diario con lo suyo, se deshace de una vez y se puede negar', async () => {
  const { ana, asLuis, luis, work, c } = await family(),
    id = await work(ana, { kind: 'tv', title: 'Dark', total: 10 }, 'active')
  const log = () =>
    ana('POST', `/api/works/${id}/together`, {
      with: [luis],
      season: 1,
      number: 2,
      note: 'Privada',
      rating: 5,
      companions: 'Eva',
      at: new Date().toISOString(),
    })
  const e = (await log()).json
  const his = (await asLuis('GET', '/api/history')).json.items
  assert.deepEqual(
    [his.length, his[0].title, his[0].number, his[0].companions, his[0].note, his[0].rating],
    [1, 'Dark', 2, 'Ana, Eva', null, null],
  )
  assert.equal((await ana('GET', '/api/history')).json.items[0].companions, 'Luis, Eva')
  await ana('DELETE', `/api/events/${e.id}?together=1`)
  assert.equal((await asLuis('GET', '/api/history')).json.items.length, 0)
  await asLuis('PATCH', '/api/me/settings', { togetherLog: false })
  assert.equal((await log()).status, 403)
  assert.equal(c.db.get('select count(*) n from events')!.n, 0, 'si uno no permite, no queda a medias')
})
test('recomendar: llega, se responde y se recuerda quién fue', async () => {
  const { ana, asLuis, luis, work } = await family(),
    id = await work(ana, { kind: 'movie', title: 'Ran', year: 1985 })
  const send = () => ana('POST', `/api/works/${id}/suggest`, { to: [luis], note: 'Te va a gustar' })
  assert.equal((await send()).json.sent, 1)
  assert.equal((await send()).json.sent, 0, 'no se repite')
  const [s] = (await asLuis('GET', '/api/suggestions')).json
  assert.deepEqual([s.from, s.title, s.note, s.workId], ['Ana', 'Ran', 'Te va a gustar', null])
  assert.equal((await ana('POST', `/api/suggestions/${s.id}`, { action: 'planned' })).status, 404)
  const { workId } = (await asLuis('POST', `/api/suggestions/${s.id}`, { action: 'done' })).json,
    w = (await asLuis('GET', `/api/works/${workId}`)).json
  assert.deepEqual([w.status, w.recommendedBy, w.eventCount], ['done', 'Ana', 1])
  await asLuis('PATCH', `/api/works/${workId}`, { rating: 5 })
  assert.deepEqual((await asLuis('GET', '/api/stats')).json.recommended, [{ name: 'Ana', n: 1, rating: 5 }])
  assert.equal((await asLuis('GET', '/api/suggestions')).json.length, 0)
})
test('Plex y Jellyfin reparten según quién vio', async () => {
  const { c, ana, asLuis, luis } = await family(),
    { token } = (await ana('POST', '/api/tokens', { name: 'Jellyfin' })).json,
    his = (await asLuis('POST', '/api/tokens', { name: 'Suyo' })).json.token
  const play = async (name: string, key = token) =>
    (
      await ana('POST', `/api/hooks/jellyfin?token=${key}`, {
        NotificationType: 'PlaybackStop',
        PlayedToCompletion: true,
        ItemType: 'Movie',
        Name: `Peli de ${name} ${Math.random()}`,
        NotificationUsername: name,
      })
    ).json
  const n = (u: number) => c.db.get('select count(*) n from captures where user_id=?', u)!.n
  await play('luis-tv')
  assert.deepEqual([n(1), n(luis)], [1, 0], 'sin asignar va a quien puso la conexión')
  assert.deepEqual((await ana('GET', '/api/media-users')).json, [
    { source: 'jellyfin', name: 'luis-tv', profile: null },
  ])
  await ana('PUT', '/api/media-users', { source: 'jellyfin', name: 'luis-tv', profile: luis })
  await play('luis-tv')
  assert.deepEqual([n(1), n(luis)], [1, 1])
  await ana('PUT', '/api/media-users', { source: 'jellyfin', name: 'visita', profile: 0 })
  assert.equal((await play('visita')).status, 'ignored')
  await play('ana', his)
  assert.deepEqual([n(1), n(luis)], [1, 2], 'la conexión de Luis nunca escribe en otro perfil')
  assert.equal((await asLuis('GET', '/api/media-users')).status, 403)
})
test('metas del año y tiempo que falta', async () => {
  const { ana, work } = await family(),
    day = new Date().toISOString(),
    id = await work(ana, { kind: 'movie', title: 'Coco', runtime: 105 })
  assert.equal((await ana('GET', `/api/works/${id}`)).json.left, 105)
  await ana('PATCH', '/api/me/settings', { goals: { movie: 12 } })
  await ana('POST', `/api/works/${id}/events`, { at: day })
  const [g] = (await ana('GET', '/api/stats')).json.goals
  assert.deepEqual([g.kind, g.target, g.done], ['movie', 12, 1])
  assert.equal((await ana('GET', `/api/works/${id}`)).json.left, null)
  const m = await work(ana, { kind: 'manga', title: 'Pluto', total: 65, runtime: 10 })
  await ana('POST', `/api/works/${m}/events`, { number: 60, at: day })
  assert.equal((await ana('GET', `/api/works/${m}`)).json.left, 50)
})
