import { useInfiniteQuery } from '@tanstack/react-query'
import type { HistoryItem } from '../../../server/library/history.ts'
import type { WorkDetail } from '../../../server/library/detail.ts'
import { LogRow } from './LogRow.tsx'
import { More } from '../ui/More.tsx'
import { Failed } from '../ui/states.tsx'
import { api } from '../../lib/api.ts'
import { cap, dateOf } from '../../lib/format.ts'
import { t } from '../../lib/i18n.ts'

const STEP = 12
/** Historial de una obra: lo reciente a la vista, por mes, y lo demás cuando se pide. */
export function WorkHistory({ w }: { w: WorkDetail }) {
  const q = useInfiniteQuery<{ items: HistoryItem[]; next: string | null }>({
    queryKey: ['history', 'work', w.id],
    initialPageParam: '',
    queryFn: ({ pageParam }) =>
      api(
        `/history?${new URLSearchParams({ work: String(w.id), limit: pageParam ? '60' : String(STEP), ...(pageParam ? { before: String(pageParam) } : {}) })}`,
      ),
    getNextPageParam: l => l.next,
    placeholderData: p => p,
  })
  const items = q.data?.pages.flatMap(p => p.items) ?? [],
    groups = new Map<string, HistoryItem[]>()
  for (const e of items) {
    const month = e.day ? cap(dateOf(e.day, { month: 'long', year: 'numeric' })) : t('Sin fecha', 'No date'),
      k = w.run > 1 ? `${month}, ${t('vuelta', 'run')} ${e.run}` : month
    groups.set(k, [...(groups.get(k) ?? []), e])
  }
  return (
    <section className="section">
      <div className="row between">
        <h2>{t('Historial', 'History')}</h2>
        {w.eventCount > 0 && <span className="muted small num">{w.eventCount}</span>}
      </div>
      {q.error ? (
        <Failed error={q.error} retry={() => q.refetch()} />
      ) : w.eventCount ? (
        <div className="stack">
          {[...groups].map(([name, es]) => (
            <div key={name}>
              <h3 className="muted small month">{name}</h3>
              <ul>
                {es.map(e => (
                  <LogRow key={e.id} e={e} showWork={false} />
                ))}
              </ul>
            </div>
          ))}
          <More
            q={q}
            label={t(
              `Ver más, quedan ${w.eventCount - items.length}`,
              `Show more, ${w.eventCount - items.length} left`,
            )}
          />
        </div>
      ) : (
        <p className="muted">{t('Aún no hay registros', 'No entries yet')}</p>
      )}
    </section>
  )
}
