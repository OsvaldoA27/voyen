import { z } from 'zod'
import { capture } from '../library/capture.ts'
import type { DB } from '../core/db.ts'
import { AppError } from '../core/errors.ts'
import type { Service } from './index.ts'
import { Server, lan } from './lan.ts'

type Config = { url: string; key: string }
const PAGE = 100
/** Una sesión sigue creciendo mientras suena. Se anota cuando lleva este rato quieta. */
const QUIET = 10 * 60e3
/** El teléfono puede entregar días después lo que oíste sin conexión, con su fecha original. */
const LATE = 14 * 864e5
const connect = (c: Config) => lan('Audiobookshelf', c.url, { authorization: `Bearer ${c.key}` })
const minutes = (s: number) => Math.max(1, Math.round(s / 60))
const base = { platform: 'Audiobookshelf', source: 'audiobookshelf', sure: true }

/** Un libro que no se puede anotar no debe detener a los demás. */
function one(put: () => unknown) {
  try {
    put()
  } catch (e) {
    if (!(e instanceof AppError)) throw e
    console.warn('Audiobookshelf:', e.message)
  }
}
/** Una sesión de escucha. De un audiolibro anota en qué minuto quedó; de un podcast, el episodio cuando se terminó. */
export function putSession(db: DB, user: number, s: any) {
  const m = s.mediaMetadata ?? {},
    title = m.title || s.displayTitle,
    at = new Date(s.updatedAt).toISOString(),
    externalIds = [{ provider: 'audiobookshelf', externalId: String(s.libraryItemId) }]
  if (!title || !(s.duration > 0)) return
  if (s.mediaType === 'podcast') {
    if (s.currentTime < s.duration * 0.9) return
    capture(db, user, {
      ...base,
      externalIds,
      kind: 'podcast',
      title,
      creator: m.author ?? null,
      label: s.displayTitle,
      at,
      minutes: minutes(s.duration),
      dedupeKey: `abs:${s.episodeId}`,
    })
    return
  }
  // Menos de un minuto es haber abierto el libro, no oírlo.
  if (s.timeListening < 60) return
  const total = Math.ceil(s.duration / 60)
  capture(db, user, {
    ...base,
    externalIds,
    kind: 'audiobook',
    title,
    creator: s.displayAuthor || null,
    total,
    number: Math.min(total, minutes(s.currentTime)),
    at,
    minutes: minutes(s.timeListening),
    device: s.deviceInfo?.deviceName || null,
    dedupeKey: `abs:${s.id}`,
  })
}

export const audiobookshelf: Service<Config> = {
  config: z.object({ url: Server, key: z.string().trim().min(10).max(2000) }),
  secret: ['key'],
  local: true,
  async check(c) {
    const me = await connect(c)('/api/me')
    if (!Array.isArray(me?.mediaProgress)) throw new AppError(422, 'Esa dirección no es de Audiobookshelf')
    return `${me.username} en ${new URL(c.url).host}`
  },
  cover: (c, id) => connect(c).bytes(`/api/items/${encodeURIComponent(id)}/cover`),
  async sync({ db, user, config, cursor, save }) {
    const get = connect(config),
      // Se recuerdan las sesiones ya leídas: si borraste una del diario, no debe volver.
      { top, seen: old } = JSON.parse(cursor || '{"top":0,"seen":[]}') as { top: number; seen: [string, number][] },
      known = new Set(old.map(x => x[0])),
      since = top - LATE,
      until = Date.now() - QUIET,
      found: any[] = []
    // Vienen de la más nueva a la más vieja: se junta lo que falta y se anota en orden.
    for (let page = 0; page < 200; page++) {
      const { sessions = [] } = await get(`/api/me/listening-sessions?itemsPerPage=${PAGE}&page=${page}`)
      found.push(...sessions.filter((s: any) => s.updatedAt > since && s.updatedAt <= until && !known.has(s.id)))
      if (sessions.length < PAGE || sessions.at(-1).updatedAt <= since) break
    }
    for (const s of found.sort((a, b) => a.updatedAt - b.updatedAt)) one(() => putSession(db, user, s))
    if (found.length) {
      const last = Math.max(top, found.at(-1).updatedAt)
      save(
        JSON.stringify({
          top: last,
          seen: [...old, ...found.map(s => [s.id, s.updatedAt])].filter(x => x[1] > last - LATE),
        }),
      )
    }

    // "Marcar como terminado" no deja sesión, y al terminar de oír faltan los últimos segundos.
    for (const p of (await get('/api/me')).mediaProgress) {
      if (!p.isFinished || p.episodeId || p.mediaItemType === 'podcastEpisode' || !(p.duration > 0)) continue
      const total = Math.ceil(p.duration / 60),
        dedupeKey = `abs:fin:${p.libraryItemId}:${p.finishedAt}`
      const seen = db.get(
        `select 1 from events where user_id=?1 and dedupe_key=?2
        union all select 1 from external_ids x join entries e on e.work_id=x.work_id and e.user_id=?1
          where x.provider='audiobookshelf' and x.external_id=?3 and e.status='done'`,
        user,
        dedupeKey,
        p.libraryItemId,
      )
      if (seen) continue
      const { media } = await get(`/api/items/${encodeURIComponent(p.libraryItemId)}`)
      if (!media?.metadata?.title) continue
      one(() =>
        capture(db, user, {
          ...base,
          externalIds: [{ provider: 'audiobookshelf', externalId: p.libraryItemId }],
          kind: 'audiobook',
          title: media.metadata.title,
          creator: media.metadata.authorName || null,
          total,
          number: total,
          at: new Date(p.finishedAt ?? p.lastUpdate).toISOString(),
          // Se sabe que lo terminó, no cuánto tiempo pasó oyéndolo.
          minutes: 0,
          dedupeKey,
        }),
      )
    }
  },
}
