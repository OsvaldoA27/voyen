import type { Card } from '../../server/library/card.ts'
import type { HistoryItem } from '../../server/library/history.ts'
import { cap, hours, nf } from './format.ts'
import { t } from './i18n.ts'
import { kindMode, kindUnit, kindWords } from './kinds.ts'

type Pos = { season?: number | null; number?: number | null; numberFrom?: number | null }
export function posLabel(kind: string, p: Pos, long = false) {
  if (p.number == null) return p.season ? t(`Temporada ${p.season}`, `Season ${p.season}`) : ''
  const n =
    p.numberFrom != null && p.numberFrom !== p.number ? `${nf(p.numberFrom, 1)}-${nf(p.number, 1)}` : nf(p.number, 1)
  const isTv = kindMode(kind) === 'episodes'
  if (long) {
    const u = kindUnit(kind) || t('número', 'number'),
      la = /(a|ón)$/.test(u)
    return isTv
      ? t(`Voy en el episodio ${n} de la temporada ${p.season ?? 1}`, `On season ${p.season ?? 1}, episode ${n}`)
      : t(`Voy en ${la ? 'la' : 'el'} ${u} ${n}`, `On ${u} ${n}`)
  }
  return isTv
    ? `${t('T', 'S')}${p.season ?? 1} E${n}`
    : `${kindWords(kind)[3] || (kindUnit(kind) ? `${cap(kindUnit(kind))} ` : '')}${n}`
}
/** La frase de la marca: en qué vas. */
export function whereAmI(c: Card, long = false) {
  const p = c.progress
  if (p.mode === 'time')
    return p.minutes ? t(`Llevas ${hours(p.minutes)}`, `${hours(p.minutes)} in`) : t('Sin empezar', 'Not started')
  if (p.mode === 'once') return p.seen ? t('Visto', 'Watched') : t('Sin ver', 'Not watched')
  if (c.kind === 'channel') return t(`${nf(p.seen)} videos`, `${nf(p.seen)} videos`)
  if (p.number == null)
    return p.seen ? t(`${nf(p.seen)} sin número`, `${nf(p.seen)} unnumbered`) : t('Sin empezar', 'Not started')
  return posLabel(c.kind, p, long)
}
export const nextLabel = (c: Card) => {
  const p = c.progress,
    v = kindWords(c.kind)[4]
  return p.mode === 'once' || p.mode === 'time' || p.mode === 'position' || !p.next
    ? v
    : `${v} ${posLabel(c.kind, p.next)}`
}
export const eventLabel = (e: HistoryItem) => [posLabel(e.kind, e), e.label].filter(Boolean).join(' · ')
export const STATUS = ['active', 'planned', 'done', 'paused', 'dropped']
export const statusName = (s: string) =>
  ({
    planned: t('Pendiente', 'Planned'),
    active: t('En curso', 'In progress'),
    paused: t('En pausa', 'On hold'),
    done: t('Terminado', 'Finished'),
    dropped: t('Abandonado', 'Dropped'),
  })[s] ?? s
