import { norm } from '../../core/text.ts'
import { parseCsv, need, type Parsed } from './common.ts'

export function letterboxd(text: string): Parsed {
  let skipped = 0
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
