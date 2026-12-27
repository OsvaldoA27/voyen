import { AppError } from '../../core/errors.ts'
import { fetchJson } from '../../core/net.ts'
import { stripHtml } from '../../core/text.ts'
import { places } from '../places.ts'
import { type Provider, enc } from './common.ts'

export const openlibrary: Provider = {
  name: 'Open Library',
  kinds: ['book', 'audiobook', 'comic'],
  credit: { text: 'Datos de libros de Open Library', url: 'https://openlibrary.org' },
  async search(q, kind) {
    const r = await fetchJson(
      `https://openlibrary.org/search.json?q=${enc(q)}&limit=12&fields=key,title,author_name,cover_i,first_publish_year`,
    )
    return r.docs.map((d: any) => ({
      provider: 'openlibrary',
      externalId: d.key.split('/').pop(),
      kind,
      title: d.title,
      subtitle: d.author_name?.slice(0, 2).join(', '),
      year: d.first_publish_year,
      coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : null,
    }))
  },
  async details(id, kind) {
    if (!/^OL\d+W$/.test(id)) throw new AppError(422, 'Identificador no válido')
    const r = await fetchJson(
      `https://openlibrary.org/search.json?q=key:/works/${id}&limit=1&fields=key,title,author_name,cover_i,first_publish_year,number_of_pages_median,subject,ebook_access,ia,id_project_gutenberg`,
    )
    const d = r.docs[0]
    if (!d) throw new AppError(404, 'Open Library no tiene ese libro')
    const free = d.ebook_access === 'public' && (d.ia as string[] | undefined)?.find(x => !/0000|^(isbn|bwb)_/.test(x))
    const w = await fetchJson(`https://openlibrary.org/works/${id}.json`).catch(() => ({}))
    return {
      provider: 'openlibrary',
      externalId: id,
      kind,
      title: d.title,
      year: d.first_publish_year,
      creator: d.author_name?.slice(0, 3).join(', '),
      coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : null,
      summary: stripHtml(typeof w.description === 'string' ? w.description : w.description?.value),
      total: kind === 'book' ? d.number_of_pages_median : null,
      genres: (d.subject ?? []).slice(0, 5),
      links: [{ label: 'Open Library', url: `https://openlibrary.org/works/${id}` }],
      // Solo libros de lectura libre. Los escaneos con «0000» en la clave son de préstamo.
      watch: places([
        d.id_project_gutenberg?.[0] && {
          name: 'Project Gutenberg',
          url: `https://www.gutenberg.org/ebooks/${enc(d.id_project_gutenberg[0])}`,
        },
        free && { name: 'Internet Archive', url: `https://archive.org/details/${enc(free)}` },
      ]),
    }
  },
}
