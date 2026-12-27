import type { DB } from '../core/db.ts'
import { AppError } from '../core/errors.ts'
// Tipos de medio. `mode` decide cómo se mide el avance:
//   once: se ve completo de una vez · episodes: temporada + número
//   count: capítulos sueltos · position: vas en la página o el minuto N · time: sesiones de minutos
export type Mode = 'once' | 'episodes' | 'count' | 'position' | 'time'
export type Kind = {
  slug: string
  mode: Mode
  minutes: number
  group: string
  custom?: boolean
  label?: string
  plural?: string
  unit?: string
}

// `minutes` = duración estimada por unidad cuando la fuente no la da.
export const BUILTIN: Kind[] = [
  { slug: 'movie', mode: 'once', minutes: 110, group: 'screen' },
  { slug: 'tv', mode: 'episodes', minutes: 45, group: 'screen' },
  { slug: 'anime', mode: 'count', minutes: 24, group: 'screen' },
  { slug: 'manga', mode: 'count', minutes: 6, group: 'comic' },
  { slug: 'novel', mode: 'count', minutes: 12, group: 'text' },
  { slug: 'book', mode: 'position', minutes: 1.6, group: 'text' },
  { slug: 'audiobook', mode: 'position', minutes: 1, group: 'audio' },
  { slug: 'comic', mode: 'count', minutes: 20, group: 'comic' },
  { slug: 'channel', mode: 'count', minutes: 12, group: 'channel' },
  { slug: 'video', mode: 'once', minutes: 12, group: 'video' },
  { slug: 'podcast', mode: 'count', minutes: 45, group: 'podcast' },
  { slug: 'game', mode: 'time', minutes: 60, group: 'game' },
]
export const STATUSES = ['planned', 'active', 'paused', 'done', 'dropped'] as const
export type Status = (typeof STATUSES)[number]

export function kindOf(db: DB, slug: string): Kind {
  const b = BUILTIN.find(k => k.slug === slug)
  if (b) return b
  const c = db.get('select * from kinds where slug=?', slug)
  if (!c) throw new AppError(422, `Tipo desconocido: ${slug}`)
  return { ...(c as any), group: slug, custom: true }
}

export const allKinds = (db: DB): Kind[] => [
  ...BUILTIN,
  ...db.all('select * from kinds order by label').map(k => ({ ...(k as any), group: k.slug, custom: true })),
]
