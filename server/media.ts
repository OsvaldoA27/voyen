import type { DB } from './db.ts'
import { AppError } from './errors.ts'

// Un servidor de Plex o Jellyfin tiene varios usuarios y una sola conexión con Voyen.
// Aquí se dice de quién es cada uno. Lo que no se ha asignado va a la persona dueña de la conexión.
export type MediaUser = { source: 'plex' | 'jellyfin'; name: string; profile: number | null }
const read = (db: DB): MediaUser[] => JSON.parse(db.get("select value v from config where key='mediaUsers'")?.v ?? '[]')
const write = (db: DB, l: MediaUser[]) =>
  db.run("insert or replace into config values('mediaUsers',?)", JSON.stringify(l))

export const mediaUsers = (db: DB) => read(db)
/** `profile` 0 es "no registrar"; nulo, sin asignar. */
export function assign(db: DB, u: MediaUser) {
  write(db, [...read(db).filter(x => x.source !== u.source || x.name !== u.name), u])
}
/** Al borrar un perfil: su número se puede reutilizar y no debe heredar lo que ve otra persona. */
export const forgetProfile = (db: DB, profile: number) =>
  write(
    db,
    read(db).map(x => (x.profile === profile ? { ...x, profile: null } : x)),
  )
/** A qué perfil va lo que vio este usuario. Nulo significa que se pidió no registrarlo. */
export function route(db: DB, owner: number, source: MediaUser['source'], data: any): number | null {
  const name = String((source === 'plex' ? data?.Account?.title : data?.NotificationUsername) ?? '')
    .trim()
    .slice(0, 80)
  // Solo la conexión de quien administra reparte entre perfiles; la de cualquier otro es suya y de nadie más.
  if (!name || db.get('select role from users where id=?', owner)?.role !== 'admin') return owner
  const known = read(db).find(x => x.source === source && x.name === name)
  if (!known) {
    if (read(db).length < 50) assign(db, { source, name, profile: null })
    return owner
  }
  if (known.profile === 0) return null
  return known.profile && db.get('select 1 from users where id=?', known.profile) ? known.profile : owner
}

/**
 * Lee lo ya visto por un usuario de Jellyfin. Va a una dirección de la red local, así que solo lo puede pedir quien administra;
 * la clave se usa una vez y no se guarda.
 */
export async function jellyfinHistory(server: string, key: string, user: string): Promise<unknown[]> {
  const base = server.replace(/\/+$/, '')
  const get = async (path: string): Promise<any> => {
    let r: Response
    try {
      r = await fetch(base + path, {
        headers: { authorization: `MediaBrowser Token="${key}"`, accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(30_000),
      })
    } catch {
      throw new AppError(502, 'Jellyfin no responde en esa dirección')
    }
    if (!r.ok) {
      await r.body?.cancel()
      throw new AppError(
        422,
        r.status === 401 || r.status === 403 ? 'Jellyfin no aceptó la clave' : `Jellyfin respondió ${r.status}`,
      )
    }
    return r.json().catch(() => {
      throw new AppError(422, 'Esa dirección no es de Jellyfin')
    })
  }
  const users = await get('/Users')
  if (!Array.isArray(users)) throw new AppError(422, 'Esa dirección no es de Jellyfin')
  const who = users.find(u => String(u?.Name).toLowerCase() === user.trim().toLowerCase())
  if (!who)
    throw new AppError(
      422,
      `No existe ese usuario. Hay: ${users
        .map(u => u?.Name)
        .slice(0, 20)
        .join(', ')}`,
    )
  const out: unknown[] = [],
    PAGE = 500
  for (let from = 0; from < 1e5; from += PAGE) {
    const { Items = [] } = await get(
      `/Users/${encodeURIComponent(who.Id)}/Items?Recursive=true&IsPlayed=true&IncludeItemTypes=Movie,Episode&Fields=ProviderIds&SortBy=DatePlayed&StartIndex=${from}&Limit=${PAGE}`,
    )
    for (const {
      Type,
      Name,
      SeriesName,
      ParentIndexNumber,
      IndexNumber,
      ProductionYear,
      ProviderIds,
      RunTimeTicks,
      UserData,
    } of Items)
      out.push({
        Type,
        Name,
        SeriesName,
        ParentIndexNumber,
        IndexNumber,
        ProductionYear,
        ProviderIds,
        RunTimeTicks,
        UserData: { Played: UserData?.Played, LastPlayedDate: UserData?.LastPlayedDate },
      })
    if (Items.length < PAGE) break
  }
  return out
}
