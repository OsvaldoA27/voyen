import { z } from 'zod'
import { capture } from '../capture.ts'
import type { DB } from '../db.ts'
import { AppError } from '../errors.ts'
import { tzOf } from '../library.ts'
import type { Service } from '../links.ts'
import { zoned } from '../text.ts'
import { Server, lan } from './lan.ts'

type Config = { url: string; user: string; key: string }
const PAGE = 200
export const basic = (c: Config) => ({
  authorization: `Basic ${Buffer.from(`${c.user}:${c.key}`).toString('base64')}`,
})
const connect = (c: Config) => {
  const post = lan('Kodi', c.url, basic(c))
  return async (method: string, params: object = {}) => {
    const r = await post('/jsonrpc', { jsonrpc: '2.0', id: 1, method, params })
    if (r?.jsonrpc !== '2.0') throw new AppError(422, 'Esa dirección no es de Kodi')
    if (r.error) throw new AppError(422, `Kodi respondió: ${String(r.error.message).slice(0, 100)}`)
    return r.result
  }
}
const ids = (u: any, kind: 'tv' | 'movie') =>
  [
    ['tmdb', u?.tmdb && `${kind}/${u.tmdb}`],
    ['imdb', u?.imdb],
  ]
    .filter(x => x[1])
    .map(([provider, externalId]) => ({ provider: provider!, externalId: String(externalId) }))

/** Una película o un episodio visto. `show` son los identificadores de su serie. */
export function putVideo(db: DB, user: number, v: any, show?: any) {
  const ep = v.episodeid != null
  capture(db, user, {
    kind: ep ? 'tv' : 'movie',
    title: ep ? v.showtitle : v.title,
    year: ep ? null : v.year || null,
    season: ep ? v.season : null,
    number: ep ? v.episode : null,
    label: ep ? v.title : null,
    minutes: v.runtime ? Math.round(v.runtime / 60) : null,
    at: zoned(v.lastplayed, tzOf(db, user)),
    platform: 'Kodi',
    source: 'kodi',
    sure: true,
    externalIds: ids(ep ? show : v.uniqueid, ep ? 'tv' : 'movie'),
    // Volver a abrirlo cambia la fecha, no la cuenta: solo terminarlo otra vez es verlo otra vez.
    dedupeKey: `kodi:${ep ? `e${v.episodeid}` : `m${v.movieid}`}:${v.playcount}`,
  })
}

/** Kodi guarda la hora local de su equipo, "2026-12-01 21:30:00": se entiende en la zona de quien lo conecta. */
export const kodi: Service<Config> = {
  config: z.object({
    url: Server,
    user: z.string().trim().min(1).max(100),
    key: z.string().min(1).max(200),
  }),
  secret: ['key'],
  local: true,
  async check(c) {
    if (!(await connect(c)('JSONRPC.Version'))?.version) throw new AppError(422, 'Esa dirección no es de Kodi')
    return new URL(c.url).host
  },
  async sync({ db, user, config, cursor, save }) {
    const call = connect(config),
      seen: any[] = []
    for (const [method, list, properties] of [
      ['VideoLibrary.GetEpisodes', 'episodes', ['title', 'showtitle', 'season', 'episode', 'tvshowid']],
      ['VideoLibrary.GetMovies', 'movies', ['title', 'year', 'uniqueid']],
    ] as const)
      for (let start = 0; start < 100_000; start += PAGE) {
        const r = await call(method, {
          properties: [...properties, 'playcount', 'lastplayed', 'runtime'],
          limits: { start, end: start + PAGE },
          sort: { method: 'lastplayed', order: 'descending' },
        })
        const l: any[] = r?.[list] ?? []
        seen.push(...l.filter(v => v.playcount > 0 && v.lastplayed > cursor))
        // De lo más nuevo a lo más viejo; lo nunca abierto viene al final, sin fecha.
        if (l.length < PAGE || !(l.at(-1).lastplayed > cursor)) break
      }
    if (!seen.length) return
    const shows = new Map<number, any>()
    if (seen.some(v => v.episodeid != null))
      for (const s of (await call('VideoLibrary.GetTVShows', { properties: ['uniqueid'] }))?.tvshows ?? [])
        shows.set(s.tvshowid, s.uniqueid)
    // Marcar una temporada entera deja la misma hora en todos: por número para acabar en el último.
    seen.sort(
      (a, b) =>
        a.lastplayed.localeCompare(b.lastplayed) ||
        (a.season ?? 0) - (b.season ?? 0) ||
        (a.episode ?? 0) - (b.episode ?? 0),
    )
    for (const v of seen)
      if (v.showtitle || (v.episodeid == null && v.title)) putVideo(db, user, v, shows.get(v.tvshowid))
    save(seen.at(-1).lastplayed)
  },
}
