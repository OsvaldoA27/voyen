import { fetchJson } from '../../core/net.ts'
import { places } from '../places.ts'
import type { Relation } from '../../library/groups.ts'
import { type Provider, year, some, enc } from './common.ts'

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

export const kitsu: Provider = {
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
