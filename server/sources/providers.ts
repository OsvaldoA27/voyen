import type { DB } from '../core/db.ts'
import type { Details, Unit } from '../library/library.ts'
import { AppError } from '../core/errors.ts'
import { fetchJson, safeGet } from '../core/net.ts'
import { norm, similarity, stripHtml } from '../core/text.ts'
import { type Place, placeOf, places, placesFromClaims } from './places.ts'
import type { Relation } from '../library/groups.ts'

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
type Provider = {
  name: string
  kinds: string[]
  credit: { text: string; url: string }
  needsKey?: boolean
  search(q: string, kind: string, c: Ctx): Promise<Candidate[]>
  details(id: string, kind: string, c: Ctx): Promise<Details>
}
const enc = encodeURIComponent
const year = (d?: string | null) => (d && /^\d{4}/.test(d) ? +d.slice(0, 4) : null)
const some = <T>(a: (T | null | undefined | '' | false)[]) => a.filter(Boolean) as T[]

const claimsOf = async (id: string) =>
  (await fetchJson(`https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&ids=${id}&props=claims`))
    .entities?.[id]?.claims
/** Página exacta de una serie en cada servicio, a partir de su identificador de IMDb. Es un extra: si falla, no estorba. */
async function placesByImdb(imdb: string | null | undefined, kind: string): Promise<Place[]> {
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

const tvmaze: Provider = {
  name: 'TVmaze',
  kinds: ['tv'],
  credit: { text: 'Datos de series de TVmaze (CC BY-SA 4.0)', url: 'https://www.tvmaze.com' },
  async search(q) {
    return (await fetchJson(`https://api.tvmaze.com/search/shows?q=${enc(q)}`)).map(({ show: s }: any) => ({
      provider: 'tvmaze',
      externalId: String(s.id),
      kind: 'tv',
      title: s.name,
      year: year(s.premiered),
      subtitle: (s.webChannel ?? s.network)?.name,
      coverUrl: s.image?.medium,
    }))
  },
  async details(id) {
    const s = await fetchJson(`https://api.tvmaze.com/shows/${enc(id)}?embed[]=episodes&embed[]=akas&embed[]=images`)
    const channel = (s.webChannel ?? s.network)?.name,
      official = placeOf(s.officialSite)
    return {
      provider: 'tvmaze',
      externalId: String(s.id),
      kind: 'tv',
      title: s.name,
      year: year(s.premiered),
      creator: null,
      coverUrl: s.image?.original,
      backdropUrl: (s._embedded?.images ?? [])
        .filter((i: any) => i.type === 'background' && (i.resolutions?.original?.width ?? 0) >= 1200)
        .sort((a: any, b: any) => +b.main - +a.main)[0]?.resolutions.original.url,
      summary: stripHtml(s.summary),
      runtime: s.averageRuntime ?? s.runtime,
      ended: s.status === 'Ended',
      genres: s.genres,
      watch: places([official], await placesByImdb(s.externals?.imdb, 'tv'), [channel && { name: channel }]),
      links: some([
        { label: 'TVmaze', url: s.url },
        s.officialSite && !official && { label: 'Sitio oficial', url: s.officialSite },
      ]),
      aliases: (s._embedded?.akas ?? []).map((a: any) => a.name),
      also: some([
        s.externals?.imdb && { provider: 'imdb', externalId: s.externals.imdb },
        s.externals?.thetvdb && { provider: 'tvdb', externalId: String(s.externals.thetvdb) },
      ]),
      units: (s._embedded?.episodes ?? [])
        .filter((e: any) => e.number != null)
        .map((e: any): Unit => ({
          season: e.season,
          number: e.number,
          title: e.name,
          runtime: e.runtime,
          airDate: e.airdate || null,
        })),
    }
  },
}

const JSONAPI = { headers: { accept: 'application/vnd.api+json' } }
const KITSU_ROLE: Record<string, Relation['role']> = {
  prequel: 'before',
  sequel: 'after',
  adaptation: 'adaptation',
  side_story: 'related',
  parent_story: 'related',
  spinoff: 'related',
  alternative_version: 'related',
  alternative_setting: 'related',
  full_story: 'related',
  summary: 'related',
}
const kitsu: Provider = {
  name: 'Kitsu',
  kinds: ['anime'],
  credit: { text: 'Datos de anime de Kitsu', url: 'https://kitsu.app' },
  async search(q) {
    const r = await fetchJson(`https://kitsu.app/api/edge/anime?filter[text]=${enc(q)}&page[limit]=12`, JSONAPI)
    return r.data
      .filter((d: any) => !d.attributes.nsfw)
      .map((d: any) => ({
        provider: 'kitsu',
        externalId: d.id,
        kind: 'anime',
        title: d.attributes.titles?.en || d.attributes.canonicalTitle,
        subtitle: d.attributes.canonicalTitle,
        year: year(d.attributes.startDate),
        coverUrl: d.attributes.posterImage?.small,
      }))
  },
  async details(id) {
    const { data: d, included = [] } = await fetchJson(
        `https://kitsu.app/api/edge/anime/${enc(id)}?include=streamingLinks.streamer,mediaRelationships.destination`,
        JSONAPI,
      ),
      a = d.attributes,
      inc = new Map<string, any>(included.map((x: any) => [`${x.type}/${x.id}`, x])),
      ref = (x: any, rel: string) => {
        const r = x.relationships?.[rel]?.data
        return r && inc.get(`${r.type}/${r.id}`)
      },
      of = (type: string) => included.filter((x: any) => x.type === type)
    return {
      provider: 'kitsu',
      externalId: d.id,
      kind: 'anime',
      title: a.titles?.en || a.canonicalTitle,
      originalTitle: a.canonicalTitle,
      year: year(a.startDate),
      coverUrl: a.posterImage?.large,
      backdropUrl: a.coverImage?.original,
      summary: a.synopsis,
      runtime: a.episodeLength || null,
      total: a.episodeCount,
      ended: a.status === 'finished',
      links: [{ label: 'Kitsu', url: `https://kitsu.app/anime/${a.slug}` }],
      watch: places(
        of('streamingLinks').map((x: any) => ({
          name: ref(x, 'streamer')?.attributes.siteName ?? '',
          url: x.attributes.url,
        })),
      ),
      relations: of('mediaRelationships').flatMap((x: any): Relation[] => {
        const to = ref(x, 'destination'),
          role = KITSU_ROLE[x.attributes.role]
        if (!to || !role || to.attributes.nsfw) return []
        const manga = to.type === 'manga'
        return [
          {
            // El manga vive en otra fuente, que también conoce este identificador.
            provider: manga ? 'kitsu-manga' : 'kitsu',
            externalId: to.id,
            kind: manga ? (to.attributes.subtype === 'novel' ? 'novel' : 'manga') : 'anime',
            title: to.attributes.titles?.en || to.attributes.canonicalTitle,
            year: year(to.attributes.startDate),
            role,
          },
        ]
      }),
      aliases: some([...(Object.values(a.titles ?? {}) as string[]), ...(a.abbreviatedTitles ?? [])]),
    }
  },
}

const mbCover = (c: any, big: boolean) => (big ? c?.x350?.x2 : c?.x250?.x1) ?? c?.raw?.url ?? null
const BAKA_ROLE: Record<string, Relation['role']> = {
  prequel: 'before',
  sequel: 'after',
  source: 'adaptation',
  adaptation: 'adaptation',
}
const mangabaka: Provider = {
  name: 'MangaBaka',
  kinds: ['manga', 'novel'],
  credit: { text: 'Datos de manga y novelas de MangaBaka (CC BY-NC-SA 4.0)', url: 'https://mangabaka.org' },
  async search(q, kind) {
    const r = await fetchJson(`https://api.mangabaka.org/v1/series/search?q=${enc(q)}&limit=25`)
    return r.data
      .filter(
        (d: any) =>
          (d.type === 'novel') === (kind === 'novel') &&
          d.type !== 'other' &&
          // La fuente marca como «erotica» obras como Vagabond o Berserk: solo se excluye lo pornográfico.
          !/porn/.test(d.content_rating ?? ''),
      )
      .slice(0, 12)
      .map((d: any) => ({
        provider: 'mangabaka',
        externalId: String(d.id),
        kind,
        title: d.title,
        subtitle: some([d.type !== 'manga' && d.type !== 'novel' && d.type, d.authors?.[0]]).join(', ') || null,
        year: d.year,
        coverUrl: mbCover(d.cover, false),
      }))
  },
  async details(id, kind) {
    const base = `https://api.mangabaka.org/v1/series/${enc(id)}`,
      { data: d } = await fetchJson(base),
      related = Object.keys(d.relationships ?? {}).length
        ? await fetchJson(`${base}/related`).then(
            r => r.data ?? {},
            () => ({}),
          )
        : {}
    return {
      provider: 'mangabaka',
      externalId: String(d.id),
      kind,
      title: d.title,
      originalTitle: d.romanized_title ?? d.native_title,
      year: d.year,
      creator: d.authors?.join(', ') || null,
      coverUrl: mbCover(d.cover, true),
      summary: stripHtml(d.description),
      total: Number(d.total_chapters) || null,
      ended: ['completed', 'cancelled'].includes(d.status),
      genres: d.genres ?? [],
      links: [{ label: 'MangaBaka', url: d.canonical_url ?? `https://mangabaka.org/${d.id}` }],
      watch: places(
        (d.links_v2 ?? [])
          .filter((l: any) => l.type === 'webplatform' && ['es', 'en'].includes(l.language))
          .map((l: any) => ({ name: l.name_display ?? l.name, url: l.url })),
      ),
      relations: Object.entries<any[]>(related).flatMap(([role, list]) =>
        list
          .filter(x => x.type !== 'other' && !/porn/.test(x.content_rating ?? ''))
          .map((x): Relation => ({
            provider: 'mangabaka',
            externalId: String(x.id),
            kind: x.type === 'novel' ? 'novel' : 'manga',
            title: x.title,
            year: x.year,
            role: BAKA_ROLE[role] ?? 'related',
          })),
      ),
      also: some([d.source?.kitsu?.id && { provider: 'kitsu-manga', externalId: String(d.source.kitsu.id) }]),
      aliases: some([
        d.native_title,
        d.romanized_title,
        ...Object.values(d.secondary_titles ?? {})
          .flat()
          .map((t: any) => t?.title),
      ]),
    }
  },
}

const openlibrary: Provider = {
  name: 'Open Library',
  kinds: ['book', 'audiobook', 'comic'],
  credit: { text: 'Datos de libros de Open Library', url: 'https://openlibrary.org' },
  async search(q, kind) {
    const r = await fetchJson(
      `https://openlibrary.org/search.json?q=${enc(q)}&limit=12&fields=key,title,author_name,cover_i,first_publish_year`,
    )
    return r.docs.map((d: any) => ({
      provider: 'openlibrary',
      externalId: d.key.split('/').pop(),
      kind,
      title: d.title,
      subtitle: d.author_name?.slice(0, 2).join(', '),
      year: d.first_publish_year,
      coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : null,
    }))
  },
  async details(id, kind) {
    if (!/^OL\d+W$/.test(id)) throw new AppError(422, 'Identificador no válido')
    const r = await fetchJson(
      `https://openlibrary.org/search.json?q=key:/works/${id}&limit=1&fields=key,title,author_name,cover_i,first_publish_year,number_of_pages_median,subject,ebook_access,ia,id_project_gutenberg`,
    )
    const d = r.docs[0]
    if (!d) throw new AppError(404, 'Open Library no tiene ese libro')
    const free = d.ebook_access === 'public' && (d.ia as string[] | undefined)?.find(x => !/0000|^(isbn|bwb)_/.test(x))
    const w = await fetchJson(`https://openlibrary.org/works/${id}.json`).catch(() => ({}))
    return {
      provider: 'openlibrary',
      externalId: id,
      kind,
      title: d.title,
      year: d.first_publish_year,
      creator: d.author_name?.slice(0, 3).join(', '),
      coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : null,
      summary: stripHtml(typeof w.description === 'string' ? w.description : w.description?.value),
      total: kind === 'book' ? d.number_of_pages_median : null,
      genres: (d.subject ?? []).slice(0, 5),
      links: [{ label: 'Open Library', url: `https://openlibrary.org/works/${id}` }],
      // Solo libros de lectura libre. Los escaneos con «0000» en la clave son de préstamo.
      watch: places([
        d.id_project_gutenberg?.[0] && {
          name: 'Project Gutenberg',
          url: `https://www.gutenberg.org/ebooks/${enc(d.id_project_gutenberg[0])}`,
        },
        free && { name: 'Internet Archive', url: `https://archive.org/details/${enc(free)}` },
      ]),
    }
  },
}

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
const wikidata: Provider = {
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

const IMG = 'https://image.tmdb.org/t/p/'
const tm = (path: string, c: Ctx, params = '') => {
  if (!c.tmdbKey) throw new AppError(422, 'Falta la clave de TMDB')
  const bearer = c.tmdbKey.length > 40
  return fetchJson(
    `https://api.themoviedb.org/3/${path}?language=${c.lang === 'es' ? `es-${c.region}` : 'en-US'}${params}${bearer ? '' : `&api_key=${enc(c.tmdbKey)}`}`,
    bearer ? { headers: { authorization: `Bearer ${c.tmdbKey}` } } : {},
  )
}
/** Falla con un mensaje claro si la clave no sirve. */
export const checkTmdb = (c: Ctx) =>
  tm('configuration', c).catch(e => {
    throw e.message.endsWith('401') ? new AppError(422, 'TMDB no reconoce esa clave') : e
  })
const tmdb: Provider = {
  name: 'TMDB',
  kinds: ['movie', 'tv'],
  needsKey: true,
  credit: {
    text: 'This application uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB. Disponibilidad por JustWatch.',
    url: 'https://www.themoviedb.org',
  },
  async search(q, kind, c) {
    return (await tm(`search/${kind}`, c, `&query=${enc(q)}`)).results.slice(0, 12).map((r: any) => ({
      provider: 'tmdb',
      externalId: `${kind}/${r.id}`,
      kind,
      title: r.title ?? r.name,
      subtitle: r.original_title ?? r.original_name,
      year: year(r.release_date ?? r.first_air_date),
      coverUrl: r.poster_path ? `${IMG}w342${r.poster_path}` : null,
    }))
  },
  async details(id, _k, c) {
    const [, kind, n] = /^(movie|tv)\/(\d+)$/.exec(id) ?? []
    if (!n) throw new AppError(422, 'Identificador no válido')
    const d = await tm(`${kind}/${n}`, c, '&append_to_response=external_ids,watch/providers,alternative_titles,credits')
    const units: Unit[] = [],
      seasons = (d.seasons ?? []).map((s: any) => s.season_number)
    for (let i = 0; i < seasons.length; i += 20) {
      const part = seasons.slice(i, i + 20),
        s = await tm(`tv/${n}`, c, `&append_to_response=${part.map((x: number) => `season/${x}`).join(',')}`)
      for (const x of part)
        for (const e of s[`season/${x}`]?.episodes ?? [])
          units.push({
            season: x,
            number: e.episode_number,
            title: e.name,
            runtime: e.runtime,
            airDate: e.air_date || null,
          })
    }
    const w = d['watch/providers']?.results?.[c.region],
      alt = d.alternative_titles?.titles ?? d.alternative_titles?.results ?? [],
      wd = d.external_ids?.wikidata_id
    // TMDB dice qué hay en tu país; Wikidata, la página exacta. Solo se enlaza lo que TMDB confirma.
    const here = places(
        [...(w?.flatrate ?? []), ...(w?.free ?? []), ...(w?.ads ?? [])].map((x: any) => ({ name: x.provider_name })),
      ),
      direct =
        here.length && /^Q\d+$/.test(wd ?? '') ? placesFromClaims(await claimsOf(wd).catch(() => ({})), kind) : [],
      saga = d.belongs_to_collection
        ? ((await tm(`collection/${d.belongs_to_collection.id}`, c).catch(() => null))?.parts ?? [])
        : []
    return {
      provider: 'tmdb',
      externalId: id,
      kind,
      title: d.title ?? d.name,
      originalTitle: d.original_title ?? d.original_name,
      year: year(d.release_date ?? d.first_air_date),
      creator:
        (d.created_by?.length ? d.created_by : d.credits?.crew?.filter((x: any) => x.job === 'Director'))
          ?.map((x: any) => x.name)
          .slice(0, 2)
          .join(', ') || null,
      coverUrl: d.poster_path ? `${IMG}w500${d.poster_path}` : null,
      backdropUrl: d.backdrop_path ? `${IMG}w1280${d.backdrop_path}` : null,
      summary: d.overview || null,
      runtime: d.runtime || d.episode_run_time?.[0] || null,
      ended: kind === 'movie' || ['Ended', 'Canceled'].includes(d.status),
      genres: d.genres?.map((g: any) => g.name),
      watch: places(
        direct.filter(p => here.some(h => h.name === p.name)),
        here,
      ),
      relations: saga
        .filter((x: any) => String(x.id) !== n)
        .map((x: any): Relation => ({
          provider: 'tmdb',
          externalId: `movie/${x.id}`,
          kind: 'movie',
          title: x.title,
          year: year(x.release_date),
          role: (x.release_date || '9999') < (d.release_date || '9999') ? 'before' : 'after',
        })),
      links: some([
        w?.link && { label: 'Opciones para verla', url: w.link },
        { label: 'TMDB', url: `https://www.themoviedb.org/${id}` },
      ]),
      aliases: alt.map((x: any) => x.title),
      units,
      also: some([
        d.external_ids?.imdb_id && { provider: 'imdb', externalId: d.external_ids.imdb_id },
        d.external_ids?.tvdb_id && { provider: 'tvdb', externalId: String(d.external_ids.tvdb_id) },
      ]),
    }
  },
}

const xml = (s: string, tag: string) => {
  const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(s)?.[1]
  return m == null ? null : stripHtml(m.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'))
}
export function parseFeed(body: string) {
  const items = body.split(/<item[\s>]/).slice(1),
    head = body.slice(0, body.search(/<item[\s>]/) >>> 0)
  const title = xml(head, 'title')
  if (!title || !/<rss|<channel/.test(head)) throw new AppError(422, 'Esa dirección no es un podcast')
  const mins = (d: string | null) => {
    if (!d) return null
    const p = d.split(':').map(Number)
    if (p.some(Number.isNaN)) return null
    const s = p.reduce((a, x) => a * 60 + x, 0)
    return Math.round(s / 60) || null
  }
  const units = items
    .map(i => ({
      title: xml(i, 'title'),
      runtime: mins(xml(i, 'itunes:duration')),
      date: Date.parse(xml(i, 'pubDate') ?? ''),
    }))
    .filter(i => i.title)
    .sort((a, b) => (a.date || 0) - (b.date || 0))
    .map((i, n): Unit => ({
      season: 1,
      number: n + 1,
      title: i.title,
      runtime: i.runtime,
      airDate: i.date ? new Date(i.date).toISOString().slice(0, 10) : null,
    }))
  /** Título de cada episodio por la dirección de su audio, sin protocolo ni parámetros. */
  const media: Record<string, string> = {}
  for (const i of items) {
    const url = /<enclosure[^>]*\burl=["']([^"']+)/.exec(i)?.[1],
      name = xml(i, 'title')
    if (url && name)
      media[
        url
          .replace(/&amp;/g, '&')
          .replace(/^https?:\/\//, '')
          .replace(/[?#].*$/, '')
      ] = name
  }
  return {
    media,
    title,
    author: xml(head, 'itunes:author'),
    summary: xml(head, 'description'),
    image:
      /<itunes:image[^>]*href="([^"]+)"/.exec(head)?.[1]?.replace(/&amp;/g, '&') ??
      xml(xml(head, 'image') ?? '', 'url'),
    link: xml(head, 'link'),
    units,
  }
}
const podcast: Provider = {
  name: 'Podcasts',
  kinds: ['podcast'],
  credit: {
    text: 'Búsqueda de podcasts de gpodder.net; episodios del RSS de cada programa',
    url: 'https://gpodder.net',
  },
  async search(q) {
    return (await fetchJson(`https://gpodder.net/search.json?q=${enc(q)}`)).slice(0, 12).map((p: any) => ({
      provider: 'rss',
      externalId: p.url,
      kind: 'podcast',
      title: p.title,
      subtitle: p.author?.replace(/\s*\([^)]*@[^)]*\)/, ''),
      coverUrl: p.logo_url,
    }))
  },
  async details(id) {
    const f = parseFeed((await safeGet(id, { maxBytes: 40e6 })).body.toString('utf8'))
    return {
      provider: 'rss',
      externalId: id,
      kind: 'podcast',
      title: f.title,
      creator: f.author,
      coverUrl: f.image,
      summary: f.summary,
      ended: false,
      total: f.units.length,
      units: f.units,
      links: some([f.link && /^https?:/.test(f.link) && { label: 'Sitio', url: f.link }]),
    }
  },
}

export const youtubeId = (u: string) =>
  /^https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})(?![\w-])/.exec(
    u,
  )?.[1] ?? null
const youtube: Provider = {
  name: 'YouTube',
  kinds: ['video'],
  credit: { text: 'Títulos y miniaturas de YouTube', url: 'https://www.youtube.com' },
  async search(q) {
    const id = youtubeId(q)
    if (!id) return []
    const d = await this.details(id, 'video', { region: 'MX', lang: 'es' })
    return [
      { provider: 'youtube', externalId: id, kind: 'video', title: d.title, subtitle: d.creator, coverUrl: d.coverUrl },
    ]
  },
  async details(id) {
    if (!/^[\w-]{11}$/.test(id)) throw new AppError(422, 'Identificador no válido')
    const url = `https://www.youtube.com/watch?v=${id}`,
      d = await fetchJson(`https://www.youtube.com/oembed?format=json&url=${enc(url)}`)
    return {
      provider: 'youtube',
      externalId: id,
      kind: 'video',
      title: d.title,
      creator: d.author_name,
      coverUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      ended: true,
      watch: [{ name: 'YouTube', url }],
      links: [{ label: 'YouTube', url }],
    }
  },
}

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
