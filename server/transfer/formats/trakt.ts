import { AppError } from '../../core/errors.ts'
import type { ImportRow } from './common.ts'

/** Trakt entrega varios JSON con la misma forma que su API: historial, calificaciones y lista de pendientes. */
export function trakt(text: string): { rows: ImportRow[]; skipped: number } {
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
