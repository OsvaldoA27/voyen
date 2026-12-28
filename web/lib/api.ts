import { QueryClient } from '@tanstack/react-query'
import { t } from './i18n.ts'
import { toast } from './toast.ts'

// ---------- API ----------
export class ApiError extends Error {
  status: number
  constructor(s: number, m: string) {
    super(m)
    this.status = s
  }
}
let profile = 0
/** Quién está usando esta pestaña. El servidor rechaza lo que llegue a nombre de otra persona. */
export const setProfile = (id: number) => (profile = id)
export async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let r: Response
  const sent = body === undefined ? undefined : JSON.stringify(body)
  try {
    r = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(body !== undefined && { 'content-type': 'application/json' }),
        ...(profile && { 'x-voyen-profile': String(profile) }),
      },
      body: sent,
      // Lo anotado llega aunque se recargue o se cierre la página al instante.
      // El navegador admite 64 KB entre todos los envíos así: lo grande va normal.
      keepalive: method !== 'GET' && (sent?.length ?? 0) < 4000,
    })
  } catch {
    throw new ApiError(0, t('Sin conexión con Voyen', 'Cannot reach Voyen'))
  }
  const j = await r.json().catch(() => null)
  if (!r.ok) {
    // Otra pestaña cambió de perfil: esta enseña datos de otra persona.
    if (r.status === 409 && r.headers.has('x-voyen-profile')) location.href = '/'
    if (r.status === 401 && path !== '/login') qc.invalidateQueries({ queryKey: ['state'] })
    throw new ApiError(r.status, j?.error ?? t('Algo falló', 'Something failed'))
  }
  return j
}
export const qc = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 15_000, retry: (n, e) => (e as ApiError).status === 0 && n < 1 },
    mutations: { onError: e => toast(e.message, undefined, true) },
  },
})
/** Tras un cambio en el historial casi todo depende de él: se refresca lo que esté en pantalla. */
export const refresh = () =>
  qc.invalidateQueries({ predicate: q => !['state', 'me', 'search'].includes(q.queryKey[0] as string) })
