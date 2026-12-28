import { join } from 'node:path'
import type { DB } from './core/db.ts'
import { dailyNotices } from './library/notices.ts'
import { syncAll } from './links/index.ts'
import { refreshFollows } from './social/follow.ts'
import { backup, complete, refreshStale } from './sources/jobs.ts'

export type Place = { db: DB; dataDir: string; keep?: number }
/** Tareas de fondo. `places` se vuelve a pedir en cada vuelta: en la nube las cuentas van y vienen. */
export function schedule(places: () => Iterable<Place>) {
  // Una vuelta larga no se encima con la siguiente, y una cuenta que falla no deja sin turno a las demás.
  const every = (first: number, minutes: number, task: (p: Place) => Promise<unknown>) => {
    let busy = false
    const run = async () => {
      if (busy) return
      busy = true
      try {
        for (const p of places())
          try {
            await task(p)
          } catch (e) {
            console.error('Tarea de fondo:', e)
          }
      } catch (e) {
        console.error('Tarea de fondo:', e)
      } finally {
        busy = false
      }
    }
    setTimeout(run, first * 1000).unref()
    setInterval(run, minutes * 60e3).unref()
  }
  every(60, 6 * 60, async ({ db, dataDir, keep }) => {
    backup(db, join(dataDir, 'backups'), keep)
    await complete(db)
    await refreshStale(db)
  })
  every(15 * 60, 15, ({ db }) => dailyNotices(db))
  every(30, 15, ({ db, dataDir }) => syncAll(db, dataDir))
  every(20 * 60, 20, ({ db }) => refreshFollows(db))
}
