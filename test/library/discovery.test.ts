import { test } from 'node:test'
import assert from 'node:assert/strict'
import { client, eps, setup } from '../helpers.ts'
import * as L from '../../server/library/index.ts'
import { groups } from '../../server/library/groups.ts'
import { bestOpen, openIn, placeOf, places, placesFromClaims } from '../../server/sources/places.ts'
import { dailyNotices, noticeBody } from '../../server/library/notices.ts'

const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)

test('lugares: un renglón por servicio, gana el enlace y se descarta lo peligroso o cerrado', () => {
  assert.deepEqual(
    places(
      [{ name: 'Amazon Prime Video' }, { name: 'Funimation', url: 'https://funimation.com/x' }],
      [{ name: 'Prime Video', url: 'https://www.primevideo.com/detail/A' }],
      [{ name: 'Raro', url: 'javascript:alert(1)' }, null],
    ),
    [{ name: 'Prime Video', url: 'https://www.primevideo.com/detail/A' }, { name: 'Raro' }],
  )
  assert.equal(placeOf('https://www.netflix.com/title/1')?.name, 'Netflix')
  assert.equal(placeOf('https://netflix.com.malo.test/title/1'), null)
  const claim = (value: string, rank = 'normal') => ({ rank, mainsnak: { datavalue: { value } } })
  assert.deepEqual(placesFromClaims({ P1874: [claim('1', 'deprecated'), claim('2')], P1733: [claim('9')] }, 'movie'), [
    { name: 'Netflix', url: 'https://www.netflix.com/title/2' },
  ])
})
test('abrir: donde te quedaste, luego donde la ves, luego lo directo', () => {
  const l = [
    { name: 'Apple TV', url: 'https://tv.apple.com/show/1' },
    { name: 'Netflix', url: 'https://www.netflix.com/title/1' },
  ]
  assert.equal(bestOpen(l, { resume: 'https://x.test/5', last: 'netflix', title: 'A' })?.url, 'https://x.test/5')
  assert.equal(bestOpen(l, { last: 'netflix', title: 'A' })?.name, 'Netflix')
  assert.equal(bestOpen([], { last: 'Netflix', title: 'A & B' })?.url, 'https://www.netflix.com/search?q=A%20%26%20B')
  assert.equal(bestOpen(l, { last: 'Cine', title: 'A' })?.name, 'Apple TV')
  assert.equal(bestOpen([{ name: 'HBO Max' }], { last: 'Cine', title: 'A' }), null)
})
test('episodios: abre donde la ves, y el enlace exacto solo si ese episodio ya se abrió ahí', () => {
  const list = [{ name: 'Netflix', url: 'https://www.netflix.com/title/1' }, { name: 'Prime Video' }, { name: 'Cable' }]
  assert.deepEqual(
    openIn(list, { last: 'prime video', title: 'Los Faros' }).map(p => [p.name, p.search]),
    [
      ['Prime Video', true],
      ['Netflix', false],
    ],
  )
  // La fuente no dice Crunchyroll, pero ahí la vienes viendo.
  assert.equal(openIn(list, { last: 'Crunchyroll', title: 'Los Faros' })[0].name, 'Crunchyroll')
  const { db, add } = setup(),
    id = add({ kind: 'tv', title: 'Los Faros', units: eps(1, 3), watch: list })
  L.logEvent(db, 1, id, { number: 1, platform: 'Netflix', url: 'https://www.netflix.com/watch/11' })
  L.logEvent(db, 1, id, { number: 2, platform: 'Netflix' })
  const w = L.workDetail(db, 1, id)
  assert.equal(w.openIn[0].name, 'Netflix')
  assert.deepEqual(
    w.units.map(u => u.pages),
    [[{ name: 'Netflix', url: 'https://www.netflix.com/watch/11' }], [], []],
  )
})

test('misma historia: temporadas aparte, manga y saga propia, en ambos sentidos', () => {
  const { db, add } = setup()
  const s1 = add({
      kind: 'anime',
      title: 'Frieren',
      year: 2023,
      provider: 'kitsu',
      externalId: '1',
      relations: [
        { provider: 'kitsu', externalId: '2', kind: 'anime', title: 'Frieren 2', year: 2026, role: 'after' },
        { provider: 'kitsu-manga', externalId: '7', kind: 'manga', title: 'Frieren', year: 2020, role: 'adaptation' },
        { provider: 'kitsu', externalId: '3', kind: 'anime', title: 'Mini', role: 'related' },
      ],
    }),
    s2 = add({ kind: 'anime', title: 'Frieren 2', year: 2026, provider: 'kitsu', externalId: '2' }),
    manga = add({
      kind: 'manga',
      title: 'Frieren',
      year: 2020,
      provider: 'mangabaka',
      externalId: '9',
      also: [{ provider: 'kitsu-manga', externalId: '7' }],
    }),
    film = add({ kind: 'movie', title: 'Otra' })
  const rel = (id: number) => L.workDetail(db, 1, id).related
  assert.deepEqual(
    rel(s1).owned.map(x => [x.id, x.role]),
    [
      [s2, 'after'],
      [manga, 'adaptation'],
    ],
  )
  assert.deepEqual(
    rel(s1).missing.map(x => x.title),
    ['Mini'],
  )
  assert.deepEqual(
    rel(s2).owned.map(x => [x.id, x.role]),
    [[s1, 'before']],
  )
  for (const id of [manga, film]) db.run("update entries set saga='Frieren' where work_id=?", id)
  assert.deepEqual(
    rel(film).owned.map(x => x.id),
    [manga],
  )
  const g = groups(db, 1, 'saga')
  assert.deepEqual([g.length, g[0].name, g[0].count], [1, 'Frieren', 4])
})
test('grupos por plataforma: sin distinguir mayúsculas y con la obra en cada una', () => {
  const { db, add } = setup()
  const a = add({ kind: 'tv', title: 'A', units: eps(1, 3) }),
    b = add({ kind: 'movie', title: 'B' })
  L.logEvent(db, 1, a, { season: 1, number: 1, platform: 'Netflix' })
  L.logEvent(db, 1, a, { season: 1, number: 2, platform: 'Disney+' })
  L.logEvent(db, 1, b, { platform: 'netflix' })
  assert.deepEqual(
    groups(db, 1, 'platform').map(g => [g.name.toLowerCase(), g.count]),
    [
      ['netflix', 2],
      ['disney+', 1],
    ],
  )
})
test('portada: cada razón una vez y sin repetir obra', () => {
  const { db, add } = setup()
  const olds = (n: number) => eps(1, n, '2020-01-01')
  const late = add({ kind: 'tv', title: 'Por terminar', units: olds(10), ended: true }),
    idle = add({ kind: 'tv', title: 'Olvidada', units: olds(10), ended: true }),
    fresh = add({
      kind: 'tv',
      title: 'Nueva',
      ended: false,
      units: [...olds(3), { season: 1, number: 4, airDate: day(-2) }],
    }),
    last = add({ kind: 'manga', title: 'Última', total: 50 }),
    plan = add({ kind: 'movie', title: 'Pendiente' })
  L.logEvent(db, 1, late, { season: 1, numberFrom: 1, number: 9 })
  L.logEvent(db, 1, idle, { season: 1, number: 2 })
  L.logEvent(db, 1, fresh, { season: 1, numberFrom: 1, number: 3 })
  L.logEvent(db, 1, last, { number: 5 })
  db.run('update entries set updated_at=? where work_id=?', `${day(-60)}T00:00:00Z`, idle)
  db.run('update entries set updated_at=? where work_id=?', `${day(1)}T00:00:00Z`, last)
  assert.deepEqual(
    L.home(db, 1).featured.map(f => [f.reason, f.id]),
    [
      ['last', last],
      ['new', fresh],
      ['ending', late],
      ['idle', idle],
      ['planned', plan],
    ],
  )
  db.run("update works set cover_url='https://x.test/a.jpg' where id=?", late)
  assert.deepEqual(
    L.home(db, 1)
      .featured.map(f => f.id)
      .slice(0, 2),
    [late, plan],
    'sin imagen no entra',
  )
})
test('historial largo: por página, sin perder lo que no tiene fecha, y el avance no se corta', () => {
  const { db, add } = setup()
  const id = add({ kind: 'anime', title: 'Larga', total: 900, units: eps(1, 700) })
  for (let n = 1; n <= 620; n++)
    L.logEvent(db, 1, id, { number: n, at: n <= 30 ? null : new Date(Date.UTC(2024, 0, n)).toISOString() })
  const seen = new Set<number>()
  for (let before: string | undefined, i = 0; i < 20; i++) {
    const p = L.history(db, 1, { workId: id, limit: 100, before })
    p.items.forEach(e => seen.add(e.id))
    if (!p.next) break
    before = p.next
  }
  const w = L.workDetail(db, 1, id)
  assert.deepEqual([seen.size, w.eventCount, w.units.filter(u => u.seen).length], [620, 620, 620])
  assert.ok(w.units[0].eventId)
})
test('calendario: llave propia, revocable, y líneas válidas', async () => {
  const c = await client()
  await c.setup()
  const id = L.saveWork(c.db, 1, {
    kind: 'tv',
    title: 'Ñandú; el regreso, con un título larguísimo que obliga a partir la línea en dos o más',
    units: [{ season: 2, number: 3, title: 'Uno', airDate: day(4) }],
  })
  L.ensureEntry(c.db, 1, id, 'active')
  const get = async () => (await c.call('GET', '/api/me')).json.private.calendarKey
  assert.equal(await get(), null)
  await c.call('POST', '/api/me/calendar', {})
  const k = await get(),
    r = await c.app.request(`/api/calendar/${k}.ics`),
    body = await r.text()
  assert.match(r.headers.get('content-type')!, /text\/calendar/)
  assert.ok(body.split('\r\n').every(l => Buffer.byteLength(l) <= 75))
  assert.match(body.replace(/\r\n /g, ''), /SUMMARY:Ñandú\\; el regreso\\,.* T2 E3: Uno\r\n/)
  const tok = (await c.call('POST', '/api/tokens', { name: 'x' })).json.token
  assert.equal((await c.call('GET', '/api/me', undefined, { authorization: `Bearer ${tok}` })).json.private, null)
  await c.call('DELETE', '/api/me/calendar')
  assert.equal((await c.app.request(`/api/calendar/${k}.ics`)).status, 404)
  assert.equal((await c.app.request('/api/calendar/null.ics')).status, 404)
})
test('avisos: una vez al día, desde las 9, y se reintenta si falla', async () => {
  const { db, add } = setup('UTC')
  add({ kind: 'tv', title: 'Hoy', units: [{ season: 1, number: 1, airDate: '2030-05-05' }] })
  db.run("update users set settings=json_set(settings,'$.notifyUrl','https://ntfy.sh/x')")
  const got: string[] = [],
    ok = async (_: string, m: string) => void got.push(m)
  assert.equal(await dailyNotices(db, new Date('2030-05-05T08:00:00Z'), ok), 0)
  const err = console.error
  console.error = () => {}
  await dailyNotices(db, new Date('2030-05-05T09:05:00Z'), async () => {
    throw new Error('caído')
  })
  console.error = err
  assert.equal(await dailyNotices(db, new Date('2030-05-05T09:20:00Z'), ok), 1)
  assert.equal(await dailyNotices(db, new Date('2030-05-05T12:00:00Z'), ok), 0)
  assert.deepEqual(got, ['Sale hoy\nHoy T1 E1'])
  assert.match(noticeBody('https://discord.com/api/webhooks/1/a', 'x').body, /"content":"x"/)
})
test('aviso a una dirección privada se rechaza', async () => {
  const c = await client()
  await c.setup()
  await c.call('PATCH', '/api/me/settings', { notifyUrl: 'http://127.0.0.1:9/x' })
  assert.equal((await c.call('POST', '/api/me/notify-test', {})).status, 422)
})
test('calificar un episodio y nombrar la saga', async () => {
  const c = await client()
  await c.setup()
  const id = (await c.call('POST', '/api/works', { manual: { kind: 'tv', title: 'X' } })).json.id
  const e = (await c.call('POST', `/api/works/${id}/events`, { season: 1, number: 1, rating: 4.5 })).json.id
  assert.equal((await c.call('GET', `/api/history?work=${id}`)).json.items[0].rating, 4.5)
  await c.call('PATCH', `/api/events/${e}`, { note: 'n' })
  assert.equal((await c.call('GET', `/api/history?work=${id}`)).json.items[0].rating, 4.5)
  assert.equal((await c.call('PATCH', `/api/events/${e}`, { rating: 7 })).status, 422)
  await c.call('PATCH', `/api/works/${id}`, { saga: ' Mundo X ' })
  assert.deepEqual((await c.call('GET', '/api/facets')).json.sagas, ['Mundo X'])
  await c.call('PATCH', `/api/works/${id}`, { saga: '' })
  assert.deepEqual((await c.call('GET', '/api/facets')).json.sagas, [])
})
test('servidor: se configura en la interfaz, el entorno manda y un acceso externo no puede', async () => {
  const c = await client()
  await c.setup()
  const server = async () => (await c.call('GET', '/api/me')).json.private.server
  await c.call('PATCH', '/api/server', { contact: 'yo.test', sourceUrl: 'https://git.test/v', trustProxy: true })
  assert.deepEqual(await server(), {
    contact: 'yo.test',
    sourceUrl: 'https://git.test/v',
    publicUrl: '',
    trustProxy: true,
    locked: [],
  })
  assert.equal((await c.call('GET', '/api/state')).json.source, 'https://git.test/v')
  assert.equal((await c.call('PATCH', '/api/server', { sourceUrl: 'javascript:1' })).status, 422)
  process.env.TRUST_PROXY = '0'
  await c.call('PATCH', '/api/server', { trustProxy: true, contact: '' })
  assert.deepEqual(
    [(await server()).trustProxy, (await server()).locked, (await server()).contact],
    [false, ['trustProxy'], ''],
  )
  delete process.env.TRUST_PROXY
  const tok = (await c.call('POST', '/api/tokens', { name: 'x' })).json.token
  assert.equal((await c.call('PATCH', '/api/server', { contact: 'z' }, { authorization: `Bearer ${tok}` })).status, 403)
})
