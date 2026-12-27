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
export async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let r: Response
  try {
    r = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, t('Sin conexión con Voyen', 'Cannot reach Voyen'))
  }
  const j = await r.json().catch(() => null)
  if (!r.ok) {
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
