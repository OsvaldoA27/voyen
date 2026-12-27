import type { Unit } from '../../library/works.ts'
import { AppError } from '../../core/errors.ts'
import { fetchJson, hosted, safeGet } from '../../core/net.ts'
import { stripHtml } from '../../core/text.ts'
import { type Provider, some, enc } from './common.ts'

// El RSS lo escribe cualquiera y puede pesar megas. Se busca con `indexOf`, que avanza una vez por el texto: una
// expresión regular vuelve atrás por cada etiqueta sin cerrar y puede detener el proceso.
/** Dónde abre la primera etiqueta con ese nombre: sus atributos y la posición de lo que sigue. */
function openTag(s: string, tag: string) {
  for (let i = s.indexOf(`<${tag}`); i >= 0; i = s.indexOf(`<${tag}`, i + 1)) {
    const from = i + tag.length + 1
    if (!/[\s/>]/.test(s[from] ?? '')) continue
    const end = s.indexOf('>', from)
    return end < 0 ? null : { attrs: s.slice(from, Math.min(end, from + 4000)), end: end + 1 }
  }
  return null
}
const xml = (s: string, tag: string) => {
  const o = openTag(s, tag),
    close = o ? s.indexOf(`</${tag}>`, o.end) : -1
  return close < 0 ? null : stripHtml(s.slice(o!.end, close).replaceAll('<![CDATA[', '').replaceAll(']]>', ''))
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
    const url = /\burl=["']([^"']+)/.exec(openTag(i, 'enclosure')?.attrs ?? '')?.[1],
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
      /\bhref="([^"]+)"/.exec(openTag(head, 'itunes:image')?.attrs ?? '')?.[1]?.replace(/&amp;/g, '&') ??
      xml(xml(head, 'image') ?? '', 'url'),
    link: xml(head, 'link'),
    units,
  }
}

export const podcast: Provider = {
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
    const f = parseFeed((await safeGet(id, { maxBytes: hosted() ? 15e6 : 40e6 })).body.toString('utf8'))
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
