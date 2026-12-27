import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { hashPassword } from '../core/auth.ts'
import { openDb } from '../core/db.ts'
import { openRegistry } from './registry.ts'

// Lo que hace quien opera la nube, desde la terminal. No hay panel: sería otra puerta que cuidar.
const root = process.env.DATA_DIR ?? 'data',
  [order, handle = ''] = process.argv.slice(2)
if (!existsSync(join(root, 'cloud.db')) && order !== 'invitar') {
  console.error('Aquí no hay una nube de Voyen')
  process.exit(1)
}
const r = openRegistry(root)
const must = <T>(v: T) => {
  if (v) return v
  console.error('Esa cuenta no existe')
  process.exit(1)
}
switch (order) {
  case 'invitar':
    console.log(r.invite(Number(handle) || 7))
    break
  case 'cuentas':
    for (const h of r.list())
      console.log(
        `${h.handle}\t${h.createdAt.slice(0, 10)}\t${h.seenAt.slice(0, 10)}${h.suspended ? '\tsuspendida' : ''}`,
      )
    break
  case 'suspender':
  case 'reanudar':
    must(r.suspend(handle, order === 'suspender'))
    break
  case 'clave': {
    // Sin correo no hay otra forma de recuperarla. Cierra las sesiones que hubiera.
    const h = must(r.find(handle))!,
      db = openDb(join(root, 'homes', h.dir, 'voyen.db')),
      next = randomBytes(12).toString('base64url')
    const hash = await hashPassword(next)
    db.tx(() => {
      const { id } = db.get("select id from users where role='admin' order by id")!
      db.run('update users set password_hash=? where id=?', hash, id)
      db.run('delete from sessions where user_id=?', id)
    })
    db.close()
    console.log(next)
    break
  }
  default:
    console.log('Uso: cli.ts invitar [días] | cuentas | clave <cuenta> | suspender <cuenta> | reanudar <cuenta>')
}
r.close()
