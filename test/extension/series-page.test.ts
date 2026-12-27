import { test } from 'node:test'
import assert from 'node:assert/strict'
// @ts-expect-error script clásico sin tipos
await import('../../extension/detect.js')
// @ts-expect-error script clásico sin tipos
await import('../../extension/sites.js')
const { voyenSeries: series, voyenDetect: detect } = globalThis as any
const list = (a: number, b: number, o: object = {}) =>
  Array.from({ length: b - a + 1 }, (_, i) => ({ season: 2, number: a + i, sure: true, watched: true, ...o }))
const cr = {
  url: 'https://www.crunchyroll.com/es/series/GRE50KV36/black-clover',
  title: 'Black Clover - Ver en Crunchyroll',
}
const hbo = { url: 'https://www.hbomax.com/show/2c59', title: "Georgie & Mandy's First Marriage • HBO Max" }

test('Crunchyroll: título, tipo, temporada y el último visto', () => {
  const s = series({ ...cr, h1: 'Black Clover', episodes: list(171, 183) })
  assert.deepEqual([s.kind, s.title, s.season, s.number, s.episodes.length], ['anime', 'Black Clover', 2, 183, 13])
})
test('HBO Max: sin nombre del sitio en el título y con el episodio del botón', () => {
  const s = series({ ...hbo, resume: { season: 3, number: 9 }, episodes: list(4, 9, { season: 3, watched: false }) })
  assert.deepEqual([s.kind, s.title, s.season, s.number], ['tv', "Georgie & Mandy's First Marriage", 3, 9])
})
test('si la lista enseña otra temporada, manda la lista', () => {
  const s = series({ ...hbo, resume: { season: 3, number: 9 }, episodes: list(1, 22, { season: 1 }) })
  assert.deepEqual([s.season, s.number], [1, 22])
})
test('una lista numerada cualquiera no es una serie', () => {
  const steps = [1, 2, 3].map(number => ({ season: null, number, sure: false, watched: false }))
  assert.equal(series({ url: 'https://recetas.example/pan', title: 'Pan', episodes: steps }), null)
  assert.equal(series({ ...cr, episodes: [] }), null)
})
test('dice a dónde lleva cada episodio, salvo que todos lleven al mismo lugar', () => {
  const { voyenPages: pages } = globalThis as any,
    of = (path: (n: number) => string | null) =>
      pages(series({ ...cr, h1: 'Black Clover', episodes: list(171, 173).map(e => ({ ...e, path: path(e.number) })) }))
  assert.deepEqual(of(n => `/watch/${n}`).episodes[0], {
    season: 2,
    number: 171,
    url: 'https://www.crunchyroll.com/watch/171',
  })
  assert.equal(
    of(() => '/watch/1'),
    null,
  )
  assert.equal(
    of(() => null),
    null,
  )
})
test('el reproductor sin título usa lo que decía la lista', () => {
  const known = { kind: 'tv', title: 'Georgie & Mandy', season: 3, number: 8, label: 'Un nuevo organista' }
  const d = detect({ url: 'https://www.hbomax.com/video/watch/1', title: 'HBO Max', video: true, known })
  assert.deepEqual([d.title, d.season, d.number, d.via], ['Georgie & Mandy', 3, 8, 'video'])
})
test('el permiso conjunto cubre los subdominios y nada más', () => {
  const { voyenCovers: covers, voyenSites: sites } = globalThis as any
  assert.ok(covers('https://*.netflix.com/*', 'www.netflix.com') && covers('https://*.netflix.com/*', 'netflix.com'))
  assert.ok(!covers('https://*.max.com/*', 'climax.com') && !covers('https://tv.apple.com/*', 'www.apple.com'))
  assert.ok(
    !Object.values(sites)
      .flat()
      .some((o: any) => covers(o, 'www.youtube.com')),
  )
})
