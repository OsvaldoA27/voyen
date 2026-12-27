import { AppError } from '../core/errors.ts'
import { BUILTIN, type Status } from '../library/kinds.ts'
import type { ImportRow } from './formats/common.ts'
import { norm } from '../core/text.ts'

/** Hoja con cualquier forma: se reconoce qué es cada columna por su nombre y la persona puede corregirlo. */
export const FIELDS = [
  'title',
  'kind',
  'date',
  'status',
  'rating',
  'creator',
  'year',
  'season',
  'number',
  'total',
  'minutes',
  'platform',
  'notes',
  'tags',
  'imdb',
] as const
export type SheetField = (typeof FIELDS)[number]
export type ColumnMap = Partial<Record<SheetField, string>>
export type DateOrder = 'dmy' | 'mdy'
export type SheetInfo = { columns: string[]; map: ColumnMap; kind: string; needsKind: boolean; badDates: number }

// En orden de preferencia. Cubre IMDb, StoryGraph, Simkl, Serializd, Bookmory y hojas hechas a mano.
const NAMES: Record<SheetField, string> = {
  title: 'title|titulo|name|nombre|obra|book title|movie|pelicula|serie|libro|juego|game',
  kind: 'title type|type|tipo|media type|kind|category|categoria|medio|format|formato',
  date: 'date watched|watched date|last date read|date read|date finished|finished|end date|completed at|last watched|watched at|fecha|visto|leido|terminado|date rated|date',
  status: 'read status|status|estado|shelf|exclusive shelf|watchlist|visto|leido|terminado|finished|watched',
  rating: 'your rating|my rating|star rating|rating|calificacion|puntuacion|nota|score|estrellas',
  creator: 'author|authors|autor|autores|autora|directors|director|creator|developer|estudio',
  year: 'year|ano|release year|original publication year|publicado',
  season: 'season|temporada|season number',
  number: 'episode|episodio|capitulo|chapter|episode number|progress|avance|current page|pagina|last ep watched',
  total: 'number of pages|pages|paginas|total|episodes|episodios|chapters|capitulos',
  minutes: 'runtime|runtime mins|minutes|minutos|duration|duracion|minutes watched',
  platform: 'platform|plataforma|service|servicio|where|donde',
  notes: 'review|my review|notes|notas|comment|comentario|comentarios|resena',
  tags: 'tags|etiquetas|bookshelves|moods',
  imdb: 'const|imdb|imdb id|imdbid|imdb_id',
}
const KINDS: Record<string, string> = {
  movie: 'movie|movies|film|pelicula|peliculas|tv movie|short|video|tv short|tv special|documentary|documental|cine',
  tv: 'tv|tv series|tv mini series|tv show|show|shows|series|serie|miniserie|tv miniseries',
  anime: 'anime',
  manga: 'manga|manhwa|manhua|webtoon',
  novel: 'web novel|light novel|novela web|novela ligera',
  book: 'book|books|libro|libros|novel|novela|print|paperback|hardcover|digital|ebook|kindle|fisico',
  audiobook: 'audiobook|audio|audiolibro',
  comic: 'comic|comics|graphic novel|novela grafica',
  game: 'game|games|video game|videogame|videojuego|juego|juegos',
  podcast: 'podcast|podcast series|podcast episode',
}
const STATUS: Record<Status, string> = {
  done: 'read|watched|completed|complete|finished|done|visto|vista|leido|leida|terminado|terminada|completado|completada|jugado|si|yes|true|x',
  active: 'currently reading|reading|watching|playing|in progress|active|leyendo|viendo|jugando|en curso|en progreso',
  paused: 'paused|on hold|hold|pausado|pausada|en pausa',
  dropped: 'dropped|did not finish|dnf|abandoned|abandonado|abandonada|dejado',
  planned:
    'to read|want to read|plan to watch|plantowatch|planned|watchlist|wishlist|backlog|pendiente|pendientes|por ver|por leer|no|false',
}
const index = (o: Record<string, string>) =>
  new Map(Object.entries(o).flatMap(([k, v]) => v.split('|').map(x => [x, k] as const)))
const KIND_OF = index(KINDS),
  STATUS_OF = index(STATUS)

export function guessColumns(columns: string[]): ColumnMap {
  const by = new Map(columns.map(c => [norm(c), c])),
    used = new Set<string>(),
    map: ColumnMap = {}
  for (const f of FIELDS)
    for (const n of NAMES[f].split('|')) {
      const c = by.get(norm(n))
      if (c && !used.has(c)) {
        map[f] = c
        used.add(c)
        break
      }
    }
  return map
}

const ISO = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/,
  LOCAL = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(?!\d)/
const day = (y: number, m: number, d: number) => {
  // Con dos cifras, el siglo que no quede en el futuro.
  if (y < 100) y += 2000 + y > new Date().getFullYear() ? 1900 : 2000
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null
}
const MONTHS =
  'enero january|febrero february|marzo march|abril april|mayo may|junio june|julio july|agosto august|septiembre september sept|octubre october|noviembre november|diciembre december'
    .split('|')
    .map(m => m.split(' ').flatMap(n => [n, n.slice(0, 3)]))
function dayOf(s: string, order: DateOrder) {
  let m = ISO.exec(s)
  if (m) return day(+m[1], +m[2], +m[3])
  if ((m = LOCAL.exec(s))) return order === 'dmy' ? day(+m[3], +m[2], +m[1]) : day(+m[3], +m[1], +m[2])
  // "5 de marzo de 2024", "Jan 5, 2024". "mar" también es martes: el mes es la última palabra que lo parece.
  const words = norm(s).split(' '),
    month = words.map(w => MONTHS.findIndex(n => n.includes(w)) + 1).findLast(n => n > 0),
    year = words.find(w => /^(19|20)\d\d$/.test(w)),
    d = words.map(w => /^(\d{1,2})(st|nd|rd|th)?$/.exec(w)?.[1]).find(Boolean)
  return month && year && d ? day(+year, month, +d) : null
}
const num = (s?: string) => {
  const n = parseFloat((s ?? '').replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : null
}
/** Páginas, capítulos y minutos: en "1,138" la coma separa miles. */
const count = (s: string) => num(/^\d{1,3}([.,]\d{3})+(?!\d)/.test(s) ? s.replace(/[.,](?=\d{3})/g, '') : s)
/** "2h 35min", "1:45" o los minutos sin más. */
function minutesOf(s: string) {
  const m = /^(\d+)\s*(?::\s*(\d{2})\b|h[a-z]*\.?\s*(?:y\s*)?(\d{1,2})?)/i.exec(s)
  return m ? +m[1] * 60 + +(m[2] ?? m[3] ?? 0) : count(s)
}

export function readSheet(
  src: Record<string, string>[],
  o: { map?: ColumnMap; kind?: string; dateOrder?: DateOrder },
): { rows: ImportRow[]; skipped: number; dateOrder?: DateOrder; ambiguous?: boolean; sheet: SheetInfo } {
  if (!src.length) throw new AppError(422, 'El archivo está vacío o no es una hoja CSV')
  const columns = Object.keys(src[0]).filter(Boolean)
  let // Sin un nombre conocido se propone la primera: la persona la ve y la corrige.
    map = o.map ?? { title: columns[0], ...guessColumns(columns) }
  // "Visto" puede traer la fecha o un sí: lo dicen los valores, no el nombre.
  const col = map.date,
    said = col ? src.map(r => norm(r[col] ?? '')).filter(Boolean) : []
  if (!o.map && col && said.filter(v => STATUS_OF.has(v)).length > said.length / 2)
    map = { title: columns[0], status: col, ...guessColumns(columns.filter(c => c !== col)) }
  for (const c of Object.values(map)) if (!columns.includes(c)) throw new AppError(422, `No existe la columna ${c}`)
  const get = (r: Record<string, string>, f: SheetField) => (map[f] ? (r[map[f]] ?? '').trim() : ''),
    dates = src.map(r => LOCAL.exec(get(r, 'date'))).filter(m => !!m),
    dmy = dates.some(m => +m[1] > 12),
    mdy = dates.some(m => +m[2] > 12),
    order = o.dateOrder ?? (mdy && !dmy ? 'mdy' : 'dmy'),
    top = src.reduce((m, r) => Math.max(m, num(get(r, 'rating')) ?? 0), 0),
    // Cada sitio califica distinto: sobre 5, 10 o 100.
    // En la de IMDb siempre es sobre 10, aunque nada pase de 5.
    scale = top > 10 ? 20 : top > 5 || columns.includes('Const') ? 2 : 1,
    kind =
      o.kind ??
      (/author|autor|page|pagin|isbn/.test(norm(columns.join(' ')))
        ? 'book'
        : map.season || map.number
          ? 'tv'
          : 'movie')
  let skipped = 0,
    guessed = 0,
    badDates = 0
  const rows = src.flatMap((r): ImportRow[] => {
    const title = get(r, 'title'),
      type = norm(get(r, 'kind'))
    // Un episodio suelto de IMDb no dice de qué serie es.
    if (!title || type === 'tv episode') {
      skipped++
      return []
    }
    const known = KIND_OF.get(type),
      k = known ?? kind,
      mode = BUILTIN.find(b => b.slug === k)?.mode,
      rawDate = get(r, 'date'),
      date = dayOf(rawDate, order),
      number = count(get(r, 'number')),
      total = count(get(r, 'total')),
      season = num(get(r, 'season')),
      minutes = minutesOf(get(r, 'minutes')),
      stars = num(get(r, 'rating')),
      imdb = /^tt\d+$/.exec(get(r, 'imdb'))?.[0]
    if (!known) guessed++
    // Algo que parecía fecha y no se entendió: se vio, pero no se inventa cuándo.
    const unread = !date && /\d/.test(rawDate)
    if (unread) badDates++
    const status =
      STATUS_OF.get(norm(get(r, 'status'))) ??
      (date || unread || (stars && mode === 'once') ? 'done' : number ? 'active' : 'planned')
    // Qué se anota depende de cómo avanza cada tipo. Sin saber hasta dónde llegó, solo se guarda el estado.
    const upTo =
        mode === 'once' ? null : (number ?? (status === 'done' ? (mode === 'position' ? (total ?? 1) : total) : null)),
      event =
        mode === 'once'
          ? status === 'done'
          : mode === 'time'
            ? !!minutes
            : upTo != null && upTo > 0 && status !== 'planned'
    return [
      {
        kind: k,
        title: title.slice(0, 500),
        creator: get(r, 'creator').slice(0, 300) || null,
        year: num(get(r, 'year')),
        season: mode === 'episodes' ? (season ?? (number ? 1 : null)) : null,
        number: upTo,
        numberFrom: upTo && (!date || number == null) && mode !== 'episodes' ? 1 : null,
        total: mode === 'position' || mode === 'count' ? total : null,
        minutes: mode === 'once' || mode === 'time' ? minutes : null,
        day: date,
        event: event && !(mode === 'episodes' && number == null),
        status: status as Status,
        rating: stars ? Math.min(5, Math.max(0.5, Math.round((stars / scale) * 2) / 2)) : null,
        platform: get(r, 'platform').slice(0, 80) || null,
        notes: get(r, 'notes').slice(0, 20000) || null,
        tags: [
          ...new Set(
            get(r, 'tags')
              .split(/[,;|]/)
              .map(x => x.trim().slice(0, 40))
              .filter(Boolean),
          ),
        ].slice(0, 30),
        source: 'csv',
        externalIds: imdb ? [{ provider: 'imdb', externalId: imdb }] : [],
        dedupeKey: `csv:${k}:${norm(title)}:${season ?? ''}:${upTo ?? ''}:${date ?? 'x'}`,
      },
    ]
  })
  if (!rows.length) throw new AppError(422, 'Elige qué columna tiene el título')
  return {
    rows,
    skipped,
    ...(dates.length && { dateOrder: order, ambiguous: !dmy && !mdy }),
    sheet: { columns, map, kind, needsKind: guessed > 0, badDates },
  }
}
