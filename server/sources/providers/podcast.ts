import type { Unit } from '../../library/works.ts'
import { AppError } from '../../core/errors.ts'
import { fetchJson, safeGet } from '../../core/net.ts'
import { stripHtml } from '../../core/text.ts'
import { type Provider, some, enc } from './common.ts'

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
