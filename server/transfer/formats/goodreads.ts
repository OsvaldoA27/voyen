import { norm } from '../../core/text.ts'
import { parseCsv, need, type Parsed } from './common.ts'

export function goodreads(text: string): Parsed {
  const src = parseCsv(text)
  need(src, ['Title', 'Author', 'Exclusive Shelf'], 'Goodreads')
  return {
    skipped: 0,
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
