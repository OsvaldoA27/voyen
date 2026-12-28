import http from 'node:http'
import https from 'node:https'
import dns from 'node:dns'
import { AsyncLocalStorage } from 'node:async_hooks'
import { BlockList, isIP } from 'node:net'
import { AppError } from './errors.ts'

// Wikimedia y Open Library dan más margen a quien se identifica. El contacto es opcional y lo decide quien instala.
export const identity = { contact: '' }
const ua = () => {
  const c = identity.contact.replace(/[^\x20-\x7e]|[()]/g, '')
  return `Voyen/0.5 (self-hosted media log${c ? `; ${c}` : ''})`
}
/** Modo nube: varias cuentas ajenas entre sí en un mismo proceso. */
export const hosted = () => !!process.env.CLOUD_HOST
/** En la nube, otra cuenta del mismo servidor se lee sin salir a la red. Nulo si la dirección no es de aquí. */
export const inside: { read: ((url: string) => Promise<Response> | null) | null } = { read: null }
// Las tareas de fondo esperan lo que pida la fuente; una búsqueda en pantalla falla pronto y lo dice.
export const patient = new AsyncLocalStorage<boolean>()

// Espera mínima entre llamadas por servidor, según los límites que publica cada fuente.
const GAP: Record<string, number> = {
  'openlibrary.org': 1000,
  'api.tvmaze.com': 500,
  'api.mangabaka.org': 300,
  'kitsu.app': 300,
  'www.wikidata.org': 200,
  'upload.wikimedia.org': 400,
  'musicbrainz.org': 1100,
  'api.listenbrainz.org': 1000,
  'ws.audioscrobbler.com': 250,
}
const nextSlot = new Map<string, number>()
/** `lane` separa lo que apuntan las personas de lo que Voyen consulta: mil portadas no deben tapar la búsqueda. */
async function slot(host: string, lane = host) {
  const t = Math.max(Date.now(), nextSlot.get(lane) ?? 0)
  // En la nube nadie forma una fila sin fin: la espera es de todas las cuentas.
  if (t - Date.now() > (patient.getStore() ? (hosted() ? 60_000 : Infinity) : 8000))
    throw new AppError(502, `${host} pidió esperar ${Math.ceil((t - Date.now()) / 1000)} segundos`)
  nextSlot.set(lane, t + (GAP[host] ?? 50))
  if (t > Date.now()) await new Promise(r => setTimeout(r, t - Date.now()))
}

/** JSON de una fuente fija y conocida. */
export async function fetchJson(url: string, init: RequestInit = {}): Promise<any> {
  const host = new URL(url).host
  for (let attempt = 0; ; attempt++) {
    await slot(host)
    let r: Response
    try {
      r = await fetch(url, {
        ...init,
        headers: { 'user-agent': ua(), accept: 'application/json', ...init.headers },
        signal: AbortSignal.timeout(12_000),
      })
    } catch {
      throw new AppError(502, `${host} no responde`)
    }
    if (r.ok)
      try {
        return await r.json()
      } catch {
        // Se cortó a la mitad, o mandó una página de aviso en vez de datos.
        throw new AppError(502, `${host} respondió algo que no se entiende`)
      }
    const r0 = r.headers.get('retry-after')
    await r.body?.cancel()
    if ((r.status === 429 || r.status === 503) && attempt < (patient.getStore() ? 4 : 1)) {
      nextSlot.set(host, Math.max(nextSlot.get(host) ?? 0, Date.now() + Math.min(120, Number(r0) || 2) * 1000))
      continue
    }
    if (r.status === 404) throw new AppError(404, `${host} no tiene ese elemento`)
    throw new AppError(502, `${host} respondió ${r.status}`)
  }
}

const blocked = new BlockList()
for (const [a, n] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 3],
] as const)
  blocked.addSubnet(a, n, 'ipv4')
for (const [a, n] of [
  ['::', 128],
  ['::1', 128],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
  ['64:ff9b::', 96],
  ['64:ff9b:1::', 48],
  ['fec0::', 10],
  ['2002::', 16],
  ['2001::', 32],
  ['::', 96],
] as const)
  blocked.addSubnet(a, n, 'ipv6')
export function isPrivate(ip: string) {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)?.[1]
  if (mapped) return blocked.check(mapped)
  if (/^::ffff:/i.test(ip)) return true
  return blocked.check(ip, isIP(ip) === 6 ? 'ipv6' : 'ipv4')
}

/**
 * Descarga una URL que viene de fuera (portadas, RSS) o le envía un aviso. Rechaza direcciones privadas al resolver el nombre,
 * en la misma conexión que se usa, para que no se pueda cambiar el DNS entre la revisión y la descarga.
 */
export async function safeGet(
  url: string,
  opts: { maxBytes: number; accept?: RegExp; post?: { type: string; body: string } },
  hops = 0,
): Promise<{ body: Buffer; type: string }> {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    throw new AppError(422, 'Dirección no válida')
  }
  if (!/^https?:$/.test(u.protocol)) throw new AppError(422, 'Solo se admite http o https')
  const host = u.hostname.replace(/^\[|\]$/g, '')
  if (isIP(host) && isPrivate(host)) throw new AppError(422, 'Dirección no permitida')
  const lookup: any = (h: string, o: any, cb: any) =>
    dns.lookup(h, { ...o, all: true }, (e, found) => {
      const list = found as unknown as dns.LookupAddress[]
      if (e) return cb(e)
      if (!list.length || list.some(a => isPrivate(a.address))) return cb(new AppError(422, 'Dirección no permitida'))
      o.all ? cb(null, list) : cb(null, list[0].address, list[0].family)
    })
  const lane = `fuera:${host}`
  await slot(host, lane)
  const res = await new Promise<http.IncomingMessage>((ok, no) => {
    const req = (u.protocol === 'https:' ? https : http).request(
      u,
      {
        method: opts.post ? 'POST' : 'GET',
        lookup,
        timeout: 12_000,
        headers: {
          'user-agent': ua(),
          'accept-encoding': 'identity',
          ...(opts.post && { 'content-type': opts.post.type, 'content-length': Buffer.byteLength(opts.post.body) }),
        },
      },
      ok,
    )
    req.on('timeout', () => req.destroy(new AppError(502, `${host} no responde`)))
    req.on('error', e => no(e instanceof AppError ? e : new AppError(502, `${host} no responde`)))
    req.end(opts.post?.body)
  })
  const code = res.statusCode ?? 0
  if (code >= 300 && code < 400 && res.headers.location && !opts.post) {
    res.destroy()
    if (hops >= 5) throw new AppError(502, 'Demasiadas redirecciones')
    return safeGet(new URL(res.headers.location, u).href, opts, hops + 1)
  }
  const type = (res.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()
  if (opts.post ? code < 200 || code >= 300 : code !== 200) {
    res.destroy()
    if (code === 429) nextSlot.set(lane, Date.now() + Math.min(120, Number(res.headers['retry-after']) || 10) * 1000)
    if (code === 429 && patient.getStore() && hops < 5) return safeGet(url, opts, hops + 1)
    throw new AppError(502, `${host} respondió ${code}`)
  }
  if (opts.accept && !opts.accept.test(type)) {
    res.destroy()
    throw new AppError(422, `Contenido no admitido: ${type || 'desconocido'}`)
  }
  const chunks: Buffer[] = []
  let size = 0
  const timer = setTimeout(() => res.destroy(new Error('timeout')), 30_000)
  try {
    for await (const c of res) {
      size += c.length
      if (size > opts.maxBytes) {
        res.destroy()
        throw new AppError(422, 'El archivo es demasiado grande')
      }
      chunks.push(c)
    }
  } catch (e) {
    throw e instanceof AppError ? e : new AppError(502, `${host} cortó la descarga`)
  } finally {
    clearTimeout(timer)
  }
  return { body: Buffer.concat(chunks), type }
}
