import type { DB } from '../core/db.ts'
import { norm, similarity } from '../core/text.ts'
import type { Candidate, Ctx, Provider } from './providers/common.ts'
import { tvmaze } from './providers/tvmaze.ts'
import { kitsu } from './providers/kitsu.ts'
import { mangabaka } from './providers/mangabaka.ts'
import { openlibrary } from './providers/openlibrary.ts'
import { wikidata } from './providers/wikidata.ts'
import { tmdb } from './providers/tmdb.ts'
import { podcast } from './providers/podcast.ts'
import { youtube } from './providers/youtube.ts'

export const PROVIDERS: Record<string, Provider> = {
  tmdb,
  tvmaze,
  kitsu,
  mangabaka,
  openlibrary,
  wikidata,
  rss: podcast,
  youtube,
}

export function ctxFor(db: DB, userId: number): Ctx {
  const s = JSON.parse(db.get('select settings from users where id=?', userId)?.settings ?? '{}')
  return {
    // La clave de quien administra sirve a toda la casa.
    tmdbKey:
      s.tmdbKey ||
      db.get("select json_extract(settings,'$.tmdbKey') k from users where role='admin' and k<>'' order by id")?.k ||
      process.env.TMDB_KEY ||
      undefined,
    region: s.region || 'MX',
    lang: s.lang === 'en' ? 'en' : 'es',
  }
}

/** Con clave, TMDB sustituye a Wikidata en cine; en series TVmaze queda de respaldo. */
export const providerFor = (kind: string, c: Ctx) =>
  c.tmdbKey && tmdb.kinds.includes(kind)
    ? ['tmdb']
    : Object.keys(PROVIDERS).filter(p => p !== 'tmdb' && PROVIDERS[p].kinds.includes(kind))

const cache = new Map<string, { t: number; v: Candidate[] }>()

export const SEARCHABLE = ['movie', 'tv', 'anime', 'manga', 'novel', 'book', 'game', 'podcast', 'video']

export async function searchAll(q: string, kinds: string[], c: Ctx) {
  const failed: string[] = []
  const lists = await Promise.all(
    kinds.flatMap(k =>
      providerFor(k, c).map(async p => {
        const key = JSON.stringify([p, k, q.toLowerCase(), c.lang, c.region]),
          hit = cache.get(key)
        if (hit && Date.now() - hit.t < 3600e3) return hit.v
        try {
          const v = await PROVIDERS[p].search(q, k, c)
          if (cache.size > 500) cache.delete(cache.keys().next().value!)
          cache.set(key, { t: Date.now(), v })
          return v
        } catch {
          failed.push(PROVIDERS[p].name)
          return []
        }
      }),
    ),
  )
  const n = norm(q)
  // Parecido con el título (o el alterno) más el orden que ya dio cada fuente.
  const items = lists.flatMap(l =>
    l.map((x, i) => ({
      ...x,
      score: Math.max(similarity(n, norm(x.title)), x.subtitle ? similarity(n, norm(x.subtitle)) * 0.95 : 0) - i * 0.03,
    })),
  )
  return { items: items.sort((a, b) => b.score - a.score), failed: [...new Set(failed)] }
}
