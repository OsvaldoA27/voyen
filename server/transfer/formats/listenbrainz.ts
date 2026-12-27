import { fromListen } from '../../links/listenbrainz.ts'
import type { Listen } from '../../library/music.ts'
import { AppError } from '../../core/errors.ts'
import type { ImportRow } from './common.ts'

/** La exportación de ListenBrainz: una reproducción por línea. */
export function brainz(text: string): { rows: ImportRow[]; listens: Listen[]; skipped: number } {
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
