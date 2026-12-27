import type { DB } from './db.ts'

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
