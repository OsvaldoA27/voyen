import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { type DB, now } from './db.ts'
import { AppError } from './errors.ts'

const kdf = promisify(scrypt) as (p: string, s: Buffer, n: number, o: object) => Promise<Buffer>
const COST = { N: 2 ** 15, r: 8, p: 3, maxmem: 128 * 2 ** 20 }
const DAYS = 90
const sha = (s: string) => createHash('sha256').update(s).digest('hex')

export async function hashPassword(p: string) {
  const salt = randomBytes(16)
  return `${salt.toString('hex')}:${(await kdf(p.normalize(), salt, 32, COST)).toString('hex')}`
}
async function verify(p: string, stored: string) {
  const [salt, hash] = stored.split(':')
  return timingSafeEqual(await kdf(p.normalize(), Buffer.from(salt, 'hex'), 32, COST), Buffer.from(hash, 'hex'))
}

// ponytail: contador en memoria, se reinicia con el servidor; basta para una instancia.
const fails = new Map<string, { n: number; until: number }>()
export async function login(db: DB, username: string, password: string, ip: string) {
  const f = fails.get(ip)
  if (f && f.until < Date.now()) fails.delete(ip)
  else if (f && f.n >= 8) throw new AppError(429, 'Demasiados intentos. Espera 15 minutos')
  // Cuenta antes de verificar: si no, varios intentos simultáneos se saltan el límite.
  fails.set(ip, { n: (fails.get(ip)?.n ?? 0) + 1, until: Date.now() + 15 * 60_000 })
  const u = db.get('select id,password_hash from users where username=?', username)
  // Se calcula siempre el hash para no revelar si el usuario existe.
  const ok = await verify(password, u?.password_hash ?? `${'00'.repeat(16)}:${'00'.repeat(32)}`)
  if (!u || !ok) throw new AppError(401, 'Usuario o contraseña incorrectos')
  fails.delete(ip)
  return openSession(db, u.id)
}
export function openSession(db: DB, userId: number) {
  const token = randomBytes(32).toString('base64url')
  db.run('delete from sessions where expires_at<?', now())
  db.run('insert into sessions values(?,?,?)', sha(token), userId, new Date(Date.now() + DAYS * 864e5).toISOString())
  return { token, maxAge: DAYS * 86400 }
}
export const closeSession = (db: DB, token: string) => db.run('delete from sessions where token_hash=?', sha(token))
export const userBySession = (db: DB, token: string) =>
  db.get('select user_id from sessions where token_hash=? and expires_at>?', sha(token), now())?.user_id as
    number | undefined

export async function changePassword(db: DB, userId: number, current: string, next: string, keep?: string) {
  if (!(await verify(current, db.get('select password_hash h from users where id=?', userId)!.h)))
    throw new AppError(403, 'La contraseña actual no es correcta')
  const h = await hashPassword(next)
  db.tx(() => {
    db.run('update users set password_hash=? where id=?', h, userId)
    db.run('delete from sessions where user_id=? and token_hash<>?', userId, keep ? sha(keep) : '')
  })
}

/** `app` usa la API; `ai-read` y `ai-write` solo sirven en el servidor MCP. */
export const SCOPES = ['app', 'ai-read', 'ai-write'] as const
export type Scope = (typeof SCOPES)[number]
export type Access = { user: number; scope: Scope; name: string }

export function createToken(db: DB, userId: number, name: string, scope: Scope = 'app') {
  const token = `voy_${randomBytes(24).toString('base64url')}`
  const { lastInsertRowid } = db.run(
    'insert into tokens(user_id,name,token_hash,created_at,scope) values(?,?,?,?,?)',
    userId,
    name,
    sha(token),
    now(),
    scope,
  )
  return { id: Number(lastInsertRowid), token }
}
export function accessOf(db: DB, token: string): Access | undefined {
  const t = db.get('select id,user_id,scope,name from tokens where token_hash=?', sha(token))
  if (!t) return
  db.run('update tokens set last_used_at=? where id=?', now(), t.id)
  return { user: t.user_id, scope: t.scope, name: t.name }
}
export function userByToken(db: DB, token: string) {
  const a = accessOf(db, token)
  return a?.scope === 'app' ? a.user : undefined
}
