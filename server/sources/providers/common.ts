import type { Details } from '../../library/works.ts'
import { fetchJson } from '../../core/net.ts'
import { type Place, placesFromClaims } from '../places.ts'

export type Candidate = {
  provider: string
  externalId: string
  kind: string
  title: string
  subtitle?: string | null
  year?: number | null
  coverUrl?: string | null
  score?: number
}

export type Ctx = { tmdbKey?: string; region: string; lang: 'es' | 'en' }

export type Provider = {
  name: string
  kinds: string[]
  credit: { text: string; url: string }
  needsKey?: boolean
  search(q: string, kind: string, c: Ctx): Promise<Candidate[]>
  details(id: string, kind: string, c: Ctx): Promise<Details>
}

export const enc = encodeURIComponent

export const year = (d?: string | null) => (d && /^\d{4}/.test(d) ? +d.slice(0, 4) : null)

export const some = <T>(a: (T | null | undefined | '' | false)[]) => a.filter(Boolean) as T[]

export const claimsOf = async (id: string) =>
  (await fetchJson(`https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&ids=${id}&props=claims`))
    .entities?.[id]?.claims

/** Página exacta de una serie en cada servicio, a partir de su identificador de IMDb. Es un extra: si falla, no estorba. */
export async function placesByImdb(imdb: string | null | undefined, kind: string): Promise<Place[]> {
  if (!/^tt\d+$/.test(imdb ?? '')) return []
  try {
    const r = await fetchJson(
        `https://www.wikidata.org/w/api.php?action=query&list=search&format=json&srlimit=1&srsearch=haswbstatement:P345=${imdb}`,
      ),
      id = r.query?.search?.[0]?.title
    return id ? placesFromClaims(await claimsOf(id), kind) : []
  } catch {
    return []
  }
}
