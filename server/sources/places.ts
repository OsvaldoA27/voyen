import { norm } from '../core/text.ts'

/** Un lugar donde ver, leer o jugar la obra. Sin `url` la fuente solo dijo el nombre. */
export type Place = { name: string; url?: string }

// Mismo servicio, muchos nombres: así coinciden lo que dice la fuente y lo que tú anotas.
const SERVICES: { name: string; is: RegExp; host?: RegExp; search?: string }[] = [
  { name: 'Netflix', is: /netflix/i, host: /(^|\.)netflix\.com$/, search: 'https://www.netflix.com/search?q=' },
  {
    name: 'Prime Video',
    is: /prime ?video|amazon/i,
    host: /(^|\.)(primevideo\.com|amazon\.[a-z.]+)$/,
    search: 'https://www.primevideo.com/search?phrase=',
  },
  { name: 'Disney+', is: /disney ?(\+|plus)/i, host: /(^|\.)disneyplus\.com$/ },
  { name: 'Apple TV', is: /apple ?tv/i, host: /^tv\.apple\.com$/, search: 'https://tv.apple.com/search?term=' },
  { name: 'HBO Max', is: /^(hbo ?)?max$/i, host: /(^|\.)(hbomax|max)\.com$/ },
  {
    name: 'Crunchyroll',
    is: /crunchyroll/i,
    host: /(^|\.)crunchyroll\.com$/,
    search: 'https://www.crunchyroll.com/search?q=',
  },
  {
    name: 'YouTube',
    is: /youtube/i,
    host: /(^|\.)(youtube\.com|youtu\.be)$/,
    search: 'https://www.youtube.com/results?search_query=',
  },
  { name: 'Hulu', is: /^hulu$/i, host: /(^|\.)hulu\.com$/ },
  { name: 'Paramount+', is: /paramount ?(\+|plus)/i, host: /(^|\.)paramountplus\.com$/ },
  { name: 'Peacock', is: /peacock/i, host: /(^|\.)peacocktv\.com$/ },
  { name: 'ViX', is: /^vix/i, host: /(^|\.)vix\.com$/ },
  { name: 'MUBI', is: /mubi/i, host: /(^|\.)mubi\.com$/ },
]
// Cerraron: sus enlaces siguen en las fuentes, pero ya no llevan a nada.
const GONE = /funimation|vrv|animelab|wakanim|contv|tubi ?anime/i

export const placeName = (name: string) => SERVICES.find(s => s.is.test(name.trim()))?.name ?? name.trim()
export const placeOf = (url: string | null | undefined): Place | null => {
  if (!url || !URL.canParse(url) || !/^https?:/.test(url)) return null
  const s = SERVICES.find(s => s.host?.test(new URL(url).hostname))
  return s ? { name: s.name, url } : null
}
/** Junta listas de varias fuentes: un renglón por servicio, y gana el que trae enlace. */
export function places(...lists: (Place | null | undefined | false)[][]): Place[] {
  const out = new Map<string, Place>()
  for (const p of lists.flat()) {
    if (!p || !p.name.trim() || GONE.test(p.name)) continue
    const name = placeName(p.name),
      k = norm(name) || name,
      url = p.url && /^https?:\/\//i.test(p.url) && URL.canParse(p.url) ? p.url : undefined
    if (!out.get(k)?.url) out.set(k, url ? { name, url } : (out.get(k) ?? { name }))
  }
  return [...out.values()]
}
/** Búsqueda del título dentro del servicio, cuando nadie da su página exacta. */
export const searchIn = (name: string, title: string) => {
  const s = SERVICES.find(s => s.is.test(name))?.search
  return s ? s + encodeURIComponent(title) : undefined
}

// Identificadores públicos de Wikidata: llevan a la ficha exacta en cada servicio.
const CLAIMS: [kinds: string, prop: string, name: string, url: string][] = [
  ['movie tv', 'P1874', 'Netflix', 'https://www.netflix.com/title/'],
  ['movie', 'P7595', 'Disney+', 'https://www.disneyplus.com/movies/wd/'],
  ['tv', 'P7596', 'Disney+', 'https://www.disneyplus.com/series/wp/'],
  ['movie tv', 'P14440', 'Prime Video', 'https://www.primevideo.com/detail/'],
  ['movie tv', 'P8055', 'Prime Video', 'https://www.amazon.com/gp/video/detail/'],
  ['movie', 'P9586', 'Apple TV', 'https://tv.apple.com/movie/'],
  ['tv', 'P9751', 'Apple TV', 'https://tv.apple.com/show/'],
  ['movie', 'P7299', 'MUBI', 'https://mubi.com/films/'],
  ['game', 'P1733', 'Steam', 'https://store.steampowered.com/app/'],
  ['game', 'P2725', 'GOG', 'https://www.gog.com/'],
  ['game', 'P6278', 'Epic Games', 'https://store.epicgames.com/p/'],
  ['game', 'P12332', 'PlayStation', 'https://store.playstation.com/concept/'],
  ['game', 'P8084', 'Nintendo', 'https://www.nintendo.com/us/store/products/'],
]
export const placesFromClaims = (claims: Record<string, any[]> | undefined, kind: string): Place[] =>
  CLAIMS.filter(([k, p]) => k.split(' ').includes(kind) && claims?.[p]).flatMap(([, p, name, url]) => {
    const all = claims![p].filter(c => c.rank !== 'deprecated'),
      v = (all.find(c => c.rank === 'preferred') ?? all[0])?.mainsnak?.datavalue?.value
    return typeof v === 'string' && /^[\w./-]+$/.test(v) ? [{ name, url: url + v }] : []
  })

/** A dónde te lleva el botón: donde te quedaste, luego donde la ves siempre, luego el primer enlace directo. */
export function bestOpen(list: Place[], o: { resume?: string | null; last?: string | null; title: string }) {
  if (o.resume) return { name: null, url: o.resume }
  if (o.last) {
    const name = placeName(o.last),
      url = list.find(p => norm(p.name) === norm(name))?.url ?? searchIn(name, o.title)
    if (url) return { name, url }
  }
  const p = list.find(p => p.url)
  return p ? { name: p.name, url: p.url! } : null
}

/** Dónde se puede abrir la obra. Primero donde la vienes viendo, aunque la fuente no la liste ahí. */
export function openIn(list: Place[], o: { last?: string | null; title: string }) {
  const mine = o.last ? placeName(o.last) : null,
    all = mine && !list.some(p => norm(p.name) === norm(mine)) ? [{ name: mine }, ...list] : list,
    isMine = (p: Place) => +(!!mine && norm(p.name) === norm(mine))
  return all
    .map((p: Place) => ({ name: p.name, url: p.url ?? searchIn(p.name, o.title) ?? '', search: !p.url }))
    .filter(p => p.url)
    .sort((a, b) => isMine(b) - isMine(a))
}
