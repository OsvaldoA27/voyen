import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation } from 'wouter'
import type { List } from '../../../server/library/lists.ts'
import { Cover } from '../work/Cover.tsx'
import { ListDialog } from './ListDialog.tsx'
import { Failed, Loading } from '../ui/states.tsx'
import { api } from '../../lib/api.ts'
import { t } from '../../lib/i18n.ts'

export const countOf = (n: number) => t(n === 1 ? '1 obra' : `${n} obras`, n === 1 ? '1 title' : `${n} titles`)
export function ListsView() {
  const q = useQuery<List[]>({ queryKey: ['lists'], queryFn: () => api('/lists') }),
    [make, setMake] = useState(false),
    [, go] = useLocation()
  if (q.error) return <Failed error={q.error} retry={() => q.refetch()} />
  if (!q.data) return <Loading />
  return (
    <>
      {q.data.length ? (
        <ul className="lists">
          {q.data.map(l => (
            <li key={l.id}>
              <Link href={`/lista/${l.id}`} className="list-card">
                <span className="fan">
                  {(l.covers.length ? l.covers : [{ kind: 'movie', src: null }]).map((c, i) => (
                    <Cover key={i} src={c.src} kind={c.kind} />
                  ))}
                </span>
                <b>{l.name}</b>
                <span className="muted small num">{countOf(l.count)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty">
          <h2>{t('Aún no tienes listas', 'No lists yet')}</h2>
          <p className="soft">
            {t(
              'Junta obras en el orden que quieras: un maratón, lo mejor del año o qué ver primero de alguien.',
              'Put titles in the order you want: a marathon, the best of the year or where to start with someone.',
            )}
          </p>
        </div>
      )}
      <button className="btn" style={{ justifySelf: 'start' }} onClick={() => setMake(true)}>
        {t('Crear lista', 'Create list')}
      </button>
      {make && <ListDialog close={() => setMake(false)} done={id => go(`/lista/${id}`)} />}
    </>
  )
}
