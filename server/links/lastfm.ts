import { z } from 'zod'
import { AppError } from '../core/errors.ts'
import type { Service } from './index.ts'
import { type Listen, addListens } from '../library/music.ts'
import { fetchJson } from '../core/net.ts'
import { recentCursor } from './recent.ts'

type Config = { user: string; key: string }
const PAGE = 200
/** La imagen que Last.fm manda cuando no tiene portada. */
const BLANK = '2a96cbd8b46e442fc41c2b86b821562f'

async function tracks({ user, key }: Config, page: number, range: Record<string, string> = {}) {
  const q = new URLSearchParams({
    method: 'user.getrecenttracks',
    format: 'json',
    user,
    api_key: key,
    limit: String(PAGE),
    page: String(page),
    ...range,
  })
  let r: any
  try {
    r = await fetchJson(`https://ws.audioscrobbler.com/2.0/?${q}`)
  } catch (e) {
    if (e instanceof AppError && e.status === 404) throw new AppError(422, 'Last.fm no conoce a ese usuario')
    if (e instanceof AppError && / (400|403)$/.test(e.message))
      throw new AppError(422, 'Last.fm no aceptó la clave, o ese historial es privado')
    throw e
  }
  const t = r?.recenttracks
  return {
    pages: Number(t?.['@attr']?.totalPages) || 0,
    // Con un solo resultado manda un objeto y no una lista.
    items: ([] as any[]).concat(t?.track ?? []),
  }
}
export function fromTrack(x: any): Listen | null {
  // Lo que suena en este momento viene sin fecha.
  const uts = Number(x?.date?.uts)
  if (!uts || !x.name) return null
  const img = ([] as any[]).concat(x.image ?? []).at(-1)?.['#text']
  return {
    at: new Date(uts * 1000).toISOString(),
    title: String(x.name),
    artist: String(x.artist?.['#text'] ?? x.artist?.name ?? ''),
    album: x.album?.['#text'] || null,
    coverUrl: img && !img.includes(BLANK) ? img : null,
  }
}
export const lastfm: Service<Config> = {
  config: z.object({
    user: z.string().trim().min(1).max(100),
    key: z
      .string()
      .trim()
      .regex(/^[a-f0-9]{32}$/i, 'Clave no válida'),
  }),
  secret: ['key'],
  async check(c) {
    await tracks(c, 1)
    return c.user
  },
  async sync({ db, user, config, cursor, save }) {
    // De lo más viejo a lo más nuevo: si se corta, la siguiente vuelta sigue desde ahí.
    const c = recentCursor(cursor),
      // Con final fijo, lo que suene mientras tanto no recorre las páginas.
      range = { ...(c.from && { from: String(c.from) }), to: String(Math.floor(Date.now() / 1000)) },
      { pages } = await tracks(config, 1, range)
    for (let p = pages, i = 0; p >= 1 && i < 50; p--, i++) {
      const l = (await tracks(config, p, range)).items.map(fromTrack).filter(x => x !== null),
        uts = (x: Listen) => Date.parse(x.at) / 1000
      save(cursor)
      addListens(
        db,
        user,
        l.filter(x => c.fresh(uts(x))),
        'lastfm',
      )
      if (l.length) save((cursor = c.add(l.map(uts))))
    }
  },
}
