import { fetchJson } from '../../core/net.ts'
import { stripHtml } from '../../core/text.ts'
import { places } from '../places.ts'
import type { Relation } from '../../library/groups.ts'
import { type Provider, some, enc } from './common.ts'

const mbCover = (c: any, big: boolean) => (big ? c?.x350?.x2 : c?.x250?.x1) ?? c?.raw?.url ?? null

const BAKA_ROLE: Record<string, Relation['role']> = {
  prequel: 'before',
  sequel: 'after',
  source: 'adaptation',
  adaptation: 'adaptation',
}

export const mangabaka: Provider = {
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
