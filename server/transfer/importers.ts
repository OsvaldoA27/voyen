import type { DB } from '../core/db.ts'
import { addExternal, ensureEntry, entryRow, saveWork } from '../library/works.ts'
import { kindOf, type Status } from '../library/kinds.ts'
import { logEvent } from '../library/events.ts'
import { progressOf } from '../library/progress.ts'
import { tzOf } from '../core/config.ts'
import { dedupeKeyOf, findExact } from '../library/capture.ts'
import { readSheet } from './sheet.ts'
import { AppError } from '../core/errors.ts'
import { norm, noonOf } from '../core/text.ts'
import { type ImportRow, parseCsv, type Parsed, type Options } from './formats/common.ts'
import { spotify } from './formats/spotify.ts'
import { brainz } from './formats/listenbrainz.ts'
import { trakt } from './formats/trakt.ts'
import { jellyfin } from './formats/jellyfin.ts'
import { netflix } from './formats/netflix.ts'
import { watched } from './formats/youtube.ts'
import { letterboxd } from './formats/letterboxd.ts'
import { goodreads } from './formats/goodreads.ts'
import { myanimelist } from './formats/myanimelist.ts'
import { tvtime } from './formats/tvtime.ts'

/** Un formato nuevo es un archivo en `formats/` y una línea aquí. */
const READERS = {
  netflix,
  youtube: watched,
  letterboxd,
  goodreads,
  myanimelist,
  trakt,
  tvtime,
  jellyfin,
  spotify,
  listenbrainz: brainz,
  csv: (text: string, opts: Options) => readSheet(parseCsv(text), opts),
} satisfies Record<string, (text: string, opts: Options) => Parsed>
export type Format = keyof typeof READERS
export const FORMATS = Object.keys(READERS) as [Format, ...Format[]]
export const parseImport = (format: Format, text: string, opts: Options = {}): Parsed => READERS[format](text, opts)

export function previewImport(db: DB, userId: number, rows: ImportRow[]) {
  const by: Record<string, number> = {},
    titles = new Set<string>()
  let dup = 0,
    min = '',
    max = ''
  for (const r of rows) {
    by[r.kind] = (by[r.kind] ?? 0) + 1
    titles.add(`${r.kind}:${norm(r.title)}`)
    const d = r.day ?? r.at?.slice(0, 10)
    if (d) {
      if (!min || d < min) min = d
      if (d > max) max = d
    }
    if (r.event && db.get('select 1 from events where user_id=? and dedupe_key=?', userId, dedupeKeyOf(db, userId, r)))
      dup++
  }
  return {
    total: rows.length,
    works: titles.size,
    duplicates: dup,
    byKind: by,
    from: min || null,
    to: max || null,
    sample: rows.slice(0, 8).map(r => ({
      kind: r.kind,
      title: r.title,
      season: r.season,
      number: r.number,
      label: r.label,
      day: r.day ?? r.at?.slice(0, 10) ?? null,
      rating: r.rating,
    })),
  }
}

export function runImport(db: DB, userId: number, rows: ImportRow[]) {
  const tz = tzOf(db, userId),
    out = { events: 0, duplicates: 0, works: 0, created: [] as number[] }
  // Abandonada o en pausa: registrar sus episodios la pondría en curso, así que se dice al final.
  const stopped = new Map<number, Status>()
  db.tx(() => {
    for (const r of rows) {
      const ids = findExact(db, userId, r)
      let id = ids[0],
        fresh = false
      if (!id) {
        id = saveWork(db, userId, {
          kind: r.kind,
          title: r.title,
          creator: r.creator,
          year: r.year,
          total: r.total,
          ended: r.kind === 'movie' || r.kind === 'book' ? true : null,
          also: r.externalIds,
        })
        ensureEntry(db, userId, id, r.status ?? 'planned')
        out.works++
        out.created.push(id)
        fresh = true
      } else for (const x of r.externalIds ?? []) addExternal(db, userId, id, x.provider, x.externalId)
      const mode = kindOf(db, entryRow(db, userId, id).kind).mode
      if (r.event) {
        const at = r.day ? noonOf(r.day, tz) : (r.at ?? null)
        // Una vista sin fecha no agrega nada si ya hay historial; una con fecha reemplaza a la que no la tenía.
        const undated =
          mode === 'once' && !at && db.get('select 1 from events where user_id=? and work_id=?', userId, id)
        const known =
          r.source === 'myanimelist' &&
          !fresh &&
          (progressOf(db, entryRow(db, userId, id)).number ?? 0) >= (r.number ?? 0)
        if (undated || known) out.duplicates++
        else {
          if (mode === 'once' && at)
            db.run(
              'delete from events where user_id=? and work_id=? and at is null and source=?',
              userId,
              id,
              r.source!,
            )
          try {
            const e = logEvent(db, userId, id, {
              ...r,
              at,
              total: r.total ?? null,
              dedupeKey: dedupeKeyOf(db, userId, { ...r, at }),
            })
            e.duplicate ? out.duplicates++ : out.events++
          } catch (e) {
            // Entre miles de filas, hay que decir cuál.
            throw e instanceof AppError ? new AppError(e.status, `${r.title}: ${e.message}`) : e
          }
        }
      }
      if (fresh && r.status) db.run('update entries set status=? where user_id=? and work_id=?', r.status, userId, id)
      if (!r.event && (r.status === 'dropped' || r.status === 'paused') && out.created.includes(id))
        stopped.set(id, r.status)
      // Nunca se pisa una calificación o nota escrita en Voyen.
      db.run(
        "update entries set rating=coalesce(rating,?), notes=case when notes='' then ? else notes end, tags=case when tags='[]' then ? else tags end where user_id=? and work_id=?",
        r.rating ?? null,
        r.notes ?? '',
        JSON.stringify(r.tags ?? []),
        userId,
        id,
      )
    }
    for (const [id, status] of stopped)
      db.run('update entries set status=? where user_id=? and work_id=?', status, userId, id)
  })
  return out
}
