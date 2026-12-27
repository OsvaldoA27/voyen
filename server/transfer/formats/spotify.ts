import type { Listen } from '../../library/music.ts'
import { AppError } from '../../core/errors.ts'
import type { ImportRow } from './common.ts'

/** Menos de medio minuto es haberla saltado. Es el mismo corte que usa Spotify para contar una reproducción. */
const HEARD = 30_000

/**
 * Los dos archivos que entrega Spotify: el del último año y el historial ampliado. Traen también dirección IP,
 * país y equipo; nada de eso se lee. Lo oído en sesión privada se respeta y se deja fuera.
 */
export function spotify(text: string): { rows: ImportRow[]; listens: Listen[]; skipped: number } {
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
