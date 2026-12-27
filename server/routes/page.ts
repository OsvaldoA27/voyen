import { type DB } from '../core/db.ts'
import { codeIn, shared } from '../social/shares.ts'

const esc = (s: string) => s.replace(/[&<>"']/g, x => `&#${x.charCodeAt(0)};`)
/** La página que se entrega. En un enlace compartido lleva el título y la imagen que leen WhatsApp, Discord y demás. */
export function page(db: DB, html: string, url: URL) {
  html = html.replace('"/og.jpg"', `"${url.origin}/og.jpg"`)
  const code = url.pathname.startsWith('/c/') && codeIn(url.pathname)
  if (!code) return html
  let d
  try {
    d = shared(db, code)
  } catch {
    return html
  }
  const title = d.kind === 'year' ? `${d.by ? `${d.by}, ` : ''}${d.title}` : d.title,
    about =
      d.message ||
      (d.kind === 'work'
        ? (d.items[0].summary ?? '')
        : d.items
            .slice(0, 5)
            .map(i => i.title)
            .join(', ')),
    meta = {
      'og:title': title,
      'og:description': about.slice(0, 200),
      'og:image': `${url.origin}/api/public/${code}/card.jpg`,
    }
  html = html
    .replace(/<title>[^<]*<\/title>/, () => `<title>${esc(title)} · Voyen</title>`)
    .replace('</head>', () => '<meta name="robots" content="noindex, nofollow" />\n</head>')
  for (const [k, v] of Object.entries(meta))
    html = html.replace(new RegExp(`(<meta\\s+property="${k}"\\s+content=")[^"]*`), (_, a) => a + esc(v))
  return html
}
