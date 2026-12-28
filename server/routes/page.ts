import { type DB } from '../core/db.ts'
import { publicProfile } from '../social/profile.ts'
import { codeIn, shared } from '../social/shares.ts'

const esc = (s: string) => s.replace(/[&<>"']/g, x => `&#${x.charCodeAt(0)};`)
type Meta = { title: string; about: string; image: string; index: boolean; feed?: string }
/** Lo que un enlace dice de sí mismo, o nada si ya no existe. */
function metaOf(db: DB, path: string): Meta | null {
  const code = path.startsWith('/c/') && codeIn(path),
    handle = /^\/u\/([a-z0-9-]{3,30})\/?$/i.exec(path)?.[1]
  try {
    if (handle) {
      const d = publicProfile(db, handle),
        titles = d.works.slice(0, 5).map(w => w.title)
      return {
        title: d.name,
        about: d.bio || titles.join(', '),
        image: `/api/public/u/${d.handle}/card.jpg`,
        index: d.index,
        feed: `/api/public/u/${d.handle}/feed.xml`,
      }
    }
    if (!code) return null
    const d = shared(db, code)
    return {
      title: d.kind === 'year' ? `${d.by ? `${d.by}, ` : ''}${d.title}` : d.title,
      about:
        d.message ||
        (d.kind === 'work'
          ? (d.items[0].summary ?? '')
          : d.items
              .slice(0, 5)
              .map(i => i.title)
              .join(', ')),
      image: `/api/public/${code}/card.jpg`,
      index: false,
    }
  } catch {
    return null
  }
}
/** La página que se entrega. En un enlace compartido lleva el título y la imagen que leen WhatsApp, Discord y demás. */
export function page(db: DB, html: string, url: URL) {
  html = html.replace('"/og.jpg"', `"${url.origin}/og.jpg"`)
  const m = metaOf(db, url.pathname)
  if (!m) return html
  const meta = { 'og:title': m.title, 'og:description': m.about.slice(0, 200), 'og:image': url.origin + m.image }
  html = html
    .replace(/<title>[^<]*<\/title>/, () => `<title>${esc(m.title)} · Voyen</title>`)
    .replace(
      '</head>',
      () =>
        `${m.index ? '' : '<meta name="robots" content="noindex, nofollow" />\n'}${m.feed ? `<link rel="alternate" type="application/atom+xml" title="${esc(m.title)}" href="${m.feed}" />\n` : ''}</head>`,
    )
  for (const [k, v] of Object.entries(meta))
    html = html.replace(new RegExp(`(<meta\\s+property="${k}"\\s+content=")[^"]*`), (_, a) => a + esc(v))
  return html
}
