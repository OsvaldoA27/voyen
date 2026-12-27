import { AppError } from '../../core/errors.ts'
import type { ImportRow } from './common.ts'

/** Lo ya visto en Jellyfin, tal como lo da su API. Sin clave propia: la misma que forma el aviso en vivo, para no repetir. */
export function jellyfin(text: string): { rows: ImportRow[]; skipped: number } {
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
