import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { type DB, now, perDb } from './db.ts'
import { AppError } from './errors.ts'

const kdf = promisify(scrypt) as (p: string, s: Buffer, n: number, o: object) => Promise<Buffer>
const COST = { N: 2 ** 15, r: 8, p: 3, maxmem: 128 * 2 ** 20 }
const DAYS = 90
const sha = (s: string) => createHash('sha256').update(s).digest('hex')

export async function hashPassword(p: string) {
  const salt = randomBytes(16)
  return `${salt.toString('hex')}:${(await kdf(p.normalize(), salt, 32, COST)).toString('hex')}`
}
/** Hash imposible: mantiene el mismo tiempo de respuesta cuando no hay con qué comparar. */
const NOBODY = `${'00'.repeat(16)}:${'00'.repeat(32)}`
async function verify(p: string, stored: string) {
  const [salt, hash] = stored.split(':')
  return timingSafeEqual(await kdf(p.normalize(), Buffer.from(salt, 'hex'), 32, COST), Buffer.from(hash, 'hex'))
}

// ponytail: contador en memoria, se reinicia con el servidor; basta para una instancia.
const fails = new Map<string, { n: number; until: number }>()
// El perfil 1 existe en cada base: sin distinguirlas, fallar en una bloquearía a otra.
const where = perDb(() => randomBytes(6).toString('hex'))
/** Cuenta el intento antes de verificarlo: si no, varios simultáneos se saltan el límite. Devuelve cómo perdonarlo. */
export function attempt(key: string, max: number, minutes: number) {
  const f = fails.get(key)
  if (f && f.until < Date.now()) fails.delete(key)
  else if (f && f.n >= max) throw new AppError(429, `Demasiados intentos. Espera ${minutes} minutos`)
  const now = fails.get(key) ?? { n: 0, until: Date.now() + minutes * 60_000 }
  now.n++
  fails.set(key, now)
  // Solo perdona este intento: entrar a la cuenta propia no debe borrar los que se hicieron contra otra.
  return () => void now.n--
}
export async function login(db: DB, username: string, password: string, ip: string, keep = true) {
  // En la nube, equivocarse en una cuenta no bloquea las demás de la misma red; el segundo tope frena a quien prueba en todas.
  const all = attempt(`entrar:${ip}`, 40, 15),
    forgive = attempt(`entrar:${where(db)}:${ip}`, 8, 15),
    u = db.get('select id,password_hash from users where username=?', username)
  // Se calcula siempre el hash para no revelar si el usuario existe o no tiene contraseña.
  const ok = await verify(password, u?.password_hash || NOBODY)
  if (!u?.password_hash || !ok) throw new AppError(401, 'Usuario o contraseña incorrectos')
  forgive()
  all()
  return openSession(db, u.id, false, keep)
}
/** `home` marca un equipo de la casa: ahí se elige perfil, y `userId` nulo es que nadie ha elegido. */
export function openSession(db: DB, userId: number | null, home = false, keep = true) {
  const token = randomBytes(32).toString('base64url')
  db.run('delete from sessions where expires_at<?', now())
  db.run(
    'insert into sessions(token_hash,user_id,expires_at,home) values(?,?,?,?)',
    sha(token),
    userId,
    new Date(Date.now() + (keep ? DAYS : 1) * 864e5).toISOString(),
    +home,
  )
  // Sin duración, el navegador olvida la cookie al cerrarse; aquí vence en un día por si no lo hace.
  return { token, maxAge: keep ? DAYS * 86400 : undefined }
}
export const closeSession = (db: DB, token: string) => db.run('delete from sessions where token_hash=?', sha(token))
export function sessionOf(db: DB, token: string) {
  const s = db.get('select user_id,home from sessions where token_hash=? and expires_at>?', sha(token), now())
  return s && { user: s.user_id as number | null, home: !!s.home }
}
export const setHome = (db: DB, token: string, home: boolean) =>
  db.run('update sessions set home=? where token_hash=?', +home, sha(token))
export const leaveProfile = (db: DB, token: string) =>
  db.run('update sessions set user_id=null where token_hash=? and home=1', sha(token))

/** Entra a un perfil desde un equipo de la casa. El PIN evita curiosos; quien administra siempre necesita una clave. */
export async function enterProfile(db: DB, token: string, userId: number, secret: string) {
  if (!sessionOf(db, token)?.home) throw new AppError(403, 'Este equipo no está marcado como de la casa')
  const u = db.get('select id,role,pin_hash,password_hash from users where id=?', userId)
  if (!u) throw new AppError(404, 'Ese perfil ya no existe')
  if (u.pin_hash || u.role === 'admin') {
    const forgive = attempt(`perfil:${where(db)}:${userId}`, 5, 5)
    if (!(await verify(secret, u.pin_hash || u.password_hash || NOBODY)))
      throw new AppError(403, u.pin_hash ? 'PIN incorrecto' : 'Contraseña incorrecta')
    forgive()
  }
  closeSession(db, token)
  return openSession(db, userId, true)
}

/** Pide otra vez la contraseña antes de algo que no se debe hacer con una sesión olvidada abierta. */
export async function confirm(db: DB, userId: number, password: string) {
  const forgive = attempt(`clave:${where(db)}:${userId}`, 8, 15)
  if (!(await verify(password, db.get('select password_hash h from users where id=?', userId)!.h || NOBODY)))
    throw new AppError(403, 'La contraseña actual no es correcta')
  forgive()
}
export async function changePassword(db: DB, userId: number, current: string, next: string, keep?: string) {
  await confirm(db, userId, current)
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
