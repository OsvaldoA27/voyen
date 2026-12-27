import { test } from 'node:test'
import assert from 'node:assert/strict'
import { client, family, setup } from '../helpers.ts'
import { parseImport } from '../../server/transfer/importers.ts'
import { fromTrack } from '../../server/links/lastfm.ts'
import * as M from '../../server/library/music.ts'
import { exportAll, restoreAll } from '../../server/transfer/portability.ts'

const ago = (days: number, min = 0) => new Date(Date.now() - days * 864e5 - min * 6e4).toISOString()
const song = (title: string, artist: string, at: string, more: Partial<M.Listen> = {}): M.Listen => ({
  title,
  artist,
  at,
  ...more,
})

test('música: cuenta por artista principal y no duplica entre fuentes', () => {
  const { db } = setup(),
    at = ago(1)
  const rows = [
    song('Hasta la raíz', 'Natalia Lafourcade', at, { album: 'Hasta la Raíz', seconds: 221 }),
    song('Mi tierra veracruzana', 'Natalia Lafourcade feat. Los Cojolites', ago(2), { seconds: 180 }),
    song('Bohemian Rhapsody', 'Queen', ago(40), { album: 'A Night at the Opera' }),
    song('', 'Nadie', at),
    song('Futuro', 'Nadie', ago(-5)),
  ]
  assert.deepEqual(M.addListens(db, 1, rows, 'app'), { added: 3, duplicates: 0, skipped: 2 })
  assert.deepEqual(M.addListens(db, 1, rows, 'app').added, 0, 'repetir el envío')
  const later = new Date(Date.parse(at) + 4 * 60e3).toISOString()
  assert.equal(M.addListens(db, 1, [song('Hasta la Raiz', 'natalia lafourcade', later)], 'spotify').duplicates, 1)
  assert.equal(M.addListens(db, 1, [song('Hasta la raíz', 'Natalia Lafourcade', later)], 'app').added, 1, 'en bucle')
  const all = M.music(db, 1)
  assert.deepEqual([all.plays, all.artists, all.songs], [4, 2, 3])
  assert.deepEqual([all.topArtists[0].name, all.topArtists[0].plays], ['Natalia Lafourcade', 3])
  const month = M.music(db, 1, { period: '30' })
  assert.deepEqual([month.plays, month.fresh, month.before], [3, 1, 3.5], 'la que no trae duración se estima')
  assert.equal(M.music(db, 1, { artist: 'Queen' }).plays, 1)
})
test('spotify: los dos formatos, con lo saltado y lo privado fuera, y los podcasts a su obra', () => {
  const long = {
    ts: '2026-03-01T14:05:00Z',
    ms_played: 240_000,
    ip_addr: '1.2.3.4',
    master_metadata_track_name: 'Rosas',
    master_metadata_album_artist_name: 'La Oreja de Van Gogh',
    master_metadata_album_album_name: 'Lo que te conté',
    incognito_mode: false,
  }
  const r = parseImport(
    'spotify',
    JSON.stringify([
      long,
      { ...long, ms_played: 4000 },
      { ...long, incognito_mode: true },
      {
        ts: '2026-03-02T10:00:00Z',
        ms_played: 1_800_000,
        master_metadata_track_name: null,
        episode_name: 'El caso',
        episode_show_name: 'Radio Ambulante',
      },
      { endTime: '2026-03-03 09:00', artistName: 'Café Tacvba', trackName: 'Eres', msPlayed: 60_000 },
    ]),
  )
  assert.equal(r.skipped, 2)
  assert.deepEqual(
    r.listens!.map(l => [l.title, l.at]),
    [
      ['Rosas', '2026-03-01T14:01:00.000Z'],
      ['Eres', '2026-03-03T08:59:00.000Z'],
    ],
  )
  assert.deepEqual([r.rows[0].title, r.rows[0].minutes], ['Radio Ambulante', 30])
  assert.ok(!JSON.stringify(r).includes('1.2.3.4'), 'la dirección IP no pasa')
  assert.throws(() => parseImport('spotify', '[{"a":1}]'), /Streaming_History/)
})
test('apps compatibles con ListenBrainz: acceso, envío, suena ahora y otra persona no lo ve', async () => {
  const { ana, asLuis } = await family(),
    { token } = (await ana('POST', '/api/tokens', { name: 'Reproductor' })).json,
    head = { authorization: `Token ${token}` },
    send = (listen_type: string, payload: object[], h = head) =>
      ana('POST', '/api/listenbrainz/1/submit-listens', { listen_type, payload }, h)
  const meta = {
    track_name: 'Eres',
    artist_name: 'Café Tacvba',
    release_name: 'Cuatro Caminos',
    additional_info: { duration_ms: 270_000 },
  }
  const check = async (h: object) => (await ana('GET', '/api/listenbrainz/1/validate-token', undefined, h as any)).json
  assert.deepEqual([(await check(head)).valid, (await check({ authorization: 'Token no' })).valid], [true, false])
  assert.equal((await send('playing_now', [{ track_metadata: meta }])).json.status, 'ok')
  assert.equal((await ana('GET', '/api/music')).json.playing.title, 'Eres')
  const listened_at = Math.floor(Date.now() / 1000) - 600
  for (let i = 0; i < 2; i++) assert.equal((await send('single', [{ listened_at, track_metadata: meta }])).status, 200)
  const m = (await ana('GET', '/api/music?period=7')).json
  assert.deepEqual([m.plays, m.minutes, m.topAlbums[0].title], [1, 4.5, 'Cuatro Caminos'])
  assert.equal((await send('single', [{ listened_at, track_metadata: {} }])).status, 400)
  assert.equal(
    (await send('single', [{ listened_at, track_metadata: meta }], { authorization: 'Token x' })).status,
    401,
  )
  const ai = (await ana('POST', '/api/tokens', { name: 'IA', scope: 'ai-read' })).json.token
  assert.equal((await send('single', [{ track_metadata: meta }], { authorization: `Token ${ai}` })).status, 401)
  assert.equal((await asLuis('GET', '/api/music')).json.plays, 0)
  assert.equal((await asLuis('GET', '/api/me')).json.music, false)
  const l = (await ana('GET', '/api/music/listens')).json.items[0]
  assert.equal((await asLuis('DELETE', `/api/music/listens/${l.id}`)).status, 404)
  assert.equal((await asLuis('GET', `/api/albums/${m.topAlbums[0].id}/cover`)).status, 404)
  assert.equal((await ana('DELETE', `/api/music/listens/${l.id}`)).status, 200)
  assert.equal((await ana('GET', '/api/music')).json.topAlbums.length, 0, 'no quedan discos sin canciones')
})
test('música: la lista completa se recorre sin saltos y sobrevive a un respaldo', () => {
  const { db } = setup(),
    at = ago(3)
  // Varias a la misma hora: la página siguiente no debe perder ninguna.
  M.addListens(
    db,
    1,
    Array.from({ length: 120 }, (_, i) =>
      song(`Pista ${i}`, 'Mogwai', i % 3 ? at : ago(3, i), { album: 'Rock Action' }),
    ),
    'app',
  )
  const seen = new Set<number>()
  let before: string | undefined
  do {
    const r = M.recent(db, 1, { before })
    r.items.forEach(x => seen.add(x.id))
    before = r.next ?? undefined
  } while (before)
  assert.equal(seen.size, 120)
  const copy = JSON.parse(JSON.stringify(exportAll(db, 1)))
  M.clearMusic(db, 1)
  assert.equal(M.hasMusic(db, 1), false)
  restoreAll(db, 1, copy)
  const m = M.music(db, 1)
  assert.deepEqual([m.plays, m.topAlbums[0].plays], [120, 120])
  const { listens, songs, albums, ...old } = copy
  restoreAll(db, 1, old)
  assert.equal(M.hasMusic(db, 1), false, 'un respaldo anterior no trae música')
})
test('last.fm: lo que suena ahora no se anota y la portada vacía se ignora', () => {
  const x = {
    name: 'Eres',
    artist: { '#text': 'Café Tacvba' },
    album: { '#text': '' },
    image: [{ '#text': 'https://lastfm.freetls.fastly.net/i/u/300x300/2a96cbd8b46e442fc41c2b86b821562f.png' }],
  }
  assert.equal(fromTrack({ ...x, '@attr': { nowplaying: 'true' } }), null)
  assert.deepEqual(fromTrack({ ...x, date: { uts: '1772373600' } }), {
    at: '2026-03-01T14:00:00.000Z',
    title: 'Eres',
    artist: 'Café Tacvba',
    album: null,
    coverUrl: null,
  })
})
test('conexiones: datos no válidos, y la clave nunca sale', async () => {
  const c = await client()
  await c.setup()
  assert.equal((await c.call('POST', '/api/links', { kind: 'lastfm', config: { user: 'a', key: 'x' } })).status, 422)
  assert.equal((await c.call('POST', '/api/links', { kind: 'constructor', config: {} })).status, 404)
  c.db.run(
    "insert into links(user_id,kind,name,config,created_at) values(1,'lastfm','ana',?,'2026')",
    JSON.stringify({ user: 'ana', key: 'f'.repeat(32) }),
  )
  assert.equal((await c.call('GET', '/api/links')).json[0].name, 'ana')
  assert.ok(!JSON.stringify((await c.call('GET', '/api/links')).json).includes('ffff'))
  assert.ok(!JSON.stringify((await c.call('GET', '/api/export.json')).json).includes('ffff'))
})
