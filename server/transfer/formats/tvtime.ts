import { AppError } from '../../core/errors.ts'
import type { Status } from '../../library/kinds.ts'
import { type ImportRow, parseCsv, type Parsed } from './common.ts'

type Rec = Record<string, any>
/** El renglón que abre cada hoja: solo nombres de columna. Así se separan las que venían juntas en el .zip. */
const HEADER = /^\uFEFF?(?=.*(?:tvdb_id|tv_show_id|series_name|movie_name))[a-z]\w*(?:,[a-z]\w*){2,}\r?$/gm
const yes = (v: unknown) => v === true || v === 'true' || v === '1'
const num = (v: unknown) => (v === '' || v == null || !Number.isFinite(+(v as string)) ? null : +(v as string))
/** "2021-11-12 17:11:33" es hora universal. */
const instant = (v: unknown) => {
  const s = String(v ?? '').trim(),
    t = Date.parse(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(s) ? `${s.replace(' ', 'T')}Z` : s)
  return Number.isNaN(t) ? null : new Date(t).toISOString()
}
// "Bodyguard (2018)": el año es para distinguirla, no parte del título.
const named = (v: unknown) => {
  const s = String(v ?? '').trim(),
    m = /^(.+?) \((\d{4})\)$/.exec(s)
  return { title: m?.[1] ?? s, year: m ? +m[2] : null }
}
const ids = (tvdb: unknown, imdb?: unknown) => [
  ...(num(tvdb) ? [{ provider: 'tvdb', externalId: String(num(tvdb)) }] : []),
  ...(/^tt\d+$/.test(String(imdb ?? '')) ? [{ provider: 'imdb', externalId: String(imdb) }] : []),
]
const STATUS: Record<string, Status> = {
  continuing: 'active',
  up_to_date: 'active',
  not_started_yet: 'planned',
  watch_later: 'planned',
  stopped: 'dropped',
}

/**
 * TV Time cerró el 15 de julio de 2026. Dejó dos exportaciones: la de la app, en CSV o JSON, y la de datos
 * personales, unas cincuenta hojas de las que importan tres. Las formas salen de exportaciones reales publicadas
 * por Trakt sin datos personales.
 */
export function tvtime(text: string): Parsed {
  const out: ImportRow[] = []
  let skipped = 0
  const status = new Map<string, Status>(),
    rating = new Map<string, number>()
  const film = (m: { name: unknown; year?: unknown; at?: unknown; seen: boolean; imdb?: unknown }) => {
    const { title, year } = named(m.name)
    if (!title) return skipped++
    const at = m.seen ? instant(m.at) : null
    out.push({
      kind: 'movie',
      title,
      year: num(m.year) || year,
      event: m.seen,
      at,
      status: m.seen ? 'done' : 'planned',
      source: 'tvtime',
      // TheTVDB numera aparte las películas, y ninguna otra fuente usa ese número.
      externalIds: ids(null, m.imdb),
      dedupeKey: `tvtime:m:${title}:${num(m.year) ?? ''}:${at ?? 'x'}`,
    })
  }
  const show = (name: unknown, tvdb: unknown, imdb?: unknown): ImportRow | null => {
    const n = named(name)
    // TV Time perdió el nombre de algunas series: sin él no hay ficha que crear.
    if (!n.title) return null
    return { kind: 'tv', ...n, event: false, source: 'tvtime', externalIds: ids(tvdb, imdb) }
  }
  const episode = (base: ImportRow | null, season: unknown, number: unknown, at: unknown) => {
    const s = num(season),
      n = num(number)
    if (!base || s == null || n == null) return skipped++
    const when = instant(at)
    out.push({
      ...base,
      event: true,
      season: s,
      number: n,
      at: when,
      status: 'active',
      dedupeKey: `tvtime:${base.externalIds![0]?.externalId ?? base.title}:${s}:${n}:${when ?? 'x'}`,
    })
  }

  if (/^\s*[[{]/.test(text)) {
    let src: Rec[]
    try {
      src = [JSON.parse(text)].flat()
    } catch {
      throw new AppError(422, 'El archivo no es JSON válido')
    }
    for (const x of src)
      if (Array.isArray(x?.seasons)) {
        const base = show(x.title, x.id?.tvdb, x.id?.imdb)
        if (!base) {
          skipped++
          continue
        }
        out.push({ ...base, status: STATUS[x.status] ?? 'planned' })
        for (const s of x.seasons)
          for (const e of s?.episodes ?? []) if (yes(e?.is_watched)) episode(base, s.number, e.number, e.watched_at)
      } else if (x && 'is_watched' in x)
        film({
          name: x.title,
          year: x.year,
          at: x.watched_at,
          seen: yes(x.is_watched),
          imdb: x.id?.imdb,
        })
  } else {
    const starts = [...text.matchAll(HEADER)].map(m => m.index)
    for (const [i, from] of starts.entries())
      for (const r of parseCsv(text.slice(from, starts[i + 1]))) {
        // Exportación de la app.
        if ('series_tvdb_id' in r) {
          if (yes(r.is_watched))
            episode(show(r.title, r.series_tvdb_id, r.series_imdb_id), r.season, r.episode, r.watched_at)
        } else if ('is_watched' in r)
          film({
            name: r.title,
            year: r.year,
            at: r.watched_at,
            seen: yes(r.is_watched),
            imdb: r.imdb_id,
          })
        else if ('status' in r && 'tvdb_id' in r) {
          const base = show(r.title, r.tvdb_id, r.imdb_id)
          base ? out.push({ ...base, status: STATUS[r.status] ?? 'planned' }) : skipped++
        }
        // Exportación de datos personales. Las películas solo están en la hoja vieja; los episodios, mejor en la nueva.
        else if (/^(re)?watch-episode/.test(r.key ?? ''))
          episode(show(r.series_name, r.s_id), r.season_number, r.episode_number, r.created_at)
        else if (/^user-series/.test(r.key ?? '')) {
          const base = show(r.series_name, r.s_id)
          if (!base) skipped++
          else if (yes(r.is_followed) || yes(r.is_for_later) || yes(r.is_archived))
            out.push({ ...base, status: 'planned' })
          if (yes(r.is_archived)) status.set(r.s_id, 'dropped')
        } else if (r.entity_type === 'movie' && /^(re)?watch$|^towatch$/.test(r.type))
          film({ name: r.movie_name, at: r.created_at, seen: r.type !== 'towatch' })
        else if ('tv_show_id' in r && 'rating' in r) {
          const n = num(r.rating)
          if (n && n >= 1 && n <= 5) rating.set(r.tv_show_id, n)
        }
      }
  }
  if (!out.length) throw new AppError(422, 'No parece una exportación de TV Time. Sube el .zip tal como lo descargaste')
  // De una vista a otra: primero las fichas con su estado, luego sus episodios del más viejo al más nuevo.
  const tvdb = (r: ImportRow) => (r.kind === 'tv' ? r.externalIds?.[0]?.externalId : undefined) ?? ''
  const watched = new Set(out.filter(r => r.event && r.kind === 'movie').map(r => r.title))
  const rows = out
    .filter(r => r.event || r.kind !== 'movie' || !watched.has(r.title))
    .map(r => ({ ...r, rating: rating.get(tvdb(r)) ?? null, status: status.get(tvdb(r)) ?? r.status }))
    .sort(
      (a, b) =>
        +a.event - +b.event ||
        (a.at ?? '').localeCompare(b.at ?? '') ||
        (a.season ?? 0) - (b.season ?? 0) ||
        (a.number ?? 0) - (b.number ?? 0),
    )
  return { rows, skipped }
}
