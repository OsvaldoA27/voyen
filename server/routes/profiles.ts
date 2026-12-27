import { getCookie } from 'hono/cookie'
import { join } from 'node:path'
import { z } from 'zod'
import * as auth from '../core/auth.ts'
import { type DB, now } from '../core/db.ts'
import { AppError } from '../core/errors.ts'
import { type App, COOKIE, type Kit, Password, U, admin, body, id, owner, str } from './http.ts'
import { backup } from '../sources/jobs.ts'
import { trimLinks } from '../links/index.ts'
import { forgetProfile } from '../links/media.ts'
import { norm } from '../core/text.ts'

export const COLORS = 8
export type Profile = {
  id: number
  name: string
  role: 'admin' | 'member' | 'child'
  color: number
  /** Qué hay que escribir para entrar desde un equipo de la casa. */
  lock: 'pin' | 'password' | null
  /** Permite que otros anoten en su diario lo que vieron juntos. */
  together: boolean
  /** Solo para quien administra. */
  username?: string
  canSignIn?: boolean
}
const Pin = z.string().regex(/^\d{4,8}$/, 'El PIN lleva de 4 a 8 números')
const Name = str(40).min(1)
const color = z
  .number()
  .int()
  .min(0)
  .max(COLORS - 1)

export const profiles = (db: DB, full = false): Profile[] =>
  db.all('select * from users order by id').map(u => ({
    id: u.id,
    name: u.name,
    role: u.role,
    color: u.color,
    lock: u.pin_hash ? 'pin' : u.role === 'admin' ? 'password' : null,
    together: JSON.parse(u.settings).togetherLog !== false,
    ...(full && { username: u.username, canSignIn: !!u.password_hash }),
  }))

/** Rutas que se usan antes de haber elegido perfil. */
export function pickerRoutes(app: App, { db, session }: Kit) {
  app.get('/api/profiles/pick', c => {
    // Un desconocido no puede saber quién vive aquí: solo responde a un equipo de la casa.
    const t = getCookie(c, COOKIE)
    if (!t || !auth.sessionOf(db, t)?.home) throw new AppError(401, 'Inicia sesión')
    return c.json(profiles(db))
  })
  app.post('/api/profiles/:id/enter', async c => {
    const b = await body(c, z.object({ secret: z.string().max(200).default('') }))
    session(c, await auth.enterProfile(db, getCookie(c, COOKIE) ?? '', id(c), b.secret))
    return c.json({ ok: true })
  })
  app.post('/api/profiles/leave', c => {
    auth.leaveProfile(db, getCookie(c, COOKIE) ?? '')
    return c.json({ ok: true })
  })
  app.post('/api/profiles/sign-out', c => {
    auth.closeSession(db, getCookie(c, COOKIE) ?? '')
    return c.json({ ok: true })
  })
}

export function profileRoutes(app: App, { db, dataDir }: Kit) {
  app.get('/api/profiles', c => c.json(profiles(db, c.get('role') === 'admin')))
  app.post('/api/home-device', admin, async c => {
    const { on } = await body(c, z.object({ on: z.boolean() }))
    auth.setHome(db, getCookie(c, COOKIE)!, on)
    return c.json({ ok: true })
  })

  const freeUsername = (name: string) => {
    const base = norm(name).replace(/ /g, '-').slice(0, 30) || 'perfil'
    for (let n = 1; ; n++) {
      const u = n > 1 ? `${base}-${n}` : base
      if (!db.get('select 1 from users where username=?', u)) return u
    }
  }
  const taken = (username: string, but = 0) => {
    if (db.get('select 1 from users where username=? and id<>?', username, but))
      throw new AppError(409, 'Ese usuario ya existe')
  }
  const lastAdmin = (uid: number) =>
    !db.get("select 1 from users where role='admin' and id<>?", uid) &&
    !!db.get("select 1 from users where role='admin' and id=?", uid)
  const Edit = z.object({
    name: Name,
    color,
    role: z.enum(['admin', 'member', 'child']),
    username: str(40).min(2),
    password: Password,
    pin: Pin.nullable(),
  })

  app.post('/api/profiles', admin, async c => {
    const b = await body(c, Edit.partial().required({ name: true, role: true })),
      mine = db.get('select settings from users where id=?', U(c))!
    if (b.role === 'child' && b.password) throw new AppError(422, 'Un perfil infantil no lleva contraseña')
    if (b.role === 'admin' && !b.password) throw new AppError(422, 'Quien administra necesita contraseña')
    if (b.username) taken(b.username)
    const pass = b.password ? await auth.hashPassword(b.password) : '',
      pin = b.pin ? await auth.hashPassword(b.pin) : null,
      { tz, lang, region } = JSON.parse(mine.settings),
      n = db.get('select count(*) n from users')!.n as number
    if (n >= 20) throw new AppError(422, 'Una instalación admite hasta 20 perfiles')
    const { lastInsertRowid } = db.run(
      'insert into users(username,name,role,color,password_hash,pin_hash,settings,created_at) values(?,?,?,?,?,?,?,?)',
      b.username ?? freeUsername(b.name),
      b.name,
      b.role,
      b.color ?? n % COLORS,
      pass,
      pin,
      JSON.stringify({ tz, lang, region }),
      now(),
    )
    return c.json({ id: Number(lastInsertRowid) }, 201)
  })
  app.patch('/api/profiles/:id', admin, async c => {
    const uid = id(c),
      b = await body(c, Edit.partial()),
      u = db.get('select role,password_hash from users where id=?', uid)
    if (!u) throw new AppError(404, 'Ese perfil ya no existe')
    const role = b.role ?? u.role
    if (role !== 'admin' && lastAdmin(uid)) throw new AppError(409, 'Tiene que quedar alguien que administre')
    if (role === 'admin' && !b.password && !u.password_hash)
      throw new AppError(422, 'Quien administra necesita contraseña')
    if (role === 'child' && b.password) throw new AppError(422, 'Un perfil infantil no lleva contraseña')
    if (b.username) taken(b.username, uid)
    const pass = b.password && (await auth.hashPassword(b.password)),
      pin = b.pin && (await auth.hashPassword(b.pin))
    db.tx(() => {
      // Se repite aquí: mientras se cifraba la clave, otra petición pudo quitar a la otra persona que administraba.
      if (role !== 'admin' && lastAdmin(uid)) throw new AppError(409, 'Tiene que quedar alguien que administre')
      const set = (col: string, v: string | number | null) => db.run(`update users set ${col}=? where id=?`, v, uid)
      if (b.name) set('name', b.name)
      if (b.color !== undefined) set('color', b.color)
      if (b.username) set('username', b.username)
      if (b.role) set('role', b.role)
      trimLinks(db, uid, role)
      if (pass) set('password_hash', pass)
      if (b.pin !== undefined) set('pin_hash', pin || null)
      // Al volverse infantil pierde los accesos que ya no le tocan; con contraseña nueva se cierra lo abierto.
      if (role === 'child') {
        set('password_hash', '')
        db.run('delete from tokens where user_id=?', uid)
        for (const t of ['shares', 'public_profiles', 'follows']) db.run(`delete from ${t} where user_id=?`, uid)
        db.run("update users set settings=json_remove(settings,'$.calendarKey','$.notifyUrl') where id=?", uid)
      }
      if ((pass && uid !== U(c)) || (b.role && b.role !== u.role && uid !== U(c)))
        db.run('delete from sessions where user_id=? and home=0', uid)
    })
    return c.json({ ok: true })
  })
  app.delete('/api/profiles/:id', admin, c => {
    const uid = id(c)
    if (uid === U(c)) throw new AppError(409, 'No puedes borrar el perfil que estás usando')
    if (!db.get('select 1 from users where id=?', uid)) throw new AppError(404, 'Ese perfil ya no existe')
    // Borrar a alguien se lleva todo su historial: antes queda una copia en la carpeta de datos.
    backup(db, join(dataDir, 'backups', 'antes-de-borrar-perfil'), 5, true)
    db.tx(() => {
      forgetProfile(db, uid)
      db.run('delete from users where id=?', uid)
    })
    return c.json({ ok: true })
  })
  app.patch('/api/me/profile', owner, async c => {
    const b = await body(c, z.object({ name: Name, color, pin: Pin.nullable() }).partial()),
      pin = b.pin && (await auth.hashPassword(b.pin))
    db.tx(() => {
      if (b.name) db.run('update users set name=? where id=?', b.name, U(c))
      if (b.color !== undefined) db.run('update users set color=? where id=?', b.color, U(c))
      if (b.pin !== undefined) db.run('update users set pin_hash=? where id=?', pin || null, U(c))
    })
    return c.json({ ok: true })
  })
}
