// Agrega una familia a la demo: perfiles, pendientes compartidos, una lista y una recomendación.
// Lo llama demo.ts. En una demo ya creada: DATA_DIR=data-demo node scripts/demo-family.ts
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { type DB, now, openDb } from '../server/core/db.ts'
import { itemOf } from '../server/sources/jobs.ts'
import { ensureEntry, saveWork } from '../server/library/works.ts'
import { logEvent } from '../server/library/events.ts'
import { addToList, createList, noteInList } from '../server/library/lists.ts'
import { suggest } from '../server/social/together.ts'

export function family(db: DB) {
  if (db.get('select count(*) n from users')!.n !== 1) throw new Error('Esta demo ya tiene familia')
  const settings = JSON.stringify({ tz: 'America/Mexico_City', lang: 'es', region: 'MX', shareHome: 'planned' })
  const person = (name: string, role: string, color: number) =>
    Number(
      db.run(
        "insert into users(username,name,role,color,password_hash,settings,created_at) values(?,?,?,?,'',?,?)",
        name.toLowerCase(),
        name,
        role,
        color,
        settings,
        now(),
      ).lastInsertRowid,
    )
  const lucia = person('Lucía', 'member', 1),
    mateo = person('Mateo', 'child', 3)
  const mine = (q: string) =>
    db.get('select w.id from works w where w.user_id=1 and w.title like ? order by w.id', `${q}%`)?.id as number
  const copy = (q: string, uid: number, status: 'planned' | 'done', rating?: number, days = 0) => {
    const from = mine(q)
    if (!from) return 0
    const { ids, ...d } = itemOf(db, from),
      id = saveWork(db, uid, { ...d, also: ids })
    ensureEntry(db, uid, id, status)
    db.run('update works set refreshed_at=? where id=?', now(), id)
    if (status === 'done') logEvent(db, uid, id, { at: new Date(Date.now() - days * 864e5).toISOString() })
    if (rating) db.run('update entries set rating=? where work_id=?', rating, id)
    return id
  }
  // Demo quiere volver a decidir: películas pendientes en común.
  for (const [title, year, runtime] of [
    ['El castillo ambulante', 2004, 119],
    ['Los siete samuráis', 1954, 207],
    ['Mi vecino Totoro', 1988, 86],
    ['Cinema Paradiso', 1988, 124],
  ] as const) {
    const id = saveWork(db, 1, { kind: 'movie', title, year, runtime })
    ensureEntry(db, 1, id, 'planned')
  }
  for (const q of ['El castillo', 'Mi vecino', 'Cinema']) copy(q, lucia, 'planned')
  copy('Mi vecino', mateo, 'planned')
  copy('Coco', mateo, 'done', 5, 12)
  const perfect = copy('Perfect Days', lucia, 'done', 5, 3)
  copy('Roma', lucia, 'done', 4.5, 40)
  if (perfect) suggest(db, lucia, perfect, [1], 'La vi el domingo y pensé en ti')
  const list = createList(db, 1, 'Para una tarde de lluvia', 'De la más corta a la más larga.')
  for (const [q, note] of [
    ['Mi vecino', 'Para empezar tranquilos'],
    ['Coco', 'Con pañuelos'],
    ['Perfect Days', ''],
    ['Interstellar', 'Si la lluvia sigue'],
  ] as const)
    if (mine(q)) {
      addToList(db, 1, list, mine(q))
      if (note) noteInList(db, 1, list, mine(q), note)
    }
  db.run(
    "update users set settings=json_set(settings,'$.shareHome','planned','$.goals',json(?)) where id=1",
    JSON.stringify({ movie: 24, book: 6 }),
  )
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.DATA_DIR || process.env.DATA_DIR === 'data')
    throw new Error('Define DATA_DIR con la carpeta de la demo')
  const db = openDb(join(process.env.DATA_DIR, 'voyen.db'))
  family(db)
  db.close()
}
