import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { capture } from '../../server/library/capture.ts'
import { jellyfinHistory } from '../../server/links/media.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setup } from '../helpers.ts'
import { noonOf } from '../../server/core/text.ts'
import { readTitle as netflixTitle } from '../../server/transfer/series.ts'
import { parseCsv } from '../../server/transfer/formats/common.ts'
import { parseImport, previewImport, runImport } from '../../server/transfer/importers.ts'
import { library } from '../../server/library/browse.ts'

import { history } from '../../server/library/history.ts'
import { parseFeed } from '../../server/sources/providers/podcast.ts'
import { youtubeId } from '../../server/sources/providers/youtube.ts'
import { exportAll, exportCsv, restoreAll } from '../../server/transfer/portability.ts'

const twice = (s: ReturnType<typeof setup>, rows: any) => {
  const a = runImport(s.db, 1, rows),
    b = runImport(s.db, 1, rows)
  assert.equal(b.events, 0, 'importar dos veces no duplica')
  assert.equal(b.works, 0)
  return a
}

test('CSV con comillas, saltos y BOM', () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r\n"x, ""y""","l1\nl2"\r\n'), [{ a: 'x, "y"', b: 'l1\nl2' }])
  assert.throws(() => parseCsv('a,b\n"x'), /comillas/)
})
test('Netflix: títulos', () => {
  assert.deepEqual(netflixTitle('Dark: Season 1: Secrets'), {
    kind: 'tv',
    title: 'Dark',
    season: 1,
    number: null,
    label: 'Secrets',
  })
  assert.deepEqual(netflixTitle('La casa de papel: Parte 2: Episodio 3'), {
    kind: 'tv',
    title: 'La casa de papel',
    season: 2,
    number: 3,
    label: 'Episodio 3',
  })
  assert.equal(netflixTitle('Chernobyl: Limited Series: 1:23:45').label, '1:23:45')
  assert.equal(netflixTitle('Kill Bill: Volume 1').kind, 'movie')
  assert.equal(netflixTitle('Mission: Impossible').kind, 'movie')
})
test('Netflix: orden de fecha e idempotencia', () => {
  const s = setup(),
    csv = 'Title,Date\n"Dark: Season 1: Secrets","25/12/20"\n"Dark: Season 1: Lies","26/12/20"\n"Roma","01/02/21"\n'
  const p = parseImport('netflix', csv)
  assert.deepEqual([p.dateOrder, p.ambiguous, p.rows[2].day], ['dmy', false, '2021-02-01'])
  assert.equal(parseImport('netflix', 'Title,Date\nRoma,1/2/21\n').ambiguous, true)
  assert.equal(parseImport('netflix', 'Title,Date\nRoma,1/2/21\n', { dateOrder: 'mdy' }).rows[0].day, '2021-01-02')
  assert.deepEqual(twice(s, p.rows), { events: 3, duplicates: 0, works: 2, created: [1, 2] })
  assert.equal(previewImport(s.db, 1, p.rows).duplicates, 3)
  assert.equal(history(s.db, 1, {}).items[0].day, '2021-02-01')
})
test('YouTube Takeout: omite anuncios y borrados', () => {
  const v = (id: string, x = {}) => ({
    header: 'YouTube',
    title: 'Watched Hola',
    titleUrl: `https://www.youtube.com/watch\u003dv`.replace('=v', `?v=${id}`),
    subtitles: [{ name: 'Canal', url: 'https://www.youtube.com/channel/UC1' }],
    time: '2026-01-01T10:00:00Z',
    ...x,
  })
  const p = parseImport(
    'youtube',
    JSON.stringify([
      v('aaaaaaaaaaa'),
      v('bbbbbbbbbbb'),
      v('ccccccccccc', { details: [{ name: 'From Google Ads' }] }),
      { title: 'Watched a video that has been removed' },
    ]),
  )
  assert.deepEqual([p.rows.length, p.skipped, p.rows[0].label], [2, 2, 'Hola'])
  const s = setup()
  assert.equal(twice(s, p.rows).events, 2)
  assert.equal(library(s.db, 1, {}).total, 1)
  assert.throws(() => parseImport('youtube', '<html>'), /JSON/)
})
test('Letterboxd: diario y vistas sin fecha no se duplican', () => {
  const s = setup(),
    h = 'Date,Name,Year,Letterboxd URI'
  const watched = parseImport(
    'letterboxd',
    `${h}\n2024-01-01,Roma,2018,https://boxd.it/a\n2024-01-01,Heat,1995,https://boxd.it/b\n`,
  ).rows
  const diary = parseImport(
    'letterboxd',
    `${h},Rating,Rewatch,Tags,Watched Date\n2024-01-01,Roma,2018,https://boxd.it/x,4.5,,"cine, casa",2023-12-30\n`,
  ).rows
  twice(s, watched)
  twice(s, diary)
  runImport(s.db, 1, watched)
  const roma = library(s.db, 1, { q: 'roma' }).items[0]
  assert.deepEqual([roma.progress.views, roma.rating, roma.tags, roma.status], [1, 4.5, ['cine', 'casa'], 'done'])
})
test('Goodreads', () => {
  const s = setup(),
    csv =
      'Book Id,Title,Author,My Rating,Number of Pages,Original Publication Year,Date Read,Exclusive Shelf,My Review\n1,"Dune (Dune, #1)",Frank Herbert,5,604,1965,2025/03/04,read,Gran libro\n2,Ubik,PKD,0,200,1969,,to-read,\n'
  twice(s, parseImport('goodreads', csv).rows)
  const [d] = library(s.db, 1, { q: 'dune' }).items,
    [u] = library(s.db, 1, { q: 'ubik' }).items
  assert.deepEqual(
    [d.title, d.progress.percent, d.rating, d.status, u.status, u.rating],
    ['Dune', 100, 5, 'done', 'planned', null],
  )
})
test('MyAnimeList', () => {
  const s = setup(),
    x = (n: number) =>
      `<myanimelist><anime><series_animedb_id>1</series_animedb_id><series_title><![CDATA[Cowboy Bebop]]></series_title><series_episodes>26</series_episodes><my_watched_episodes>${n}</my_watched_episodes><my_finish_date>0000-00-00</my_finish_date><my_score>9</my_score><my_status>Watching</my_status></anime></myanimelist>`
  twice(s, parseImport('myanimelist', x(10)).rows)
  runImport(s.db, 1, parseImport('myanimelist', x(12)).rows)
  const [c] = library(s.db, 1, {}).items
  assert.deepEqual([c.progress.number, c.rating, c.status], [12, 4.5, 'active'])
})
test('archivo equivocado se rechaza con explicación', () => {
  for (const f of ['netflix', 'letterboxd', 'goodreads', 'myanimelist'] as const)
    assert.throws(() => parseImport(f, 'x,y\n1,2\n'))
})
test('mediodía local en zonas extremas', () => {
  for (const z of ['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'America/Mexico_City']) assert.ok(noonOf('2026-06-10', z))
})
test('respaldo completo: ida y vuelta, y rechazo sin daño', () => {
  const a = setup()
  runImport(a.db, 1, parseImport('netflix', 'Title,Date\n"Dark: Season 1: Secrets","25/12/20"\nRoma,26/12/20\n').rows)
  const dump = JSON.parse(JSON.stringify(exportAll(a.db, 1))),
    b = setup()
  b.add({ kind: 'movie', title: 'Previa' })
  assert.deepEqual(restoreAll(b.db, 1, dump), { works: 2, events: 2 })
  assert.deepEqual(
    library(b.db, 1, { sort: 'title' }).items.map(i => i.title),
    ['Dark', 'Roma'],
  )
  dump.events[0].work_id = 999
  assert.throws(() => restoreAll(b.db, 1, dump), /dañados/)
  assert.equal(library(b.db, 1, {}).total, 2)
  assert.throws(() => restoreAll(b.db, 1, {}), /respaldo/)
})
test('CSV exportado neutraliza fórmulas', () => {
  const s = setup()
  runImport(s.db, 1, [{ kind: 'movie', title: '=HYPERLINK("x")', event: true, source: 'netflix' }])
  assert.match(exportCsv(s.db, 1), /"'=HYPERLINK\(""x""\)"/)
})
test('RSS de podcast y enlaces de YouTube', () => {
  const f = parseFeed(
    '<rss><channel><title>P &amp; Q</title><itunes:image href="https://a/b.jpg"/><item><title><![CDATA[Dos]]></title><pubDate>Tue, 02 Jan 2024 00:00:00 GMT</pubDate><itunes:duration>01:30:00</itunes:duration></item><item><title>Uno</title><pubDate>Mon, 01 Jan 2024 00:00:00 GMT</pubDate><itunes:duration>600</itunes:duration></item></channel></rss>',
  )
  assert.deepEqual(
    [f.title, f.image, f.units.map(u => [u.number, u.title, u.runtime])],
    [
      'P & Q',
      'https://a/b.jpg',
      [
        [1, 'Uno', 10],
        [2, 'Dos', 90],
      ],
    ],
  )
  assert.throws(() => parseFeed('<html><title>x</title>'), /podcast/)
  assert.equal(youtubeId('https://m.youtube.com/watch?app=x&v=dQw4w9WgXcQ&t=1'), 'dQw4w9WgXcQ')
  assert.equal(youtubeId('https://evil.com/?u=youtube.com/watch?v=dQw4w9WgXcQ'), null)
})
test('Trakt: historial, calificaciones y pendientes caen en la misma ficha', () => {
  const s = setup(),
    show = { title: 'Dark', year: 2017, ids: { trakt: 1, tmdb: 70523, imdb: 'tt5753856', tvdb: 334824 } },
    movie = { title: 'Coco', year: 2017, ids: { trakt: 2, tmdb: 354912 } }
  const read = (x: unknown) => parseImport('trakt', JSON.stringify(x))
  const h = read([
    {
      id: 9,
      watched_at: '2024-05-01T03:00:00.000Z',
      type: 'episode',
      episode: { season: 1, number: 2, title: 'Lügen' },
      show,
    },
    { id: 10, watched_at: '2024-05-02T03:00:00.000Z', type: 'movie', movie },
    { id: 11, watched_at: 'mal', type: 'movie', movie },
  ])
  assert.equal(h.skipped, 1)
  assert.equal(twice(s, h.rows).events, 2)
  runImport(
    s.db,
    1,
    read([
      { rated_at: '2024', rating: 9, type: 'show', show },
      { rated_at: '2024', rating: 7, type: 'episode', episode: { season: 1, number: 1 }, show },
    ]).rows,
  )
  runImport(
    s.db,
    1,
    read([{ listed_at: '2024', type: 'movie', movie: { title: 'Ran', year: 1985, ids: { tmdb: 11645 } } }]).rows,
  )
  const items = library(s.db, 1, {}).items
  assert.deepEqual(items.map(i => [i.title, i.status, i.rating]).sort(), [
    ['Coco', 'done', null],
    ['Dark', 'active', 4.5],
    ['Ran', 'planned', null],
  ])
  assert.equal(history(s.db, 1, {}).items.at(-1)!.day, '2024-04-30', 'la hora UTC pasa al día local')
  assert.throws(() => read({}), /Trakt/)
})

test('TV Time: las dos exportaciones, con hojas distintas juntas', () => {
  const s = setup(),
    read = (x: string) => parseImport('tvtime', x),
    items = () =>
      library(s.db, 1, {})
        .items.map(i => [i.title, i.status, i.rating, i.progress.seen])
        .sort()
  // La de datos personales: las hojas llegan una tras otra.
  const gdpr = read(
    [
      'created_at,user_id,type,entity_type,movie_name,series_name',
      '2020-01-02 10:00:00,0,watch,movie,Ran,',
      '2020-01-02 10:00:00,0,towatch,movie,Ran,',
      '2020-01-03 10:00:00,0,towatch,movie,"Yo, robot",',
      '2020-01-03 10:00:00,0,watch,episode,,Dark',
      'created_at,user_id,key,is_archived,is_followed,s_id,is_for_later,series_name,season_number,episode_number',
      '2021-11-12 17:11:33,0,tracking-stats,,,,,,,',
      '2024-05-01 03:00:00,0,watch-episode-a-b,,,334824,,Dark,1,2',
      '2024-04-30 03:00:00,0,watch-episode-a-c,,,334824,,Dark,1,1',
      '2025-04-30 03:00:00,0,rewatch-episode-a-c,,,334824,,Dark,1,1',
      '2018-12-09 00:22:02,0,watch-episode-d,,,349310,,Bodyguard (2018),1,6',
      '2018-12-09 00:22:02,0,watch-episode-e,,,1,,,1,6',
      '2018-12-01 00:22:02,0,user-series-d,true,true,349310,false,Bodyguard (2018),,',
      '2020-03-22 00:18:25,0,user-series-f,false,true,320724,true,Legion,,',
      'user_id,tv_show_id,tv_show_name,rating,created_at',
      '0,334824,Dark,4,2024-05-02 03:00:00',
    ].join('\n'),
  )
  assert.equal(gdpr.skipped, 1, 'la que perdió su nombre')
  assert.equal(twice(s, gdpr.rows).events, 5)
  assert.deepEqual(items(), [
    ['Bodyguard', 'dropped', null, 1],
    ['Dark', 'active', 4, 2],
    ['Legion', 'planned', null, 0],
    ['Ran', 'done', null, 1],
    ['Yo, robot', 'planned', null, 0],
  ])
  assert.equal(history(s.db, 1, { q: 'Ran' }).items[0].at, '2020-01-02T10:00:00.000Z')

  // La de la app dice lo mismo en CSV o JSON: lo repetido no se duplica.
  const csv = read(
    'series_tvdb_id,series_imdb_id,series_uuid,title,season,episode,tvdb_id,is_watched,watched_at,rewatch_count,special\n' +
      '334824,,u,Dark,1,2,9,true,2024-05-01 03:00:00,0,false\n334824,,u,Dark,1,3,9,false,,0,false\n' +
      'uuid,tvdb_id,imdb_id,title,year,created_at,watched_at,is_watched,rewatch_count\nu,1,tt9048786,L’immortale,2020,2022-03-18T00:03:26Z,2022-03-18T00:03:26Z,true,0\n' +
      'uuid,tvdb_id,imdb_id,title,status,created_at\nu,355730,,The Wheel of Time,stopped,2022-01-06T03:35:26Z',
  )
  assert.deepEqual([csv.rows.length, runImport(s.db, 1, csv.rows).events], [3, 1])
  const episodes = [
      { number: 1, is_watched: true, watched_at: '2025-05-13T00:37:58Z' },
      { number: 2, is_watched: false, watched_at: null },
    ],
    json = read(
      JSON.stringify([
        { id: { tvdb: 7 }, title: 'Blue Moment', status: 'up_to_date', seasons: [{ number: 1, episodes }] },
        {
          id: { imdb: 'tt9048786' },
          title: 'L’immortale',
          year: 2020,
          is_watched: true,
          watched_at: '2022-03-18T00:03:26Z',
        },
      ]),
    )
  assert.deepEqual([json.rows.length, runImport(s.db, 1, json.rows).events], [3, 1])
  assert.throws(() => read('a,b,c\n1,2,3'), /TV Time/)
  assert.throws(() => read('[]'), /TV Time/)
})

test('Jellyfin: lee por páginas el historial del usuario y no repite lo que llegó en vivo', async () => {
  const s = setup(),
    asked: string[] = []
  const film = {
    Type: 'Movie',
    Name: 'Coco',
    ProductionYear: 2017,
    ProviderIds: { Tmdb: '354912' },
    RunTimeTicks: 6300 * 1e7,
    UserData: { Played: true, LastPlayedDate: '2025-03-01T03:00:00.0000000Z' },
  }
  const ep = (n: number) => ({
    Type: 'Episode',
    Name: `Parte ${n}`,
    SeriesName: 'Larga',
    ParentIndexNumber: 1,
    IndexNumber: n,
    UserData: { Played: true, LastPlayedDate: '2025-03-02T03:00:00Z' },
  })
  const all = [film, ...Array.from({ length: 520 }, (_, i) => ep(i + 1))]
  const srv = createServer((q, r) => {
    const u = new URL(q.url!, 'http://x')
    asked.push(u.pathname + (u.searchParams.get('StartIndex') ?? ''))
    r.statusCode = q.headers.authorization === 'MediaBrowser Token="clave"' ? 200 : 401
    const from = Number(u.searchParams.get('StartIndex'))
    r.end(
      JSON.stringify(u.pathname === '/Users' ? [{ Id: 'u1', Name: 'Ana' }] : { Items: all.slice(from, from + 500) }),
    )
  })
  await new Promise<void>(ok => srv.listen(0, '127.0.0.1', ok))
  const url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}/`
  try {
    await assert.rejects(jellyfinHistory(url, 'otra', 'ana'), /no aceptó la clave/)
    await assert.rejects(jellyfinHistory(url, 'clave', 'luis'), /Hay: Ana/)
    asked.length = 0
    const { rows, skipped } = parseImport('jellyfin', JSON.stringify(await jellyfinHistory(url, 'clave', 'ana')))
    assert.deepEqual([rows.length, skipped, asked], [521, 0, ['/Users', '/Users/u1/Items0', '/Users/u1/Items500']])
    const r = runImport(s.db, 1, rows)
    assert.equal(r.events, 521)
    assert.equal(runImport(s.db, 1, rows).events, 0)
    const live = capture(s.db, 1, {
      kind: 'movie',
      title: 'Coco',
      year: 2017,
      at: '2025-03-01T03:00:00Z',
      source: 'jellyfin',
    })
    assert.equal(live.status, 'duplicate')
  } finally {
    srv.close()
  }
})
