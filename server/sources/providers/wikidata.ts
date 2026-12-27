import { AppError } from '../../core/errors.ts'
import { fetchJson } from '../../core/net.ts'
import { norm, similarity } from '../../core/text.ts'
import { places, placesFromClaims } from '../places.ts'
import type { Relation } from '../../library/groups.ts'
import { type Candidate, type Provider, enc, some } from './common.ts'

// Cine y juegos sin clave. Wikipedia resuelve la búsqueda en una sola llamada; Wikidata aporta duración e identificadores.
const WIKI_KIND: Record<string, RegExp> = {
  movie: /\b(film|movie|documentary|película|filme|cortometraje|documental)\b/i,
  game: /\b(video ?game|videojuego)\b/i,
}

const NOT_WORK =
  /\b(series|franchise|soundtrack|album|song|character|actor|actress|director|company|studio|awards?|premios?|ceremony|ceremonia|festival|saga|franquicia|canción|personaje|álbum|banda sonora|empresa|list|lista)\b/i

const bare = (s: string) => s.replace(/ \([^()]*(film|movie|película|game|videojuego)[^()]*\)$/i, '')

const wdLabel = (e: any, lang: string) =>
  e.labels?.[lang]?.value ?? e.labels?.en?.value ?? e.labels?.mul?.value ?? Object.values<any>(e.labels ?? {})[0]?.value

const wdClaim = (e: any, p: string) => e.claims?.[p]?.[0]?.mainsnak?.datavalue?.value

const wdYear = (e: any) =>
  Math.min(
    ...(e.claims?.P577 ?? []).map((c: any) => +(c.mainsnak?.datavalue?.value?.time ?? '').slice(1, 5)).filter(Boolean),
  )

/** Lo anterior y lo siguiente en la serie. Wikidata lo pone suelto o dentro de «parte de la serie». */
async function sequels(e: any, kind: string, lang: string): Promise<Relation[]> {
  const ids = (p: string): string[] =>
    some([
      ...(e.claims?.[p] ?? []).map((c: any) => c.mainsnak?.datavalue?.value?.id),
      ...(e.claims?.P179 ?? []).flatMap((c: any) => (c.qualifiers?.[p] ?? []).map((q: any) => q.datavalue?.value?.id)),
    ])
  const roles = new Map<string, Relation['role']>([
    ...ids('P156').map(x => [x, 'after'] as const),
    ...ids('P155').map(x => [x, 'before'] as const),
  ])
  if (!roles.size) return []
  try {
    const r = await fetchJson(
      `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&ids=${[...roles.keys()].slice(0, 10).join('|')}&props=labels|claims&languages=es|en|mul`,
    )
    return Object.values<any>(r.entities ?? {}).flatMap(x => {
      const y = wdYear(x),
        title = wdLabel(x, lang)
      return title
        ? [
            {
              provider: 'wikidata',
              externalId: x.id,
              kind,
              title,
              year: Number.isFinite(y) ? y : null,
              role: roles.get(x.id)!,
            },
          ]
        : []
    })
  } catch {
    return []
  }
}

const wiki = async (site: string, params: string): Promise<any[]> =>
  (
    await fetchJson(
      `https://${site}.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&piprop=thumbnail&pithumbsize=500&pilicense=any&pilimit=50&${params}`,
    )
  ).query?.pages ?? []

// Cine y juegos se piden juntos: una búsqueda general cuesta una llamada y no dos.
const wikiCache = new Map<string, Promise<any[]>>()

function wikiSearch(site: string, q: string, other: string) {
  const key = `${site}:${q.toLowerCase()}`,
    hit = wikiCache.get(key)
  if (hit) return hit
  const words = site === 'es' ? '(película OR videojuego)' : '(film OR "video game")'
  const p = wiki(
    site,
    `generator=search&gsrlimit=20&gsrsearch=${enc(`${q} ${words}`)}&prop=description|pageprops|langlinks|pageimages&ppprop=wikibase_item&lllang=${other}&lllimit=50`,
  )
  if (wikiCache.size > 200) wikiCache.delete(wikiCache.keys().next().value!)
  wikiCache.set(key, p)
  p.catch(() => wikiCache.delete(key))
  return p
}

export const wikidata: Provider = {
  name: 'Wikipedia',
  kinds: ['movie', 'game'],
  credit: { text: 'Datos de cine y juegos de Wikidata (CC0) y Wikipedia (CC BY-SA)', url: 'https://www.wikidata.org' },
  async search(q, kind, c) {
    const get = async (site: string, other: string) =>
      (await wikiSearch(site, q, other))
        .filter(
          p =>
            p.pageprops?.wikibase_item &&
            WIKI_KIND[kind].test(p.description ?? '') &&
            !NOT_WORK.test(p.description ?? ''),
        )
        .sort((a, b) => a.index - b.index)
        .map((p): Candidate => {
          const here = bare(p.title),
            there = p.langlinks?.[0]?.title ? bare(p.langlinks[0].title) : null,
            es = site === 'es' ? here : there
          return {
            provider: 'wikidata',
            externalId: p.pageprops.wikibase_item,
            kind,
            title: (c.lang === 'es' ? es : null) ?? (site === 'en' ? here : there) ?? here,
            subtitle: site === 'en' ? here : there,
            year: +(/\b(1[89]|20)\d\d\b/.exec(p.description)?.[0] ?? 0) || null,
            coverUrl: p.thumbnail?.source,
          }
        })
    const n = norm(q),
      a = await get('en', 'es')
    // Un título en español puede no aparecer en la Wikipedia en inglés.
    if (
      c.lang === 'es' &&
      !a.some(x => Math.max(similarity(n, norm(x.title)), similarity(n, norm(x.subtitle ?? ''))) > 0.6)
    )
      for (const x of await get('es', 'en')) if (!a.some(y => y.externalId === x.externalId)) a.push(x)
    return a.slice(0, 12)
  },
  async details(id, kind, c) {
    if (!/^Q\d+$/.test(id)) throw new AppError(422, 'Identificador no válido')
    const e = (
      await fetchJson(
        `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&ids=${id}&props=labels|aliases|descriptions|claims|sitelinks&languages=es|en|mul&sitefilter=enwiki|eswiki`,
      )
    ).entities[id]
    const en = e.sitelinks?.enwiki?.title,
      loc = c.lang === 'es' ? e.sitelinks?.eswiki?.title : null
    const page = async (site: string, title?: string | null) =>
      title ? (await wiki(site, `titles=${enc(title)}&prop=pageimages|extracts&exintro=1&explaintext=1`))[0] : null
    // Si la fuente no responde se avisa, para no guardar una ficha a medias: `addFrom` la completa después.
    const [a, b] = await Promise.all([page('en', en), page('es', loc)])
    const y = wdYear(e),
      imdb = wdClaim(e, 'P345'),
      tmdb = wdClaim(e, 'P4947')
    return {
      provider: 'wikidata',
      externalId: id,
      kind,
      title: wdLabel(e, c.lang),
      originalTitle: wdLabel(e, 'en'),
      year: Number.isFinite(y) ? y : null,
      coverUrl: a?.thumbnail?.source ?? b?.thumbnail?.source ?? null,
      summary: b?.extract || a?.extract || e.descriptions?.[c.lang]?.value,
      runtime: kind === 'movie' ? Math.round(+wdClaim(e, 'P2047')?.amount) || null : null,
      ended: true,
      watch: places(placesFromClaims(e.claims, kind)),
      relations: await sequels(e, kind, c.lang),
      links: some([
        loc
          ? { label: 'Wikipedia', url: `https://es.wikipedia.org/wiki/${enc(loc)}` }
          : en && { label: 'Wikipedia', url: `https://en.wikipedia.org/wiki/${enc(en)}` },
        { label: 'Wikidata', url: `https://www.wikidata.org/wiki/${id}` },
      ]),
      aliases: some([
        ...Object.values<any>(e.labels ?? {}).map(l => l.value),
        ...Object.values<any>(e.aliases ?? {})
          .flat()
          .map((x: any) => x.value),
      ]),
      also: some([
        imdb && { provider: 'imdb', externalId: imdb },
        kind === 'movie' && tmdb && { provider: 'tmdb', externalId: `movie/${tmdb}` },
      ]),
    }
  },
}
