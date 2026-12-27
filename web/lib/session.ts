import { queryOptions, useQuery } from '@tanstack/react-query'
import { api, setProfile } from './api.ts'
import { setLang } from './i18n.ts'
import { setKinds } from './kinds.ts'
import { isFreshOpen } from './profile.ts'
import { setTheme } from './theme.ts'
import type { Me } from './types.ts'

// Una sola definición por consulta: quien solo quiere leerlas usa la misma, y así refrescar siempre sabe cómo pedirlas.
type State = { setup: boolean; signedIn: boolean; home: boolean; source: string | null }
const stateQuery = queryOptions({
  queryKey: ['state'],
  queryFn: async (): Promise<State> => {
    const x = await api<State>('/state')
    if (x.home && x.signedIn && !location.pathname.startsWith('/c/') && (await isFreshOpen())) {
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
/** La cuenta que ya cargó la app. */
export const useMe = () => useAccount().data
