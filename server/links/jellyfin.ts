import { z } from 'zod'
import type { DB } from '../core/db.ts'
import { kindOf } from '../library/library.ts'
import type { Service } from './index.ts'
import { jellyfinUser } from './media.ts'
import { localDay, norm } from '../core/text.ts'
import { Server } from './lan.ts'

type Config = { url: string; user: string; key: string }
/** `sent` es lo que ya se marcó: si lo desmarcas en Jellyfin, no se vuelve a marcar. */
type Cursor = { event: number; day: string; sent: string[] }
const PAGE = 500

/** La obra tuya que es ese elemento. Dos posibles es duda, y ante la duda no se marca nada. */
function matcher(db: DB, user: number, film: boolean) {
  const works = db.all(
    `select w.id,w.kind,w.year from works w join entries e on e.work_id=w.id and e.user_id=?
      where w.kind in (${film ? "'movie'" : "'tv','anime'"})`,
    user,
  )
  const byId = new Map(works.map(w => [w.id as number, w])),
    ids = new Map<string, number>(),
    names = new Map<string, Set<number>>()
  for (const x of db.all('select work_id,provider,external_id from external_ids'))
    if (byId.has(x.work_id)) ids.set(`${x.provider}:${x.external_id}`, x.work_id)
  for (const a of db.all('select work_id,norm from aliases'))
    if (byId.has(a.work_id)) names.set(a.norm, (names.get(a.norm) ?? new Set()).add(a.work_id))
  return (item: any) => {
    const p = item.ProviderIds ?? {}
    for (const k of [
      p.Tmdb && `tmdb:${film ? 'movie' : 'tv'}/${p.Tmdb}`,
      p.Imdb && `imdb:${p.Imdb}`,
      p.Tvdb && `tvdb:${p.Tvdb}`,
    ])
      if (k && ids.has(k)) return byId.get(ids.get(k)!)!
    const same = [...(names.get(norm(String(item.Name ?? ''))) ?? [])]
      .map(id => byId.get(id)!)
      .filter(w => !w.year || !item.ProductionYear || Math.abs(w.year - item.ProductionYear) <= 1)
    return same.length === 1 ? same[0] : null
  }
}

/**
 * ponytail: lo anotado sin fecha queda en Jellyfin con la de hoy, que es lo que pone cuando no se le da una.
 * Al revés que los demás: marca como visto en Jellyfin lo que se anotó aquí. Nunca desmarca ni borra.
 */
export const jellyfin: Service<Config> = {
  config: z.object({
    url: Server,
    user: z.string().trim().min(1).max(100),
    key: z.string().trim().min(10).max(200),
  }),
  secret: ['key'],
  local: true,
  async check(c) {
    const { who } = await jellyfinUser(c.url, c.key, c.user)
    return `${who.Name} en ${new URL(c.url).host}`
  },
  async sync({ db, user, config, cursor, save }) {
    const old = JSON.parse(cursor || '{"event":0,"day":"","sent":[]}') as Cursor,
      event = db.get('select max(id) n from events where user_id=?', user)?.n ?? 0,
      day = localDay(new Date().toISOString(), 'UTC')
    // Sin nada nuevo se revisa una vez al día, por lo que se haya agregado a Jellyfin.
    if (event === old.event && day === old.day) return
    const { get, who } = await jellyfinUser(config.url, config.key, config.user),
      base = `/Users/${encodeURIComponent(who.Id)}`,
      sent = new Set(old.sent)
    async function* items(query: string) {
      const all: any[] = []
      // Se leen todas antes de marcar: marcar cambia la lista de lo no visto y se saltaría páginas.
      for (let from = 0; from < 1e5; from += PAGE) {
        const { Items = [] } = await get(`${base}/Items?Recursive=true&${query}&StartIndex=${from}&Limit=${PAGE}`)
        all.push(...Items)
        if (Items.length < PAGE) break
      }
      yield* all
    }
    const mark = async (id: string, at: string | null) => {
      await get(`${base}/PlayedItems/${encodeURIComponent(id)}${at ? `?datePlayed=${encodeURIComponent(at)}` : ''}`, {})
      sent.add(id)
      // Se guarda uno por uno: si se corta, lo marcado no se repite.
      save(JSON.stringify({ ...old, sent: [...sent] }))
    }
    const film = matcher(db, user, true)
    for await (const m of items('IncludeItemTypes=Movie&IsPlayed=false&Fields=ProviderIds')) {
      const w = !sent.has(m.Id) && film(m),
        e = w && db.get('select max(at) at,count(*) n from events where user_id=? and work_id=?', user, w.id)
      if (e && e.n) await mark(m.Id, e.at)
    }
    const show = matcher(db, user, false)
    for await (const s of items('IncludeItemTypes=Series&Fields=ProviderIds')) {
      const w = show(s)
      if (!w) continue
      const ev = db.all(
          'select season,number_from f,number n,at from events where user_id=? and work_id=? and number is not null order by at desc',
          user,
          w.id,
        ),
        episodic = kindOf(db, w.kind).mode === 'episodes',
        top = Math.max(0, ...ev.map(e => e.n as number))
      if (!ev.length) continue
      for await (const x of items(`ParentId=${encodeURIComponent(s.Id)}&IncludeItemTypes=Episode&IsPlayed=false`)) {
        if (sent.has(x.Id) || x.IndexNumber == null) continue
        const season = x.ParentIndexNumber ?? 1,
          hit = ev.find(
            e => (!episodic || (e.season ?? 1) === season) && x.IndexNumber >= (e.f ?? e.n) && x.IndexNumber <= e.n,
          )
        // ponytail: el anime que se cuenta corrido solo se compara con la temporada 1 de Jellyfin.
        if (episodic ? hit : season === 1 && x.IndexNumber <= top) await mark(x.Id, hit?.at ?? null)
      }
    }
    save(JSON.stringify({ event, day, sent: [...sent] }))
  },
}
