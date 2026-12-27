import { useQuery } from '@tanstack/react-query'
import { Link } from 'wouter'
import type { Group } from '../../../server/library/groups.ts'
import { Shelf } from '../ui/Shelf.tsx'
import { Tile } from '../work/cards.tsx'
import { Failed, Loading } from '../ui/states.tsx'
import { api } from '../../lib/api.ts'
import { hours, nf } from '../../lib/format.ts'
import { t } from '../../lib/i18n.ts'

/** La biblioteca en filas: por el lugar donde ves cada cosa o por la historia a la que pertenece. */
export function LibraryGroups({ by }: { by: 'platform' | 'saga' }) {
  const q = useQuery<Group[]>({ queryKey: ['groups', by], queryFn: () => api(`/groups?by=${by}`) })
  if (q.error) return <Failed error={q.error} retry={() => q.refetch()} />
  if (!q.data) return <Loading />
  if (!q.data.length)
    return (
      <div className="empty">
        <h2>
          {by === 'saga' ? t('Aún no hay sagas', 'No sagas yet') : t('Aún no hay plataformas', 'No platforms yet')}
        </h2>
        <p className="soft">
          {by === 'saga'
            ? t(
                'Aparecen solas cuando tienes dos partes de la misma historia. También puedes ponerles nombre en Editar ficha.',
                'They show up when you have two parts of the same story. You can also name them in Edit details.',
              )
            : t('Aparecen cuando anotas dónde ves cada cosa.', 'They show up when you log where you watch things.')}
        </p>
      </div>
    )
  return q.data.map(g => (
    <Shelf
      key={`${g.name}-${g.items[0].id}`}
      title={g.name}
      more={
        <>
          <span className="muted small num">
            {[
              t(g.count === 1 ? '1 obra' : `${nf(g.count)} obras`, g.count === 1 ? '1 title' : `${nf(g.count)} titles`),
              g.minutes > 0 && hours(g.minutes),
            ]
              .filter(Boolean)
              .join(', ')}
          </span>
          {by === 'platform' && g.count > g.items.length && (
            <Link
              className="link small"
              href={`/biblioteca?platform=${encodeURIComponent(g.name)}`}
              aria-label={t(`Ver todo en ${g.name}`, `See all on ${g.name}`)}
            >
              {t('Ver todo', 'See all')}
            </Link>
          )}
        </>
      }
    >
      {g.items.map(c => (
        <li key={c.id}>
          <Tile c={c} />
        </li>
      ))}
    </Shelf>
  ))
}
