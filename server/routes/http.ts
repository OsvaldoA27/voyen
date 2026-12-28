import type { Context, Hono, Next } from 'hono'
import { z } from 'zod'
import type { DB } from '../core/db.ts'
import { AppError } from '../core/errors.ts'

// Lo que comparten las rutas: validadores, permisos y el tipo de la aplicación.
export type Role = 'admin' | 'member' | 'child'
export type Env = { Variables: { user: number; via: 'session' | 'token'; role: Role } }
export type App = Hono<Env>
export type Kit = {
  db: DB
  dataDir: string
  ip: (c: Context) => string
  /** Guarda la sesión en su cookie. */
  session: (c: Context, s: { token: string; maxAge?: number }) => void
  /** Solo en modo nube: la cuenta es una entre varias del mismo servidor. */
  cloud?: { full: () => boolean; close: () => void }
}
/** Con qué dirección llegó la petición. Detrás de un proxy con HTTPS no es la que ve Node. */
export function urlOf(c: Context) {
  const u = new URL(c.req.url)
  if (c.req.header('x-forwarded-proto') === 'https') u.protocol = 'https:'
  return u
}
export const COOKIE = 'voyen_session'

export const str = (max: number) => z.string().trim().max(max)
export const opt = (max: number) => str(max).nullish()
export const num = z.number().min(0).max(1e6)
export const httpUrl = str(2000).refine(
  u => /^https?:\/\//i.test(u) && URL.canParse(u),
  'Debe empezar con http:// o https://',
)
export const optUrl = httpUrl.nullish().or(z.literal('').transform(() => null))
export const stars = z.number().min(0.5).max(5).multipleOf(0.5)
export const Password = z.string().min(10, 'Usa al menos 10 caracteres').max(200)

export function parse<T extends z.ZodType>(s: T, j: unknown): z.output<T> {
  const r = s.safeParse(j)
  if (!r.success) {
    const i = r.error.issues[0]
    throw new AppError(422, `${i.path.join('.') || 'datos'}: ${i.message}`)
  }
  return r.data
}
export const body = async <T extends z.ZodType>(c: Context, s: T): Promise<z.output<T>> => {
  let j: unknown
  try {
    j = await c.req.json()
  } catch {
    throw new AppError(400, 'El cuerpo no es JSON válido')
  }
  return parse(s, j)
}
export const id = (c: Context, k = 'id') => {
  const n = Number(c.req.param(k))
  if (!Number.isSafeInteger(n) || n < 1) throw new AppError(404, 'No existe')
  return n
}
export const U = (c: Context<Env>) => c.get('user')

// Los permisos se comprueban aquí, no en la interfaz. Un token filtrado no debe poder tomar la cuenta.
/** Cualquier persona, pero desde la app. */
export const owner = async (c: Context<Env>, next: Next) => {
  if (c.get('via') !== 'session') throw new AppError(403, 'Solo desde la app')
  await next()
}
/** Todo menos un perfil infantil. */
export const adult = async (c: Context<Env>, next: Next) => {
  if (c.get('via') !== 'session') throw new AppError(403, 'Solo desde la app')
  if (c.get('role') === 'child') throw new AppError(403, 'Un perfil infantil no puede hacer esto')
  await next()
}
export const admin = async (c: Context<Env>, next: Next) => {
  if (c.get('via') !== 'session') throw new AppError(403, 'Solo desde la app')
  if (c.get('role') !== 'admin') throw new AppError(403, 'Solo quien administra puede hacer esto')
  await next()
}
