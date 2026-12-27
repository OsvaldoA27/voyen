import { type DB, type Row, now } from '../core/db.ts'
import { type Kind, kindOf } from './kinds.ts'
import { localDay } from '../core/text.ts'
import { tzOf } from '../core/config.ts'

export type Progress = {
  mode: Kind['mode']
  season: number | null
  number: number | null
  seen: number
  total: number | null
  percent: number | null
  minutes: number
  views: number
  next: { season: number | null; number: number | null; title?: string | null; date?: string | null } | null
  upToDate: boolean
  nextAir: { season: number; number: number; title: string | null; date: string } | null
  lastAt: string | null
}

export const inEvent = (e: Row, season: number, number: number) =>
  e.number != null && (e.season ?? 1) === season && number >= (e.number_from ?? e.number) && number <= e.number

/** Todo el avance sale de los eventos de la vuelta actual; no se guarda por separado. */
export function progressOf(db: DB, row: Row, today = new Date().toISOString().slice(0, 10)): Progress {
  const kind = kindOf(db, row.kind)
  const all = db.all(
    'select season,number_from,number,label,minutes,at,run,id from events where user_id=? and work_id=? order by id',
    row.user_id,
    row.work_id,
  )
  const ev = all.filter(e => e.run === row.run)
  const minutes = all.reduce((s, e) => s + e.minutes, 0)
  const lastAt = all.reduce<string | null>((m, e) => (e.at && (!m || e.at > m) ? e.at : m), null)
  const base = {
    mode: kind.mode,
    minutes,
    views: 0,
    lastAt,
    nextAir: null,
    upToDate: false,
    season: null,
    number: null,
    next: null,
  }

  if (kind.mode === 'once')
    return {
      ...base,
      views: all.length,
      seen: +!!ev.length,
      total: 1,
      percent: ev.length ? 100 : 0,
      upToDate: !!ev.length,
    }
  if (kind.mode === 'time') return { ...base, views: all.length, seen: ev.length, total: row.total, percent: null }

  if (kind.mode === 'episodes') {
    const units = db.all(
      'select season,number,title,air_date from units where work_id=? and season>0 order by season,number',
      row.work_id,
    )
    const numbered = ev.filter(e => e.number != null)
    let last: { season: number; number: number } | null = null
    for (const e of numbered) {
      const s = e.season ?? 1
      if (!last || s > last.season || (s === last.season && e.number > last.number))
        last = { season: s, number: e.number }
    }
    if (!units.length) {
      const seen = new Set(ev.map(e => (e.number != null ? `${e.season}x${e.number}` : `l${e.season}${e.label}`))).size
      return {
        ...base,
        season: last?.season ?? null,
        number: last?.number ?? null,
        seen,
        total: row.total,
        percent: row.total ? pct(seen, row.total) : null,
        next: last ? { season: last.season, number: last.number + 1 } : { season: 1, number: 1 },
      }
    }
    const aired = units.filter(u => (u.air_date && u.air_date <= today) || (!u.air_date && row.ended))
    const seen = units.filter(u => numbered.some(e => inEvent(e, u.season, u.number))).length
    // Se sigue después del último visto: un hueco anterior no te regresa al principio.
    const after = last
      ? aired.filter(u => u.season > last!.season || (u.season === last!.season && u.number > last!.number))
      : aired
    const n = after[0]
    const f = units.find(u => u.air_date && u.air_date > today)
    return {
      ...base,
      season: last?.season ?? null,
      number: last?.number ?? null,
      seen,
      total: units.length,
      percent: pct(seen, units.length),
      next: n ? { season: n.season, number: n.number, title: n.title, date: n.air_date } : null,
      upToDate: !n && !!last,
      nextAir: f ? { season: f.season, number: f.number, title: f.title, date: f.air_date } : null,
    }
  }

  // count y position
  const number = ev.reduce<number | null>(
    (m, e) => (e.number != null && (m == null || e.number > m) ? e.number : m),
    null,
  )
  const seen = kind.mode === 'position' ? (number ?? 0) : (number ?? ev.length)
  const finished = row.total != null && seen >= row.total
  return {
    ...base,
    number,
    seen,
    total: row.total,
    percent: row.total ? pct(seen, row.total) : null,
    upToDate: finished,
    next:
      finished || kind.slug === 'channel'
        ? null
        : kind.mode === 'position'
          ? { season: null, number: null }
          : {
              season: null,
              number: Math.floor(number ?? 0) + 1,
              title: db.get(
                'select title from units where work_id=? and season=1 and number=?',
                row.work_id,
                Math.floor(number ?? 0) + 1,
              )?.title,
            },
  }
}

const pct = (a: number, b: number) => Math.min(100, Math.round((a / b) * 100))

/** Unidades que cubre un evento: del 12 al 30 son 19 capítulos. */
export const unitsIn = (e: { number_from: number | null; number: number | null }) =>
  e.number == null || e.number_from == null ? 1 : Math.max(1, Math.floor(e.number) - Math.ceil(e.number_from) + 1)

/** Cuánto falta para terminarla, con la duración real de cada parte cuando se conoce. Nulo si no se puede saber. */
export function minutesLeft(db: DB, row: Row) {
  const kind = kindOf(db, row.kind),
    p = progressOf(db, row),
    each = row.runtime ?? kind.minutes
  if (row.status === 'done' || kind.slug === 'channel' || kind.slug === 'podcast') return null
  if (kind.mode === 'once') return p.seen || !row.runtime ? null : (row.runtime as number)
  if (kind.mode === 'episodes') {
    const today = localDay(now(), tzOf(db, row.user_id)),
      units = db.all(
        'select season,number,runtime from units where work_id=? and season>0 and (air_date<=? or (air_date is null and ?))',
        row.work_id,
        today,
        row.ended ? 1 : 0,
      )
    const rest = units.filter(
      u => p.number == null || u.season > p.season! || (u.season === p.season && u.number > p.number),
    )
    return rest.length ? rest.reduce((s, u) => s + (u.runtime ?? each), 0) : null
  }
  return kind.mode !== 'time' && p.total && p.total > p.seen ? (p.total - p.seen) * each : null
}
