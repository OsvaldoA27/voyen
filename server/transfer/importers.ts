import { type DB } from '../core/db.ts'
import { addExternal, ensureEntry, entryRow, saveWork } from '../library/works.ts'
import { kindOf } from '../library/kinds.ts'
import { logEvent } from '../library/events.ts'
import { progressOf } from '../library/progress.ts'
import { tzOf } from '../core/config.ts'
import { type CaptureInput, dedupeKeyOf, findExact } from '../library/capture.ts'
import { fromListen } from '../links/listenbrainz.ts'
import { type ColumnMap, type DateOrder, type SheetInfo, readSheet } from './sheet.ts'
import type { Listen } from '../library/music.ts'
import { AppError } from '../core/errors.ts'
import { norm, noonOf } from '../core/text.ts'
import { youtubeId } from '../sources/providers.ts'
import type { Status } from '../library/kinds.ts'

export type ImportRow = CaptureInput & {
  day?: string | null
  event: boolean
  status?: Status
  rating?: number | null
  notes?: string | null
  tags?: string[]
  total?: number | null
}
export const FORMATS = [
  'netflix',
  'youtube',
  'letterboxd',
  'goodreads',
  'myanimelist',
  'trakt',
  'jellyfin',
  'spotify',
  'listenbrainz',
  'csv',
] as const
export type Format = (typeof FORMATS)[number]

export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [[]]
  let f = '',
    q = false
  text = text.replace(/^\uFEFF/, '')
  // Excel en español separa con punto y coma; al copiar de una hoja llegan tabuladores.
  const head1 = text.slice(0, (text.indexOf('\n') + 1 || text.length + 1) - 1).replace(/"[^"]*"/g, ''),
    sep = [',', ';', '\t'].reduce((a, b) => (head1.split(b).length > head1.split(a).length ? b : a))
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          f += '"'
          i++
        } else q = false
      } else f += c
    } else if (c === '"') q = true
    else if (c === sep) {
      rows.at(-1)!.push(f)
      f = ''
    } else if (c === '\n') {
      rows.at(-1)!.push(f)
      f = ''
      rows.push([])
    } else if (c !== '\r') f += c
  }
  if (q) throw new AppError(422, 'El CSV está incompleto: hay comillas sin cerrar')
  rows.at(-1)!.push(f)
  const [head, ...body] = rows.filter(r => r.length > 1 || r[0])
  return (body ?? []).map(r => Object.fromEntries(head.map((h, i) => [h.trim(), r[i] ?? ''])))
}
const need = (rows: Record<string, string>[], cols: string[], what: string) => {
  if (!rows.length || cols.some(c => !(c in rows[0])))
    throw new AppError(422, `El archivo no parece ser de ${what}. Se esperaban las columnas: ${cols.join(', ')}`)
}
const isoDay = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null
}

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

export function parseImport(
  format: Format,
  text: string,
  opts: { dateOrder?: DateOrder; map?: ColumnMap; kind?: string } = {},
): {
  rows: ImportRow[]
  listens?: Listen[]
  dateOrder?: DateOrder
  ambiguous?: boolean
  skipped: number
  sheet?: SheetInfo
} {
  let skipped = 0
  if (format === 'csv') return readSheet(parseCsv(text), opts)
  if (format === 'netflix') {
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
  if (format === 'youtube') {
    let src: any
    try {
      src = JSON.parse(text)
    } catch {
      throw new AppError(422, 'No es un JSON. En Google Takeout elige formato JSON para el historial')
    }
    if (!Array.isArray(src)) throw new AppError(422, 'No parece el historial de YouTube')
    const listens: Listen[] = []
    const rows = src.flatMap((r: any): ImportRow[] => {
      const id = youtubeId(r?.titleUrl ?? ''),
        ch = r?.subtitles?.[0]
      // Sin canal son videos borrados; con "details" son anuncios.
      if (!id || !ch?.name || r.details || !r.time || Number.isNaN(Date.parse(r.time))) {
        skipped++
        return []
      }
      // YouTube Music nombra el canal "Artista - Topic".
      if (r.header === 'YouTube Music') {
        listens.push({ at: r.time, title: plain(r.title), artist: ch.name.replace(/ - Topic$/, '') })
        return []
      }
      const cid = /channel\/([\w-]+)/.exec(ch.url ?? '')?.[1],
        url = `https://www.youtube.com/watch?v=${id}`
      return [
        {
          kind: 'channel',
          title: ch.name,
          label: plain(r.title),
          at: r.time,
          url,
          event: true,
          status: 'active',
          platform: 'YouTube',
          source: 'youtube',
          externalIds: cid ? [{ provider: 'youtube-channel', externalId: cid }] : [],
        },
      ]
    })
    if (!rows.length && !listens.length) throw new AppError(422, 'No se encontraron videos en el archivo')
    return { rows, listens, skipped }
  }
  if (format === 'letterboxd') {
    const src = parseCsv(text)
    need(src, ['Name', 'Year', 'Letterboxd URI'], 'Letterboxd')
    const diary = 'Watched Date' in src[0]
    return {
      skipped,
      rows: src
        .filter(r => r.Name || (skipped++, false))
        .map(r => {
          const day = diary && /^\d{4}-\d\d-\d\d$/.test(r['Watched Date']) ? r['Watched Date'] : null
          return {
            kind: 'movie',
            title: r.Name,
            year: +r.Year || null,
            day,
            event: true,
            status: 'done' as const,
            rating: +r.Rating || null,
            source: 'letterboxd',
            tags: r.Tags
              ? r.Tags.split(',')
                  .map(t => t.trim())
                  .filter(Boolean)
              : [],
            dedupeKey: `letterboxd:${norm(r.Name)}:${r.Year}:${day ?? 'x'}`,
          }
        }),
    }
  }
  if (format === 'goodreads') {
    const src = parseCsv(text)
    need(src, ['Title', 'Author', 'Exclusive Shelf'], 'Goodreads')
    return {
      skipped,
      rows: src.map(r => {
        const read = r['Exclusive Shelf'] === 'read',
          pages = +r['Number of Pages'] || null,
          day = r['Date Read']?.replace(/\//g, '-') || null
        return {
          kind: 'book',
          title: r.Title.replace(/\s*\([^()]*#[^()]*\)$/, ''),
          creator: r.Author,
          year: +r['Original Publication Year'] || +r['Year Published'] || null,
          total: pages,
          number: read ? (pages ?? 1) : null,
          numberFrom: read ? 1 : null,
          day,
          event: read,
          status: read ? 'done' : r['Exclusive Shelf'] === 'currently-reading' ? 'active' : 'planned',
          rating: +r['My Rating'] || null,
          notes: r['My Review'] || null,
          source: 'goodreads',
          dedupeKey: `goodreads:${r['Book Id'] || norm(r.Title)}`,
        }
      }),
    }
  }
  if (format === 'trakt') return trakt(text)
  if (format === 'jellyfin') return jellyfin(text)
  if (format === 'spotify') return spotify(text)
  if (format === 'listenbrainz') return brainz(text)
  // MyAnimeList (XML)
  const anime = text.includes('<anime>'),
    blocks = [...text.matchAll(anime ? /<anime>([\s\S]*?)<\/anime>/g : /<manga>([\s\S]*?)<\/manga>/g)].map(m => m[1])
  if (!blocks.length)
    throw new AppError(422, 'No parece una exportación de MyAnimeList. Si termina en .gz, descomprímela primero')
  const tag = (b: string, t: string) =>
    new RegExp(`<${t}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${t}>`).exec(b)?.[1].trim() ?? ''
  const ST: Record<string, Status> = {
    completed: 'done',
    watching: 'active',
    reading: 'active',
    'on-hold': 'paused',
    dropped: 'dropped',
  }
  return {
    skipped,
    rows: blocks
      .map(b => {
        const n = +tag(b, anime ? 'my_watched_episodes' : 'my_read_chapters') || 0,
          id = tag(b, anime ? 'series_animedb_id' : 'manga_mangadb_id'),
          status = ST[tag(b, 'my_status').toLowerCase()] ?? 'planned',
          fin = tag(b, 'my_finish_date')
        return {
          kind: anime ? 'anime' : 'manga',
          title: tag(b, anime ? 'series_title' : 'manga_title'),
          total: +tag(b, anime ? 'series_episodes' : 'manga_chapters') || null,
          number: n || null,
          numberFrom: n ? 1 : null,
          event: n > 0,
          day: status === 'done' && /^\d{4}-\d\d-\d\d$/.test(fin) && !fin.includes('-00') ? fin : null,
          status,
          rating: +tag(b, 'my_score') / 2 || null,
          source: 'myanimelist',
          externalIds: [{ provider: `mal-${anime ? 'anime' : 'manga'}`, externalId: id }],
          dedupeKey: `mal:${anime ? 'a' : 'm'}:${id}:${n}`,
        }
      })
      .filter(r => r.title),
  }
}

const plain = (title: unknown) => String(title).replace(/^(Watched|Has visto|Viste|Se ha visto) /, '')

/** Menos de medio minuto es haberla saltado. Es el mismo corte que usa Spotify para contar una reproducción. */
const HEARD = 30_000
/**
 * Los dos archivos que entrega Spotify: el del último año y el historial ampliado. Traen también dirección IP,
 * país y equipo; nada de eso se lee. Lo oído en sesión privada se respeta y se deja fuera.
 */
function spotify(text: string): { rows: ImportRow[]; listens: Listen[]; skipped: number } {
  let src: any
  try {
    src = JSON.parse(text)
  } catch {
    throw new AppError(422, 'El archivo no es JSON válido')
  }
  if (!Array.isArray(src) || !src.some(x => x && ('ms_played' in x || 'msPlayed' in x)))
    throw new AppError(422, 'No parece el historial de Spotify. Sube los archivos que empiezan con Streaming_History')
  let skipped = 0
  const listens: Listen[] = [],
    rows: ImportRow[] = []
  for (const x of src) {
    const ms = Number(x?.ms_played ?? x?.msPlayed),
      // El archivo corto dice "2026-03-01 14:05", en hora universal.
      end = Date.parse(x?.ts ?? (x?.endTime ? `${String(x.endTime).replace(' ', 'T')}:00Z` : '')),
      track = x?.master_metadata_track_name ?? x?.trackName,
      artist = x?.master_metadata_album_artist_name ?? x?.artistName,
      show = x?.episode_show_name ?? x?.podcastName,
      episode = x?.episode_name ?? x?.episodeName
    if (!(ms >= HEARD) || Number.isNaN(end) || x.incognito_mode || !((track && artist) || (show && episode))) {
      skipped++
      continue
    }
    const at = new Date(end - ms).toISOString()
    if (track && artist)
      listens.push({
        at,
        title: track,
        artist,
        album: x.master_metadata_album_album_name ?? null,
        seconds: ms / 1000,
        // El archivo corto solo da el minuto: como fuente aparte, no se cuenta otra vez al traer el completo.
        ...(!x.ts && { source: 'spotify-year' }),
      })
    else
      rows.push({
        kind: 'podcast',
        title: show,
        label: episode,
        at,
        minutes: Math.round(ms / 6e4) || 1,
        event: true,
        status: 'active',
        platform: 'Spotify',
        source: 'spotify',
      })
  }
  if (!rows.length && !listens.length) throw new AppError(422, 'No hay nada que importar en ese archivo')
  return { rows, listens, skipped }
}
/** La exportación de ListenBrainz: una reproducción por línea. */
function brainz(text: string): { rows: ImportRow[]; listens: Listen[]; skipped: number } {
  let skipped = 0
  const listens = text.split('\n').flatMap((line): Listen[] => {
    if (!line.trim()) return []
    try {
      const l = fromListen(JSON.parse(line))
      if (l?.at) return [l]
    } catch {
      /* se cuenta abajo */
    }
    skipped++
    return []
  })
  if (!listens.length) throw new AppError(422, 'No parece la exportación de ListenBrainz')
  return { rows: [], listens, skipped }
}

/** Trakt entrega varios JSON con la misma forma que su API: historial, calificaciones y lista de pendientes. */
function trakt(text: string): { rows: ImportRow[]; skipped: number } {
  let src: any
  try {
    src = JSON.parse(text)
  } catch {
    throw new AppError(422, 'El archivo no es JSON válido')
  }
  if (!Array.isArray(src) || !src.some(x => x?.movie || x?.show))
    throw new AppError(
      422,
      'No parece una exportación de Trakt. Sube los archivos de historial, calificaciones o lista',
    )
  let skipped = 0
  const rows = src.flatMap((x): ImportRow[] => {
    const film = x?.movie,
      m = film ?? x?.show,
      ep = x?.episode
    // Una temporada calificada no tiene dónde guardarse sin inventar registros.
    if (!m?.title || x.type === 'season' || x.season?.ids || (ep && !x.watched_at)) return (skipped++, [])
    const ids = m.ids ?? {},
      kind = film ? 'movie' : 'tv',
      rating = !ep && Number(x.rating) >= 1 ? Math.min(5, Number(x.rating) / 2) : null
    const base = {
      kind,
      title: String(m.title),
      year: Number(m.year) || null,
      source: 'trakt',
      externalIds: [
        ids.tmdb && { provider: 'tmdb', externalId: `${kind}/${ids.tmdb}` },
        ids.imdb && { provider: 'imdb', externalId: String(ids.imdb) },
        ids.tvdb && !film && { provider: 'tvdb', externalId: String(ids.tvdb) },
      ].filter(Boolean) as { provider: string; externalId: string }[],
    }
    if (x.watched_at && (film || ep)) {
      if (Number.isNaN(Date.parse(x.watched_at))) return (skipped++, [])
      return [
        {
          ...base,
          event: true,
          status: film ? 'done' : 'active',
          at: x.watched_at,
          season: ep ? Number(ep.season) : null,
          number: ep ? Number(ep.number) : null,
          label: ep?.title ?? null,
          dedupeKey: `trakt:${x.id ?? `${ids.trakt}:${ep?.season ?? ''}:${ep?.number ?? ''}:${x.watched_at}`}`,
        },
      ]
    }
    return [{ ...base, event: false, rating, status: rating && film ? 'done' : 'planned' }]
  })
  if (!rows.length) throw new AppError(422, 'No hay nada que importar en ese archivo')
  return { rows, skipped }
}

/** Lo ya visto en Jellyfin, tal como lo da su API. Sin clave propia: la misma que forma el aviso en vivo, para no repetir. */
function jellyfin(text: string): { rows: ImportRow[]; skipped: number } {
  let src: any
  try {
    src = JSON.parse(text)
  } catch {
    throw new AppError(422, 'El archivo no es JSON válido')
  }
  if (!Array.isArray(src)) throw new AppError(422, 'No parece el historial de Jellyfin')
  let skipped = 0
  const rows = src.flatMap((x): ImportRow[] => {
    const film = x?.Type === 'Movie',
      title = film ? x.Name : x?.SeriesName,
      seen = x?.UserData?.LastPlayedDate,
      at = seen && !Number.isNaN(Date.parse(seen)) ? new Date(seen).toISOString() : null
    if (!title || !x.UserData?.Played || (!film && (x.Type !== 'Episode' || x.IndexNumber == null)))
      return (skipped++, [])
    const ids = film ? (x.ProviderIds ?? {}) : {}
    return [
      {
        kind: film ? 'movie' : 'tv',
        title: String(title),
        year: film ? Number(x.ProductionYear) || null : null,
        season: film ? null : Number(x.ParentIndexNumber ?? 1),
        number: film ? null : Number(x.IndexNumber),
        label: film ? null : (x.Name ?? null),
        event: true,
        status: film ? 'done' : 'active',
        at,
        platform: 'Jellyfin',
        source: 'jellyfin',
        minutes: x.RunTimeTicks ? Math.round(x.RunTimeTicks / 6e8) || null : null,
        externalIds: [
          ids.Tmdb && { provider: 'tmdb', externalId: `movie/${ids.Tmdb}` },
          ids.Imdb && { provider: 'imdb', externalId: String(ids.Imdb) },
        ].filter(Boolean) as { provider: string; externalId: string }[],
      },
    ]
  })
  if (!rows.length) throw new AppError(422, 'Ese usuario no tiene nada marcado como visto')
  return { rows, skipped }
}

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
  })
  return out
}
