import { z } from 'zod'
import { AppError } from '../core/errors.ts'
import { hosted } from '../core/net.ts'

/** La dirección de un servidor de la casa, sin la diagonal final. */
export const Server = z
  .url({ protocol: /^https?$/ })
  .max(300)
  .transform(s => s.replace(/\/+$/, ''))

/**
 * Llama a un servidor de la red local. No sigue redirecciones: la clave no debe llegar a otro lado.
 * Solo lo usa quien administra, porque alcanza direcciones que `safeGet` prohíbe.
 */
export function lan(name: string, base: string, headers: Record<string, string>) {
  const call = async (path: string, body?: object) => {
    // En la nube, la red local es la del servidor: nadie debe poder mirarla.
    if (hosted()) throw new AppError(422, `${name} está en una red privada y la nube no la alcanza`)
    let r: Response
    try {
      r = await fetch(base.replace(/\/+$/, '') + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          accept: 'application/json, image/*',
          ...(body && { 'content-type': 'application/json' }),
          ...headers,
        },
        body: body && JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(30_000),
      })
    } catch {
      throw new AppError(502, `${name} no responde en esa dirección`)
    }
    if (r.ok) return r
    await r.body?.cancel()
    throw new AppError(
      422,
      r.status === 401 || r.status === 403 ? `${name} no aceptó la clave` : `${name} respondió ${r.status}`,
    )
  }
  const get = async (path: string, body?: object): Promise<any> =>
    (await call(path, body)).json().catch(() => {
      throw new AppError(422, `Esa dirección no es de ${name}`)
    })
  return Object.assign(get, { bytes: async (path: string) => new Uint8Array(await (await call(path)).arrayBuffer()) })
}
