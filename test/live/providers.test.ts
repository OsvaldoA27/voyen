// Llama a las fuentes reales. Se corre aparte: npm run test:live
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PROVIDERS, searchAll } from '../../server/sources/providers.ts'
import { safeGet } from '../../server/core/net.ts'
const c = { region: 'MX', lang: 'es' as const, tmdbKey: process.env.TMDB_KEY }
for (const [p, kind, q, expect] of [
  ['tvmaze', 'tv', 'dark', /Dark/],
  ['kitsu', 'anime', 'frieren', /Frieren/],
  ['mangabaka', 'manga', 'solo leveling', /Solo Leveling/],
  ['mangabaka', 'novel', 'omniscient reader', /Omniscient/],
  ['openlibrary', 'book', 'dune herbert', /Dune/],
  ['wikidata', 'movie', 'inception', /Inception|Origen/],
  ['wikidata', 'game', 'hades', /Hades/],
  ['rss', 'podcast', 'radiolab', /Radiolab/],
  ['tmdb', 'movie', 'dune part two', /Duna: Parte dos/],
  ['tmdb', 'tv', 'andor', /Andor/],
  ['youtube', 'video', 'https://youtu.be/dQw4w9WgXcQ', /Rick Astley/],
] as const)
  test(
    `${p} ${kind}`,
    { timeout: 45_000, concurrency: true, skip: p === 'tmdb' && !c.tmdbKey && 'falta TMDB_KEY' },
    async t => {
      const r = await PROVIDERS[p].search(q, kind, c),
        hit = r.find(x => expect.test(x.title))
      assert.ok(hit, JSON.stringify(r.slice(0, 3)))
      const d = await PROVIDERS[p].details(hit.externalId, kind, c)
      t.diagnostic(
        JSON.stringify({
          n: r.length,
          title: d.title,
          year: d.year,
          runtime: d.runtime,
          total: d.total,
          units: d.units?.length,
          ended: d.ended,
          cover: !!d.coverUrl,
          summary: d.summary?.slice(0, 60),
        }),
      )
      assert.match(d.title, expect)
      assert.ok(d.coverUrl)
      const img = await safeGet(d.coverUrl!, { maxBytes: 8e6, accept: /^image\// })
      assert.ok(img.body.length > 1000)
    },
  )
test('búsqueda única', { timeout: 45_000 }, async t => {
  const r = await searchAll('one piece', ['tv', 'anime', 'manga', 'movie'], c)
  t.diagnostic(JSON.stringify([r.failed, r.items.slice(0, 5).map(i => [i.kind, i.title, i.year])]))
  assert.ok(r.items.length > 5)
})
