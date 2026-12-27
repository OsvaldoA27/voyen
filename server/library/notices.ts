import { type DB, now } from '../core/db.ts'
import { safeGet } from '../core/net.ts'
import { localDay } from '../core/text.ts'

type Airing = {
  id: number
  kind: string
  title: string
  season: number
  number: number
  episode: string | null
  date: string
}
const airing = (db: DB, userId: number, from: string, to: string) =>
  db.all(
    `select w.id,w.kind,w.title,u.season,u.number,iif(json_extract(us.settings,'$.hideTitles'),null,u.title) episode,u.air_date date from units u join works w on w.id=u.work_id
    join entries e on e.work_id=w.id and e.user_id=? join users us on us.id=e.user_id where e.status in ('active','planned') and u.season>0 and u.air_date between ? and ?
    order by u.air_date,w.title,u.number limit 2000`,
    userId,
    from,
    to,
  ) as Airing[]
const label = (a: Airing) =>
  `${a.title} ${a.kind === 'tv' ? `T${a.season} E${a.number}` : a.number}${a.episode ? `: ${a.episode}` : ''}`

// ---------- Calendario (iCalendar) ----------

const text = (s: string) => s.replace(/\\/g, '\\\\').replace(/[;,]/g, '\\$&').replace(/\r?\n/g, '\\n')
/** RFC 5545: ninguna línea pasa de 75 bytes y no se parte un carácter a la mitad. */
const fold = (line: string) => {
  const out: string[] = []
  let cur = '',
    size = 0
  for (const ch of line) {
    const n = Buffer.byteLength(ch)
    if (size + n > 74) {
      out.push(cur)
      cur = ''
      size = 1
    }
    cur += ch
    size += n
  }
  return [...out, cur].join('\r\n ')
}
export function calendar(db: DB, userId: number) {
  const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10),
    stamp = now().replace(/[-:]|\.\d+/g, '')
  const events = airing(db, userId, day(-30), day(365)).flatMap(a => [
    'BEGIN:VEVENT',
    `UID:${a.id}-${a.season}-${a.number}@voyen`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${a.date.replace(/-/g, '')}`,
    `SUMMARY:${text(label(a))}`,
    'TRANSP:TRANSPARENT',
    'END:VEVENT',
  ])
  return (
    ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Voyen//ES', 'X-WR-CALNAME:Voyen', ...events, 'END:VCALENDAR']
      .map(fold)
      .join('\r\n') + '\r\n'
  )
}

// ---------- Avisos ----------

/** ntfy recibe texto; Discord y Gotify piden su propio JSON. */
export function noticeBody(url: string, msg: string) {
  const u = new URL(url)
  if (/(^|\.)discord(app)?\.com$/.test(u.hostname))
    return {
      type: 'application/json',
      body: JSON.stringify({ content: msg.slice(0, 1900), allowed_mentions: { parse: [] } }),
    }
  if (u.pathname.endsWith('/message') && u.searchParams.has('token'))
    return { type: 'application/json', body: JSON.stringify({ title: 'Voyen', message: msg }) }
  return { type: 'text/plain; charset=utf-8', body: msg }
}
export const send = (url: string, msg: string) => safeGet(url, { maxBytes: 1e5, post: noticeBody(url, msg) })

/** Una vez al día, a partir de las 9 de tu mañana, avisa lo que sale hoy. */
export async function dailyNotices(
  db: DB,
  at = new Date(),
  post: (url: string, msg: string) => Promise<unknown> = send,
) {
  let sent = 0
  for (const u of db.all("select id,settings from users where json_extract(settings,'$.notifyUrl')<>''")) {
    const s = JSON.parse(u.settings),
      tz = s.tz || 'UTC',
      today = localDay(at.toISOString(), tz),
      hour = +new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: tz }).format(at)
    if (hour < 9 || s.notifiedDay === today) continue
    const list = airing(db, u.id, today, today)
    try {
      if (list.length) {
        const more = list.length > 15 ? `\n+${list.length - 15}` : ''
        await post(
          s.notifyUrl,
          `${s.lang === 'en' ? 'Out today' : 'Sale hoy'}\n${list.slice(0, 15).map(label).join('\n')}${more}`,
        )
        sent++
      }
      db.run("update users set settings=json_set(settings,'$.notifiedDay',?) where id=?", today, u.id)
    } catch (e) {
      // En un solo renglón: el mensaje puede traer texto del servidor de avisos.
      console.error('Aviso no enviado:', (e as Error).message.replace(/[\r\n]+/g, ' '))
    }
  }
  return sent
}
