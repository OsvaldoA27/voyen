import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { AppError } from '../core/errors.ts'
import { now } from '../core/db.ts'

// El directorio de la nube: qué cuentas hay y qué invitaciones quedan. Lo que cada quien registra no está aquí,
// sino en su propia carpeta y su propia base.

const sha = (s: string) => createHash('sha256').update(s).digest('hex')
/** Nombres que alguien confundiría con el servicio mismo, o que un proxy suele usar. */
const RESERVED =
  /^(www|api|app|admin|root|mail|smtp|imap|ftp|ns\d*|cdn|static|assets|status|support|soporte|ayuda|help|blog|docs|legal|login|entrar|crear|voyen|test|localhost)$/
export type Home = {
  handle: string
  dir: string
  createdAt: string
  seenAt: string
  suspended: boolean
}

export function openRegistry(root: string) {
  mkdirSync(root, { recursive: true })
  const db = new DatabaseSync(join(root, 'cloud.db'))
  db.exec(`pragma journal_mode=wal; pragma busy_timeout=5000;
    create table if not exists homes (
      handle text primary key, dir text not null unique, created_at text not null, seen_at text not null,
      suspended integer not null default 0, closed_at text
    );
    create table if not exists invites (code_hash text primary key, expires_at text not null, used_by text);`)
  const home = (r: any): Home => ({
    handle: r.handle,
    dir: r.dir,
    createdAt: r.created_at,
    seenAt: r.seen_at,
    suspended: !!r.suspended,
  })
  return {
    find(handle: string) {
      const r = db.prepare('select * from homes where handle=? and closed_at is null').get(handle)
      return r ? home(r) : null
    },
    list: () => db.prepare('select * from homes where closed_at is null order by created_at').all().map(home),
    /** Las que se cerraron: de ellas no debe quedar carpeta. */
    gone: () => db.prepare('select * from homes where closed_at is not null').all().map(home),
    invite(days = 7) {
      const code = randomBytes(9).toString('base64url')
      db.prepare('insert into invites(code_hash,expires_at) values(?,?)').run(
        sha(code),
        new Date(Date.now() + days * 864e5).toISOString(),
      )
      return code
    },
    /** Gasta la invitación y aparta el nombre a la vez: dos solicitudes juntas no pueden usar la misma. */
    claim(code: string, handle: string, max: number): Home {
      if (RESERVED.test(handle)) throw new AppError(409, 'Ese nombre no está disponible')
      const dir = randomBytes(12).toString('hex'),
        t = now()
      db.exec('begin immediate')
      try {
        const ok = db
          .prepare('update invites set used_by=? where code_hash=? and used_by is null and expires_at>?')
          .run(handle, sha(code.trim()), t).changes
        if (!ok) throw new AppError(403, 'Esa invitación no existe, ya se usó o venció')
        if ((db.prepare('select count(*) n from homes where closed_at is null').get() as { n: number }).n >= max)
          throw new AppError(409, 'Ya no hay lugar para más cuentas')
        // Una cuenta cerrada conserva apartado su nombre: quien la seguía no debe acabar leyendo a otra persona.
        if (db.prepare('select 1 from homes where handle=?').get(handle))
          throw new AppError(409, 'Ese nombre no está disponible')
        db.prepare('insert into homes(handle,dir,created_at,seen_at) values(?,?,?,?)').run(handle, dir, t, t)
        db.exec('commit')
      } catch (e) {
        db.exec('rollback')
        throw e
      }
      return { handle, dir, createdAt: t, seenAt: t, suspended: false }
    },
    /** Si no se pudo terminar de crear, la invitación vuelve a servir. */
    release(handle: string) {
      db.prepare('delete from homes where handle=?').run(handle)
      db.prepare('update invites set used_by=null where used_by=?').run(handle)
    },
    seen: (handle: string) => void db.prepare('update homes set seen_at=? where handle=?').run(now(), handle),
    suspend: (handle: string, on: boolean) =>
      !!db.prepare('update homes set suspended=? where handle=? and closed_at is null').run(+on, handle).changes,
    closed: (handle: string) => void db.prepare('update homes set closed_at=? where handle=?').run(now(), handle),
    close: () => db.close(),
  }
}
export type Registry = ReturnType<typeof openRegistry>
