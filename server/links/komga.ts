import { z } from 'zod'
import { capture, findExact } from '../library/capture.ts'
import type { DB } from '../core/db.ts'
import { AppError } from '../core/errors.ts'
import { entryRow } from '../library/library.ts'
import type { Service } from './index.ts'
import { Server, lan } from './lan.ts'

type Config = { url: string; key: string }
const PAGE = 200
const connect = (c: Config) => lan('Komga', c.url, { 'x-api-key': c.key })

/** "Berserk v03" es un tomo; "Berserk 003" o "Berserk v03 c021" no. */
export const isVolume = (name: string) =>
  /(?:^|[\s_([-])(?:v|vol|volume|tomo|tome|band)[\s._-]*\d+/i.test(name) &&
  !/(?:^|[\s_([-])(?:c|ch|chapter|cap|capítulo)[\s._-]*\d+/i.test(name)

/** Un cómic leído completo. */
export function putBook(db: DB, user: number, b: any, series: any) {
  const title = series?.metadata?.title || b.seriesTitle || b.metadata?.title || b.name,
    single = !!b.oneshot,
    volume = !single && isVolume(b.name),
    // De derecha a izquierda es manga, y hacia abajo, webtoon.
    manga = ['RIGHT_TO_LEFT', 'WEBTOON'].includes(series?.metadata?.readingDirection),
    n = single ? 1 : b.metadata?.numberSort,
    // Voyen cuenta el manga por capítulos. Si solo se conoce el tomo, se lleva como cómic, por número.
    c = {
      kind: manga && !volume ? 'manga' : 'comic',
      title,
      number: Number.isFinite(n) ? n : null,
      externalIds: [{ provider: 'komga', externalId: String(b.seriesId) }],
    }
  // Ya lo seguías como manga: el tomo 3 no es el capítulo 3, así que se anota sin mover tu avance.
  const ids = volume ? findExact(db, user, c) : [],
    counted = ids.some(id => entryRow(db, user, id).kind === 'manga')
  capture(db, user, {
    ...c,
    number: counted ? null : c.number,
    label: counted ? `Tomo ${n}` : b.metadata?.title && b.metadata.title !== b.name ? b.metadata.title : null,
    creator: b.metadata?.authors?.find((a: any) => a.role === 'writer')?.name ?? null,
    total: single ? 1 : (series?.metadata?.totalBookCount ?? null),
    at: b.readProgress.readDate,
    platform: 'Komga',
    device: b.readProgress.deviceName || null,
    source: 'komga',
    sure: true,
    dedupeKey: `komga:${b.id}:${b.readProgress.readDate.slice(0, 10)}`,
  })
}

export const komga: Service<Config> = {
  config: z.object({ url: Server, key: z.string().trim().min(10).max(200) }),
  secret: ['key'],
  local: true,
  async check(c) {
    const me = await connect(c)('/api/v2/users/me')
    if (!me?.email) throw new AppError(422, 'Esa dirección no es de Komga')
    return `${me.email.split('@')[0]} en ${new URL(c.url).host}`
  },
  cover: (c, id) => connect(c).bytes(`/api/v1/series/${encodeURIComponent(id)}/thumbnail`),
  async sync({ db, user, config, cursor, save }) {
    const get = connect(config),
      read: any[] = []
    for (let page = 0; page < 500; page++) {
      const r = await get(`/api/v1/books/list?size=${PAGE}&page=${page}&sort=readProgress.lastModified,desc`, {
        condition: { readStatus: { operator: 'is', value: 'READ' } },
      })
      const l: any[] = r.content ?? []
      read.push(...l.filter(b => b.readProgress?.completed && b.readProgress.lastModified > cursor))
      if (r.last !== false || l.at(-1)?.readProgress?.lastModified <= cursor) break
    }
    const series = new Map<string, any>()
    // Marcar un tomo entero deja la misma hora en todos: se anotan por número para acabar en el último.
    read.sort(
      (a, b) =>
        a.readProgress.lastModified.localeCompare(b.readProgress.lastModified) ||
        (a.metadata?.numberSort ?? 0) - (b.metadata?.numberSort ?? 0),
    )
    for (const b of read) {
      if (!series.has(b.seriesId)) series.set(b.seriesId, await get(`/api/v1/series/${encodeURIComponent(b.seriesId)}`))
      putBook(db, user, b, series.get(b.seriesId))
    }
    if (read.length) save(read.at(-1).readProgress.lastModified)
  },
}
