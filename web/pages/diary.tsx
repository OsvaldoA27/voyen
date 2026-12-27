import { useState } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import type { HistoryItem } from '../../server/library.ts'
import { LogRow } from '../components/LogRow.tsx'
import { KindChips, SearchBox } from '../components/fields.tsx'
import { Failed, Loading } from '../components/states.tsx'
import { api } from '../lib/api.ts'
import { dayName, hours } from '../lib/format.ts'
import { useDebounced, useFacets } from '../lib/hooks.ts'
import { t } from '../lib/i18n.ts'

export function Diary() {
  const [q, setQ] = useState(''),
    d = useDebounced(q),
    [kind, setKind] = useState(''),
    f = useFacets().data
  const r = useInfiniteQuery<{ items: HistoryItem[]; next: string | null }>({
    queryKey: ['history', d, kind],
    initialPageParam: '',
    queryFn: ({ pageParam }) =>
      api(
        `/history?${new URLSearchParams({ ...(d && { q: d }), ...(kind && { kind }), ...(pageParam ? { before: pageParam as string } : {}) })}`,
      ),
    getNextPageParam: l => l.next,
    placeholderData: p => p,
  })
  const days = new Map<string, HistoryItem[]>()
  for (const e of r.data?.pages.flatMap(p => p.items) ?? []) days.set(e.day!, [...(days.get(e.day!) ?? []), e])
  return (
    <div className="page">
      <h1>{t('Diario', 'Diary')}</h1>
      <div className="filters">
        <SearchBox
          label={t('Buscar en el diario', 'Search the diary')}
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder={t('Título, episodio o nota', 'Title, episode or note')}
        />
        <KindChips kinds={f?.kinds.map(k => k.k)} value={kind} onChange={setKind} />
      </div>
      {r.error ? (
        <Failed error={r.error} retry={() => r.refetch()} />
      ) : !r.data ? (
        <Loading />
      ) : days.size ? (
        <div>
          {[...days].map(([day, es]) => (
            <section className="day" key={day}>
              <h2>
                {dayName(day)}
                <span className="muted small num" style={{ display: 'block', fontFamily: 'Figtree Variable' }}>
                  {hours(es.reduce((s, e) => s + e.minutes, 0))}
                </span>
              </h2>
              <ul>
                {es.map(e => (
                  <LogRow key={e.id} e={e} />
                ))}
              </ul>
            </section>
          ))}
          {r.hasNextPage && (
            <button
              className="btn"
              style={{ marginTop: 16 }}
              disabled={r.isFetchingNextPage}
              onClick={() => r.fetchNextPage()}
            >
              {t('Ver días anteriores', 'Show earlier days')}
            </button>
          )}
        </div>
      ) : (
        <div className="empty">
          <h2>
            {d || kind
              ? t('Nada con esos filtros', 'Nothing matches those filters')
              : t('Tu diario empieza con el primer registro', 'Your diary starts with the first entry')}
          </h2>
        </div>
      )}
    </div>
  )
}
