import type { Unit } from '../../library/works.ts'
import { fetchJson } from '../../core/net.ts'
import { stripHtml } from '../../core/text.ts'
import { placeOf, places } from '../places.ts'
import { type Provider, year, some, placesByImdb, enc } from './common.ts'

export const tvmaze: Provider = {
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
