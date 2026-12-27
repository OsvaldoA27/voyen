import { z } from 'zod'
import { capture } from '../library/capture.ts'
import type { DB } from '../core/db.ts'
import { AppError } from '../core/errors.ts'
import { tzOf } from '../library/library.ts'
import type { Service } from './index.ts'
import { zoned } from '../core/text.ts'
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

// Volver a abrirlo cambia la fecha, no la cuenta: solo terminarlo otra vez es verlo otra vez.
const keyOf = (v: any) => `kodi:${v.episodeid != null ? `e${v.episodeid}` : `m${v.movieid}`}:${v.playcount}`
/** Otra app, como el complemento de Trakt, puede marcar vistas de días atrás. */
const LATE = 14 * 864e5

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
    dedupeKey: keyOf(v),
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
    // Se recuerda lo leído de esos días: si lo borraste del diario, no debe volver.
    const { top, known } = JSON.parse(cursor || '{"top":"","known":[]}') as { top: string; known: string[] },
      from =
        top && new Date(Date.parse(`${top.replace(' ', 'T')}Z`) - LATE).toISOString().slice(0, 19).replace('T', ' '),
      call = connect(config),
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
        seen.push(...l.filter(v => v.playcount > 0 && v.lastplayed > from))
        // De lo más nuevo a lo más viejo; lo nunca abierto viene al final, sin fecha.
        if (l.length < PAGE || !(l.at(-1).lastplayed > from)) break
      }
    const keys = seen.map(keyOf),
      fresh = seen.filter(v => !known.includes(keyOf(v)))
    if (!fresh.length) return
    const shows = new Map<number, any>()
    if (fresh.some(v => v.episodeid != null))
      for (const s of (await call('VideoLibrary.GetTVShows', { properties: ['uniqueid'] }))?.tvshows ?? [])
        shows.set(s.tvshowid, s.uniqueid)
    // Marcar una temporada entera deja la misma hora en todos: por número para acabar en el último.
    fresh.sort(
      (a, b) =>
        a.lastplayed.localeCompare(b.lastplayed) ||
        (a.season ?? 0) - (b.season ?? 0) ||
        (a.episode ?? 0) - (b.episode ?? 0),
    )
    for (const v of fresh)
      if (v.showtitle || (v.episodeid == null && v.title)) putVideo(db, user, v, shows.get(v.tvshowid))
    save(JSON.stringify({ top: [top, fresh.at(-1).lastplayed].sort().at(-1), known: keys }))
  },
}
