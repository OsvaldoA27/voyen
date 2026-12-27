import { AppError } from '../../core/errors.ts'
import type { Status } from '../../library/kinds.ts'
import type { Parsed } from './common.ts'

export function myanimelist(text: string): Parsed {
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
    skipped: 0,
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
