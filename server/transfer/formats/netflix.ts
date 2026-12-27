import { norm } from '../../core/text.ts'
import { type ImportRow, parseCsv, need, isoDay, type Parsed, type Options } from './common.ts'

// "Dark: Temporada 1: Secretos" → serie, temporada y título del episodio.
const SEASON =
  /^(.+?): (?:(?:Season|Temporada|Part|Parte|Volume|Volumen|Book|Libro|Chapter|Capítulo|Series) (\d+)|(?:Limited Series|Miniserie|Serie limitada))(?::? ?(.*))?$/i

export function netflixTitle(t: string) {
  const m = SEASON.exec(t)
  // Solo es serie si después de la temporada viene un episodio; "Kill Bill: Volume 1" es película.
  if (!m || !m[3]) return { kind: 'movie', title: t }
  const n = /^(?:Episode|Episodio|Capítulo|Chapter) (\d+)$/i.exec(m[3])
  return { kind: 'tv', title: m[1], season: m[2] ? +m[2] : 1, number: n ? +n[1] : null, label: m[3] }
}

export function netflix(text: string, opts: Options): Parsed {
  let skipped = 0
  const src = parseCsv(text)
  need(src, ['Title', 'Date'], 'Netflix')
  const parts = src.map(r => r.Date.split(/[/.-]/).map(Number))
  const dmy = parts.some(p => p[0] > 12 && p[0] < 32),
    mdy = parts.some(p => p[1] > 12)
  const order = opts.dateOrder ?? (dmy ? 'dmy' : mdy ? 'mdy' : 'dmy')
  const rows = src.flatMap((r, i): ImportRow[] => {
    let [a, b, y] = parts[i]
    if (a > 31) [y, b, a] = [a, b, y] // AAAA-MM-DD
    const [d, m] = order === 'dmy' || parts[i][0] > 31 ? [a, b] : [b, a],
      day = isoDay(y < 100 ? 2000 + y : y, m, d)
    if (!r.Title || !day) {
      skipped++
      return []
    }
    return [
      {
        ...netflixTitle(r.Title),
        day,
        event: true,
        platform: 'Netflix',
        source: 'netflix',
        dedupeKey: `netflix:${norm(r.Title)}:${day}`,
      },
    ]
  })
  return { rows, dateOrder: order, ambiguous: !dmy && !mdy, skipped }
}
