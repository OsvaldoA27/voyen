import { test } from 'node:test'
import assert from 'node:assert/strict'
// @ts-expect-error script clásico sin tipos
await import('../../extension/detect.js')
const detect = (globalThis as any).voyenDetect
const page = (o: object) => detect({ url: 'https://example.com/x', title: '', textLength: 200, ...o })
const pick = (r: any) => r && [r.kind, r.title, r.season ?? null, r.number ?? null]

test('lectura: capítulo en el título, en varios formatos', () => {
  for (const [title, url, want] of [
    [
      'Solo Leveling - Chapter 112 | MangaSite',
      'https://mangasite.com/solo/112',
      ['manga', 'Solo Leveling', null, 112],
    ],
    ['Leer Vagabond Capítulo 45.5 Online', 'https://leermanga.net/v/45', ['manga', 'Vagabond', null, 45.5]],
    ['Chapter 12: The Return - Berserk - MangaDex', 'https://mangadex.org/chapter/abc', ['manga', 'Berserk', null, 12]],
    ['One Piece Vol. 3 Ch. 21 - Espadas', 'https://x.org/a', ['manga', 'One Piece', null, 21]],
    ['Tower of God', 'https://reader.com/tower-of-god/chapter-88', ['manga', 'Tower of God', null, 88]],
    ['Tower of God', 'https://reader.com/tower-of-god/chapter-88-5/', ['manga', 'Tower of God', null, 88.5]],
  ] as const)
    assert.deepEqual(pick(page({ title, url })), want, title)
})
test('mucho texto es novela, no manga', () =>
  assert.equal(page({ title: 'Omniscient Reader - Chapter 7', textLength: 9000 }).kind, 'novel'))
test('video: temporada y episodio', () => {
  for (const [title, want] of [
    ['Dark S2 E5 - Lost and Found', ['tv', 'Dark', 2, 5]],
    ['Dark: Temporada 1, Episodio 3', ['tv', 'Dark', 1, 3]],
    ['The Bear 2x07 Forks', ['tv', 'The Bear', 2, 7]],
    ['Frieren Episodio 12 Sub Español', ['anime', 'Frieren', null, 12]],
  ] as const)
    assert.deepEqual(pick(page({ title, video: true })), want, title)
})
test('datos estructurados ganan al título', () =>
  assert.deepEqual(
    pick(
      page({
        title: 'Ver ahora',
        video: true,
        jsonld: [
          {
            '@type': 'TVEpisode',
            name: 'Pilot',
            episodeNumber: 1,
            partOfSeason: { seasonNumber: 1 },
            partOfSeries: { name: 'Severance' },
          },
        ],
      }),
    ),
    ['tv', 'Severance', 1, 1],
  ))
test('YouTube: el canal es la obra y el video la etiqueta', () => {
  const r = page({
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    yt: { channel: 'Kurzgesagt', title: 'The Egg' },
    video: true,
  })
  assert.deepEqual([r.kind, r.title, r.label, r.platform], ['channel', 'Kurzgesagt', 'The Egg', 'YouTube'])
  assert.equal(page({ url: 'https://www.youtube.com/', yt: { channel: '', title: '' } }), null)
})
test('Netflix: serie y película', () => {
  assert.deepEqual(
    pick(
      page({ url: 'https://www.netflix.com/watch/1', netflix: { title: 'Dark', episode: 'E5', label: 'Verdades' } }),
    ),
    ['tv', 'Dark', null, 5],
  )
  assert.deepEqual(pick(page({ url: 'https://www.netflix.com/watch/2', netflix: { title: 'Roma' } })), [
    'movie',
    'Roma',
    null,
    null,
  ])
})
test('páginas comunes no se confunden', () => {
  for (const title of ['Noticias de hoy', 'Carrito de compras', 'Receta para 12 personas', 'Inbox (3)'])
    assert.equal(page({ title }), null, title)
  assert.equal(page({ title: 'Cómo hacer pan', video: true }), null)
})
test('WEBTOON: el número continuo de la dirección, no el de la temporada', () => {
  const url = 'https://www.webtoons.com/en/fantasy/tower-of-god/season-2-ep-1/viewer?title_no=95&episode_no=82'
  const r = page({ url, title: '[Season 2] Ep. 1 | Tower of God' })
  assert.deepEqual([...pick(r), r.label], ['manga', 'Tower of God', null, 82, '[Season 2] Ep. 1'])
})
