import { createHash } from 'node:crypto'
import { z } from 'zod'
import { capture } from '../library/capture.ts'
import type { DB } from '../core/db.ts'
import { AppError } from '../core/errors.ts'
import type { Service } from './index.ts'
import { safeGet } from '../core/net.ts'
import { parseFeed } from '../sources/providers/podcast.ts'
import { basic } from './kodi.ts'
import { Server, lan } from './lan.ts'

type Config = { url: string; user: string; key: string }
type Play = { podcast: string; episode: string; at: string; minutes: number; device: string | null }
/** `seen` es lo que trajo la última lectura: se relee un poco, y si lo borraste del diario no debe volver. */
type Cursor = { since: number; left: Play[]; seen?: string[] }
/**
 * La especificación filtra por cuándo se subió, pero oPodSync filtra por cuándo se oyó: lo que el teléfono
 * entrega días después no saldría. Se releen 14 días, en segundos.
 */
const LATE = 14 * 86400
const id = (p: Play) =>
  createHash('sha1')
    .update(`${mediaKey(p.episode)}@${p.at}`)
    .digest('base64url')
    .slice(0, 12)
/** Cuánto se insiste con un programa cuyo RSS no responde. */
const RETRY = 14 * 864e5
const connect = (c: Config) => {
  const get = lan('GPodder', c.url, basic(c))
  return (since: number) => get(`/api/2/episodes/${encodeURIComponent(c.user)}.json?since=${since}`)
}
/** La misma dirección con otro protocolo o con parámetros de medición es el mismo archivo. */
export const mediaKey = (u: string) => u.replace(/^https?:\/\//, '').replace(/[?#].*$/, '')

/** Los episodios terminados. Las apps mandan un aviso en cada pausa: solo cuenta el que llega al final. */
export const finished = (actions: any[]): Play[] =>
  actions
    .filter(a => a.action?.toLowerCase() === 'play' && a.total > 0 && a.position >= a.total * 0.9)
    .filter(a => a.podcast && a.episode)
    .map(a => {
      const t = String(a.timestamp ?? ''),
        // Viene en UTC, casi siempre sin decirlo.
        ms = Date.parse(/Z|[+-]\d\d:?\d\d$/.test(t) ? t : `${t}Z`)
      return {
        podcast: String(a.podcast),
        episode: String(a.episode),
        at: new Date(Number.isNaN(ms) ? Date.now() : ms).toISOString(),
        minutes: Math.max(1, Math.round(a.total / 60)),
        device: a.device ? String(a.device).slice(0, 80) : null,
      }
    })

export function record(db: DB, user: number, url: string, feed: ReturnType<typeof parseFeed>, plays: Play[]) {
  for (const p of plays.sort((a, b) => a.at.localeCompare(b.at)))
    capture(db, user, {
      kind: 'podcast',
      title: feed.title,
      creator: feed.author,
      label: feed.media[mediaKey(p.episode)] ?? decodeURIComponent(mediaKey(p.episode).split('/').at(-1)!),
      at: p.at,
      minutes: p.minutes,
      device: p.device,
      platform: 'Podcasts',
      source: 'gpodder',
      sure: true,
      externalIds: [{ provider: 'rss', externalId: url }],
      dedupeKey: `gpodder:${mediaKey(p.episode)}`,
    })
}

/** AntennaPod, gPodder y otras apps guardan su avance en un servidor con esta API: oPodSync, gpodder.net y similares. */
export const gpodder: Service<Config> = {
  config: z.object({
    url: Server,
    user: z.string().trim().min(1).max(100),
    key: z.string().min(1).max(200),
  }),
  secret: ['key'],
  local: true,
  async check(c) {
    const r = await connect(c)(Math.floor(Date.now() / 1000))
    if (!Array.isArray(r?.actions)) throw new AppError(422, 'Esa dirección no es de GPodder')
    return `${c.user} en ${new URL(c.url).host}`
  },
  async sync({ db, user, config, cursor, save }) {
    const { since, left, seen = [] } = JSON.parse(cursor || '{"since":0,"left":[]}') as Cursor,
      r = await connect(config)(Math.max(0, since - LATE)),
      done = finished(r?.actions ?? []),
      byShow = new Map<string, Play[]>()
    for (const p of [...left, ...done.filter(p => !seen.includes(id(p)))])
      byShow.set(p.podcast, [...(byShow.get(p.podcast) ?? []), p])
    const later: Play[] = []
    for (const [url, plays] of byShow) {
      // La API solo da direcciones: el nombre del programa y del episodio están en su RSS.
      let feed: ReturnType<typeof parseFeed>
      try {
        feed = parseFeed((await safeGet(url, { maxBytes: 40e6 })).body.toString('utf8'))
      } catch {
        later.push(...plays.filter(p => Date.now() - Date.parse(p.at) < RETRY))
        continue
      }
      record(db, user, url, feed, plays)
    }
    if (Number.isFinite(r?.timestamp))
      save(JSON.stringify({ since: r.timestamp, left: later.slice(-500), seen: done.map(id) }))
  },
}
