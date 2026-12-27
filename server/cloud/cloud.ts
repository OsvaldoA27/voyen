import type { Context } from 'hono'
import { getCookie } from 'hono/cookie'
import { readdirSync, rmSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { z } from 'zod'
import { base, createApp, nothing } from '../app.ts'
import { attempt } from '../core/auth.ts'
import { config } from '../core/config.ts'
import { type DB, openDb } from '../core/db.ts'
import { AppError } from '../core/errors.ts'
import { inside } from '../core/net.ts'
import { Settings } from '../routes/account.ts'
import { type App, COOKIE, Password, body, str, urlOf } from '../routes/http.ts'
import { webRoutes } from '../routes/web.ts'
import { closeLinks } from '../links/index.ts'
import type { Place } from '../schedule.ts'
import { PROVIDERS } from '../sources/providers.ts'
import { type Home, openRegistry } from './registry.ts'

// Modo nube: el mismo Voyen, una vez por cuenta. Cada una tiene su subdominio, su carpeta y su base, y corre la
// aplicación completa sin saber que hay otras. Un error en una consulta no puede enseñar datos de otra cuenta
// porque esos datos no están en la base que se consulta.

export type CloudOptions = {
  root: string
  /** Dominio de entrada, con puerto si no es el de siempre: `voyen.ejemplo.org`. Las cuentas cuelgan de él. */
  host: string
  ip?: (c: Context) => string
  /** Cuentas como máximo. Cada una mantiene su base abierta. */
  max?: number
  /** Espacio por cuenta, sin contar respaldos. */
  quotaMb?: number
}
type Open = { app: App; db: DB; dataDir: string; seen: number }

const sizeOf = (dir: string): number =>
  readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter(f => f.isFile() && relative(dir, f.parentPath).split(sep)[0] !== 'backups')
    .reduce((n, f) => n + (statSync(join(f.parentPath, f.name), { throwIfNoEntry: false })?.size ?? 0), 0)

export function createCloud({ root, host, ip = () => 'local', max = 200, quotaMb = 500 }: CloudOptions) {
  host = host.toLowerCase()
  const bare = host.replace(/:\d+$/, '')
  const registry = openRegistry(root),
    // ponytail: las cuentas abiertas no se cierran hasta reiniciar; `max` limita cuántas pueden ser.
    open = new Map<string, Open>(),
    folder = (h: Home) => join(root, 'homes', h.dir)

  // Un corte de luz puede dejar una cuenta a medio borrar o a medio crear. Solo se toca lo que consta como cerrado y
  // lo que nadie llegó a abrir: una carpeta que no aparece en el directorio puede ser de un respaldo mal restaurado.
  for (const h of registry.gone()) rmSync(folder(h), { recursive: true, force: true })
  for (const h of registry.list())
    if (h.seenAt === h.createdAt)
      try {
        const { db } = start(h)
        if (db.get('select 1 from users limit 1')) continue
        open.delete(h.handle)
        db.close()
        rmSync(folder(h), { recursive: true, force: true })
        registry.release(h.handle)
      } catch (e) {
        console.error('No se pudo abrir una cuenta:', e)
      }

  function start(h: Home): Open {
    const cur = open.get(h.handle)
    if (cur) return cur
    const dataDir = folder(h),
      db = openDb(join(dataDir, 'voyen.db'))
    let size = { at: 0, full: false }
    const app = createApp(db, {
      dataDir,
      ip,
      cloud: {
        full() {
          if (Date.now() - size.at > 60e3) size = { at: Date.now(), full: sizeOf(dataDir) > quotaMb * 2 ** 20 }
          return size.full
        },
        close() {
          // Dos solicitudes juntas: la segunda ya no tiene qué cerrar.
          if (open.get(h.handle)?.db !== db) return
          closeLinks(db)
          registry.closed(h.handle)
          open.delete(h.handle)
          db.close()
          rmSync(dataDir, { recursive: true, force: true })
        },
      },
    })
    // Quien llega a la dirección de una cuenta sin haber entrado ve su página pública, si la encendió.
    app.get('/', (c, next) => {
      const page =
        !getCookie(c, COOKIE) && db.get('select handle from public_profiles where live=1 order by user_id limit 1')
      return page ? Promise.resolve(c.redirect(`/u/${page.handle}`)) : next()
    })
    webRoutes(app, db)
    const o = { app, db, dataDir, seen: 0 }
    open.set(h.handle, o)
    return o
  }

  // ---------- La entrada: portada y crear cuenta ----------
  const none = openDb(':memory:'),
    front = base()
  front.get('/api/health', c => c.json({ ok: true, app: 'voyen', api: 1 }))
  front.get('/api/state', c =>
    c.json({ setup: false, signedIn: false, home: false, hosted: true, front: true, source: config(none).sourceUrl }),
  )
  front.get('/api/credits', c => c.json(Object.values(PROVIDERS).map(p => p.credit)))
  // Lo pregunta el proxy antes de pedir un certificado para un subdominio.
  front.get('/api/cloud/ask', c => {
    const d = (c.req.query('domain') ?? '').toLowerCase()
    return c.body(null, d === bare || homeAt(d, bare) ? 200 : 404)
  })
  front.post('/api/cloud/homes', async c => {
    const b = await body(
      c,
      z.object({
        invite: str(60).min(1),
        handle: z
          .string()
          .trim()
          .toLowerCase()
          .regex(/^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/, 'De 3 a 30 letras sin acento, números o guiones'),
        password: Password,
        tz: Settings.shape.tz,
        lang: Settings.shape.lang,
      }),
    )
    // No se perdona al acertar: también limita cuántas cuentas se crean desde un mismo lugar.
    attempt(`crear:${ip(c)}`, 10, 60)
    const h = registry.claim(b.invite, b.handle, max)
    try {
      const r = await start(h).app.request('/api/setup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: b.handle, password: b.password, tz: b.tz, lang: b.lang }),
      })
      if (!r.ok) throw new AppError(422, ((await r.json()) as { error: string }).error)
    } catch (e) {
      open.get(h.handle)?.db.close()
      open.delete(h.handle)
      rmSync(folder(h), { recursive: true, force: true })
      registry.release(h.handle)
      throw e
    }
    return c.json({ url: `${urlOf(c).protocol}//${h.handle}.${host}` }, 201)
  })
  nothing(front)
  webRoutes(front, none)

  // ---------- Reparto por subdominio ----------
  const nobody = () => new Response('Aquí no hay un Voyen.\n', { status: 404 })
  function homeAt(name: string, under = host) {
    if (!name.endsWith(`.${under}`)) return null
    const h = registry.find(name.slice(0, -under.length - 1))
    return h && !h.suspended ? h : null
  }
  inside.read = url => {
    const u = new URL(url)
    if (!u.host.endsWith(`.${host}`)) return null
    const h = homeAt(u.host)
    // Sin cookies ni permisos: solo alcanza lo que cualquiera vería desde fuera.
    return Promise.resolve(h ? start(h).app.request(u.pathname + u.search) : nobody())
  }
  return {
    registry,
    fetch(req: Request, env?: object): Response | Promise<Response> {
      const u = new URL(req.url),
        at = u.host.toLowerCase()
      // Docker y el proxy preguntan por la dirección interna, que no es ningún dominio.
      if (at === host || /^\/api\/(health|cloud\/ask)$/.test(u.pathname)) return front.fetch(req, env)
      const h = homeAt(at)
      // La cuenta se crea por la entrada, con invitación: aquí esa ruta no existe.
      if (!h || u.pathname === '/api/setup') return nobody()
      const o = start(h)
      if (Date.now() - o.seen > 3600e3) {
        o.seen = Date.now()
        registry.seen(h.handle)
      }
      return o.app.fetch(req, env)
    },
    /** Solo las cuentas que alguien abrió en el último mes: el resto no gasta red ni disco hasta que vuelva. */
    *places(): Generator<Place> {
      const month = new Date(Date.now() - 30 * 864e5).toISOString()
      for (const h of registry.list())
        if (!h.suspended && h.seenAt > month && registry.find(h.handle)) {
          let o: Open
          try {
            o = start(h)
          } catch (e) {
            console.error('No se pudo abrir una cuenta:', e)
            continue
          }
          yield { db: o.db, dataDir: o.dataDir, keep: 3 }
        }
    },
    close() {
      inside.read = null
      for (const o of open.values()) o.db.close()
      none.close()
      registry.close()
    },
  }
}
