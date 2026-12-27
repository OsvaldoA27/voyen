import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Card } from '../../server/library/card.ts'
import type { Candidate } from '../../server/sources/providers/common.ts'
import { api } from './api.ts'
import { toast } from './toast.ts'

export function useAct() {
  const [busy, setBusy] = useState(false)
  return [
    busy,
    async (f: () => Promise<unknown>) => {
      if (busy) return false
      setBusy(true)
      try {
        await f()
        return true
      } catch (e) {
        toast((e as Error).message, undefined, true)
        return false
      } finally {
        setBusy(false)
      }
    },
  ] as const
}

export type Facets = {
  platforms: string[]
  devices: string[]
  companions: string[]
  tags: string[]
  sagas: string[]
  kinds: { k: string; n: number }[]
  statuses: { s: string; n: number }[]
}
export const useFacets = () =>
  useQuery<Facets>({ queryKey: ['facets'], queryFn: () => api('/facets'), staleTime: 60_000 })
export type Hit = Candidate & { workId?: number | null }
export const useSearch = (q: string, kind: string) =>
  useQuery<{ library: Card[]; items: Hit[]; failed: string[] }>({
    queryKey: ['search', q, kind],
    queryFn: () => api(`/search?q=${encodeURIComponent(q)}${kind ? `&kind=${kind}` : ''}`),
    enabled: q.length > 1,
    staleTime: 6e5,
  })
export function useDebounced(v: string, ms = 350) {
  const [d, set] = useState(v)
  useEffect(() => {
    const i = setTimeout(() => set(v.trim()), ms)
    return () => clearTimeout(i)
  }, [v])
  return d
}
