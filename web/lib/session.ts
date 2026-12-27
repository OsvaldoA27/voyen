import { queryOptions, useQuery } from '@tanstack/react-query'
import { api, setProfile } from './api.ts'
import { setLang } from './i18n.ts'
import { setKinds } from './kinds.ts'
import { isFreshOpen } from './profile.ts'
import { setTheme } from './theme.ts'
import type { Me } from './types.ts'

// Una sola definición por consulta: quien solo quiere leerlas usa la misma, y así refrescar siempre sabe cómo pedirlas.
type State = {
  setup: boolean
  signedIn: boolean
  home: boolean
  source: string | null
  publicOnly?: boolean
  hosted?: boolean
  front?: boolean
}
const stateQuery = queryOptions({
  queryKey: ['state'],
  queryFn: async (): Promise<State> => {
    const x = await api<State>('/state')
    if (x.home && x.signedIn && !/^\/[cu]\//.test(location.pathname) && (await isFreshOpen())) {
      await api('/profiles/leave', 'POST', {})
      return { ...x, signedIn: false }
    }
    return x
  },
  staleTime: Infinity,
})
const meQuery = queryOptions({
  queryKey: ['me'],
  queryFn: async () => {
    const m = await api<Me>('/me')
    setProfile(m.id)
    setKinds(m.kinds)
    setLang(m.settings.lang)
    setTheme(m.settings.theme)
    return m
  },
  staleTime: Infinity,
})
export const useSession = () => useQuery(stateQuery)
export const useAccount = () => useQuery(meQuery)
/** Esta cuenta vive en el servidor de alguien más, no en un equipo propio. */
export const useHosted = () => !!useSession().data?.hosted
/** A dónde lleva la marca desde una página compartida. En el puerto público no hay portada: lleva al proyecto. */
export const useFront = () => {
  const s = useSession().data
  return (s?.publicOnly && s.source) || '/'
}
/** La cuenta que ya cargó la app. */
export const useMe = () => useAccount().data
/** Con qué dirección llegan otros. Sin una propia, la que se está usando. */
export const usePublicBase = () => useMe()?.publicUrl || location.origin
/** Una dirección que solo existe en tu casa no le abre a nadie de fuera. */
export const isPrivate = (base: string) =>
  /^(localhost|.*\.local|.*\.localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|\[)|^[^.]+$/.test(
    new URL(base).hostname,
  )
