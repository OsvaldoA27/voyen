import { z } from 'zod'
import { AppError } from '../core/errors.ts'
import type { Service } from './index.ts'
import { type Listen, addListens } from '../library/music.ts'
import { fetchJson } from '../core/net.ts'
import { recentCursor } from './recent.ts'

const API = 'https://api.listenbrainz.org/1'
const PAGE = 1000,
  /** La primera vez, hasta diez mil. Su documentación pide usar la exportación para el historial completo. */
  FIRST = 10

/** La misma forma sirve para lo que se lee de ListenBrainz y para lo que mandan las apps compatibles. */
export function fromListen(x: any): Listen | null {
  const m = x?.track_metadata,
    i = m?.additional_info ?? {},
    map = m?.mbid_mapping
  if (typeof m?.track_name !== 'string' || typeof m?.artist_name !== 'string') return null
  const secs = Number(i.duration_ms) / 1000 || Number(i.duration) || null
  return {
    at: x.listened_at > 0 && x.listened_at < 1e11 ? new Date(x.listened_at * 1000).toISOString() : '',
    title: m.track_name,
    artist: m.artist_name,
    album: typeof m.release_name === 'string' ? m.release_name : null,
    seconds: secs && secs > 0 ? secs : null,
    coverUrl:
      map?.caa_id && /^[\w-]+$/.test(map.caa_release_mbid ?? '')
        ? `https://coverartarchive.org/release/${map.caa_release_mbid}/${Number(map.caa_id)}-500.jpg`
        : null,
  }
}
const page = async (user: string, q: string): Promise<any[]> =>
  (await fetchJson(`${API}/user/${encodeURIComponent(user)}/listens?count=${PAGE}${q}`)).payload?.listens ?? []

export const listenbrainz: Service<{ user: string }> = {
  config: z.object({ user: z.string().trim().min(1).max(100) }),
  async check({ user }) {
    try {
      await fetchJson(`${API}/user/${encodeURIComponent(user)}/listens?count=1`)
    } catch (e) {
      throw e instanceof AppError && e.status === 404 ? new AppError(422, 'ListenBrainz no conoce a ese usuario') : e
    }
    return user
  },
  async sync({ db, user, config, cursor, save }) {
    const c = recentCursor(cursor),
      at = (x: any) => Number(x.listened_at) || 0
    const put = (l: any[]) => {
      save(cursor)
      addListens(
        db,
        user,
        l
          .filter(x => c.fresh(at(x)))
          .map(fromListen)
          .filter(x => x !== null),
        'listenbrainz',
      )
      return c.add(l.map(at))
    }
    if (!cursor) {
      let max = '',
        done = ''
      for (let i = 0; i < FIRST; i++) {
        const l = await page(config.user, max)
        if (!l.length) break
        done = put(l)
        max = `&max_ts=${Math.min(...l.map(at))}`
        if (l.length < PAGE) break
      }
      // Van de lo nuevo a lo viejo: guardar antes daría por leído lo que falta.
      if (done) save(done)
      return
    }
    for (let i = 0, from = c.from; i < 20; i++) {
      const l = await page(config.user, `&min_ts=${from}`)
      if (!l.length) return
      save((cursor = put(l)))
      from = Math.max(...l.map(at))
      if (l.length < PAGE) return
    }
  },
}
