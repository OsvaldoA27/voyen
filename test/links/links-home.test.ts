// Kodi y GPodder con respuestas como las de un servidor real (Kodi 18 y oPodSync).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { eps, setup } from '../helpers.ts'
import { jellyfin } from '../../server/links/jellyfin.ts'
import { kodi } from '../../server/links/kodi.ts'
import { finished, gpodder, mediaKey, record } from '../../server/links/gpodder.ts'
import { logEvent } from '../../server/library/events.ts'
import { parseFeed } from '../../server/sources/providers/podcast.ts'
import { zoned } from '../../server/core/text.ts'

test('hora local de una zona, también en el cambio de horario', () => {
  assert.equal(zoned('2026-12-01 21:30:00', 'America/Mexico_City'), '2026-12-02T03:30:00.000Z')
  assert.equal(zoned('2026-07-01 00:30:00', 'Europe/Madrid'), '2026-06-30T22:30:00.000Z')
  assert.equal(zoned('2026-03-29 03:30:00', 'Europe/Madrid'), '2026-03-29T01:30:00.000Z')
  assert.equal(zoned('', 'Europe/Madrid'), null)
})
test('kodi: anota lo visto en orden, y volver a abrirlo no cuenta como otra vez', async () => {
  const ep = (n: number, lastplayed: string, playcount = 1) => ({
    episodeid: n,
    tvshowid: 7,
    showtitle: 'Los Faros',
    title: `Noche ${n}`,
    season: 1,
    episode: n,
    runtime: 2520,
    playcount,
    lastplayed,
  })
  let episodes = [ep(2, '2026-12-02 20:00:00'), ep(1, '2026-12-02 20:00:00'), ep(3, '2026-12-03 09:00:00', 0)]
  const movies = [
    {
      movieid: 1,
      title: 'Nosferatu',
      year: 1922,
      runtime: 5640,
      playcount: 1,
      lastplayed: '2026-12-01 23:30:00',
      uniqueid: { imdb: 'tt0013442' },
    },
  ]
  const auth = `Basic ${Buffer.from('kodi:secreta').toString('base64')}`
  const http = createServer((q, r) => {
    let s = ''
    q.on('data', d => (s += d)).on('end', () => {
      if (q.headers.authorization !== auth) return void r.writeHead(401).end()
      const { method, params } = JSON.parse(s),
        cut = (l: any[]) =>
          l.toSorted((a, b) => b.lastplayed.localeCompare(a.lastplayed)).slice(params.limits.start, params.limits.end)
      const answer = () => {
        switch (method) {
          case 'JSONRPC.Version':
            return { version: { major: 13 } }
          case 'VideoLibrary.GetEpisodes':
            return { episodes: cut(episodes) }
          case 'VideoLibrary.GetMovies':
            return { movies: cut(movies) }
          case 'VideoLibrary.GetTVShows':
            return { tvshows: [{ tvshowid: 7, uniqueid: { tmdb: '99' } }] }
        }
      }
      const result = answer()
      if (!result) return void r.writeHead(404).end()
      r.end(JSON.stringify({ jsonrpc: '2.0', id: 1, result }))
    })
  })
  await new Promise<void>(ok => http.listen(0, '127.0.0.1', ok))
  try {
    const { db } = setup(),
      config = { url: `http://127.0.0.1:${(http.address() as AddressInfo).port}`, user: 'kodi', key: 'secreta' }
    assert.match(await kodi.check(config), /^127/)
    await assert.rejects(kodi.check({ ...config, key: 'mala' }), /no aceptó la clave/)
    let cursor = ''
    const sync = () => kodi.sync({ db, user: 1, config, cursor, save: c => (cursor = c) })
    const list = () =>
      db.all('select w.title t,v.number n,v.at,v.minutes m from events v join works w on w.id=v.work_id order by v.id')
    await sync()
    assert.deepEqual(
      list().map(e => [e.t, e.n, e.at, e.m]),
      [
        ['Nosferatu', null, '2026-12-02T05:30:00.000Z', 94],
        ['Los Faros', 1, '2026-12-03T02:00:00.000Z', 42],
        ['Los Faros', 2, '2026-12-03T02:00:00.000Z', 42],
      ],
    )
    assert.ok(db.get("select 1 from external_ids where provider='tmdb' and external_id='tv/99'"))
    // Abre otra vez el 1 sin terminarlo, y termina el 3.
    episodes = [ep(1, '2026-12-05 20:00:00'), ep(2, '2026-12-02 20:00:00'), ep(3, '2026-12-06 20:00:00')]
    await sync()
    assert.deepEqual(
      list()
        .slice(3)
        .map(e => e.n),
      [3],
    )
    // Otra app marca una vista de días atrás.
    episodes.push({ ...ep(4, '2026-12-01 20:00:00') })
    await sync()
    await sync()
    assert.deepEqual(
      list()
        .slice(4)
        .map(e => e.n),
      [4],
    )
  } finally {
    http.close()
  }
})
test('gpodder: solo cuenta lo terminado, con la hora en UTC', () => {
  const play = {
    podcast: 'https://p.test/rss',
    episode: 'https://cdn.test/a.mp3',
    action: 'play',
    timestamp: '2026-12-01T09:00:00',
  }
  const got = finished([
    { ...play, position: 100, total: 3000 },
    { ...play, position: 2990, total: 3000, device: 'telefono' },
    { ...play, action: 'download' },
  ])
  assert.deepEqual(
    got.map(p => [p.at, p.minutes, p.device]),
    [['2026-12-01T09:00:00.000Z', 50, 'telefono']],
  )
})
test('gpodder: el nombre del episodio sale del RSS aunque cambien los parámetros', () => {
  const f = parseFeed(`<rss><channel><title>Radio</title><item><title><![CDATA[Uno & dos]]></title>
    <enclosure url="http://cdn.test/a.mp3?id=1&amp;b=2" type="audio/mpeg"/></item></channel></rss>`)
  assert.equal(f.media[mediaKey('https://cdn.test/a.mp3?otro=9')], 'Uno & dos')
})
test('gpodder: anota por programa sin duplicar, y si el RSS falla lo intenta después', async () => {
  const { db } = setup(),
    action = { action: 'play', position: 60, total: 60, timestamp: new Date().toISOString().slice(0, 19) },
    asked: string[] = [],
    http = createServer((q, r) => {
      asked.push(q.url!)
      r.end(
        JSON.stringify({
          timestamp: 500,
          // Una dirección de la red local nunca se abre: sirve de RSS que falla.
          actions: [{ ...action, podcast: 'http://127.0.0.1:9/rss', episode: 'https://cdn.test/a.mp3' }],
        }),
      )
    })
  await new Promise<void>(ok => http.listen(0, '127.0.0.1', ok))
  try {
    const config = { url: `http://127.0.0.1:${(http.address() as AddressInfo).port}`, user: 'ana', key: 'x' }
    let cursor = ''
    await gpodder.sync({ db, user: 1, config, cursor, save: c => (cursor = c) })
    const { since, left } = JSON.parse(cursor)
    assert.deepEqual([since, left.length, db.get('select count(*) n from events')!.n], [500, 1, 0])
    const feed = parseFeed(`<rss><channel><title>Radio</title><item><title>Uno</title>
      <enclosure url="https://cdn.test/a.mp3"/></item></channel></rss>`)
    record(db, 1, 'https://p.test/rss', feed, left)
    // La misma lectura otra vez: ya se conoce, así que no se acumula. Se piden 14 días hacia atrás.
    cursor = JSON.stringify({ ...JSON.parse(cursor), since: 2_000_000, left: [] })
    await gpodder.sync({ db, user: 1, config, cursor, save: c => (cursor = c) })
    assert.deepEqual([JSON.parse(cursor).left, asked.at(-1)], [[], '/api/2/episodes/ana.json?since=790400'])
    record(db, 1, 'https://p.test/rss', feed, left)
    assert.deepEqual(
      db.all('select w.title t,v.label l from events v join works w on w.id=v.work_id').map(e => [e.t, e.l]),
      [['Radio', 'Uno']],
    )
  } finally {
    http.close()
  }
})
test('jellyfin: marca lo visto, respeta lo desmarcado allá y ante la duda no toca nada', async () => {
  const played = new Map<string, string | null>(),
    movies = [
      { Id: 'm1', Name: 'Nosferatu', ProductionYear: 1922, ProviderIds: { Imdb: 'tt0013442' } },
      { Id: 'm2', Name: 'Metropolis', ProductionYear: 1927 },
      { Id: 'm3', Name: 'Solaris' },
    ],
    chapters = [1, 2, 3].map(n => ({ Id: `e${n}`, ParentIndexNumber: 1, IndexNumber: n }))
  const http = createServer((q, r) => {
    const u = new URL(q.url!, 'http://x'),
      id = /PlayedItems\/(\w+)/.exec(u.pathname)?.[1],
      type = u.searchParams.get('IncludeItemTypes'),
      left = (l: { Id: string }[]) => l.filter(x => !played.has(x.Id))
    if (id) played.set(id, u.searchParams.get('datePlayed'))
    const Items =
      type === 'Movie' ? left(movies) : type === 'Series' ? [{ Id: 's', Name: 'Los Faros' }] : left(chapters)
    r.end(JSON.stringify(id ? {} : u.pathname === '/Users' ? [{ Id: 'u', Name: 'Ana' }] : { Items }))
  })
  await new Promise<void>(ok => http.listen(0, '127.0.0.1', ok))
  try {
    const { db, add } = setup(),
      config = { url: `http://127.0.0.1:${(http.address() as AddressInfo).port}`, user: 'ana', key: 'x'.repeat(32) }
    let cursor = ''
    const sync = () => jellyfin.sync({ db, user: 1, config, cursor, save: c => (cursor = c) })
    const film = add({ kind: 'movie', title: 'El vampiro', also: [{ provider: 'imdb', externalId: 'tt0013442' }] }),
      show = add({ kind: 'tv', title: 'Los Faros', units: eps(1, 3) })
    logEvent(db, 1, film, { at: '2026-12-20T03:00:00Z' })
    logEvent(db, 1, show, { season: 1, numberFrom: 1, number: 2 })
    // Otro año, y dos con el mismo nombre.
    for (const [title, year] of [
      ['Metropolis', 2001],
      ['Solaris', 1972],
      ['Solaris', 2002],
    ] as const)
      logEvent(db, 1, add({ kind: 'movie', title, year }), {})
    await sync()
    assert.deepEqual([...played.keys()].sort(), ['e1', 'e2', 'm1'])
    assert.equal(played.get('m1'), '2026-12-20T03:00:00.000Z')
    played.delete('e2')
    logEvent(db, 1, show, { season: 1, number: 3 })
    await sync()
    assert.deepEqual([...played.keys()].sort(), ['e1', 'e3', 'm1'])
  } finally {
    http.close()
  }
})
