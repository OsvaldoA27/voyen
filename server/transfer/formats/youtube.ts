import type { Listen } from '../../library/music.ts'
import { AppError } from '../../core/errors.ts'
import { youtubeId } from '../../sources/providers/youtube.ts'
import type { ImportRow, Parsed } from './common.ts'

const plain = (title: unknown) => String(title).replace(/^(Watched|Has visto|Viste|Se ha visto) /, '')

export function watched(text: string): Parsed {
  let skipped = 0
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
