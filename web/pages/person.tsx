import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation } from 'wouter'
import type { Compare } from '../../server/social/follow.ts'
import { Review } from '../components/social/Review.tsx'
import { Take, TheirTile } from '../components/social/Theirs.tsx'
import { Avatar } from '../components/ui/Avatar.tsx'
import { External } from '../components/ui/External.tsx'
import { Confirm } from '../components/ui/Modal.tsx'
import { Rating } from '../components/ui/Rating.tsx'
import { Shelf } from '../components/ui/Shelf.tsx'
import { Failed, Loading } from '../components/ui/states.tsx'
import { Cover } from '../components/work/Cover.tsx'
import { api } from '../lib/api.ts'
import { dateOf } from '../lib/format.ts'
import { t } from '../lib/i18n.ts'
import { reload } from './people.tsx'

/** Alguien a quien sigo, frente a mi biblioteca. */
export default function Person({ id }: { id: number }) {
  const q = useQuery<Compare>({ queryKey: ['follows', id], queryFn: () => api(`/follows/${id}`) }),
    [leave, setLeave] = useState(false),
    [, go] = useLocation(),
    d = q.data
  if (q.error) return <Failed error={q.error} retry={() => q.refetch()} />
  if (!d) return <Loading />
  const row = (title: string, l: Compare['loved'], how: { take?: boolean; mine?: boolean }) =>
    !!l.length && (
      <Shelf title={title}>
        {l.map(w => (
          <TheirTile key={w.n} w={w} by={d.name} {...how} />
        ))}
      </Shelf>
    )
  return (
    <div className="page">
      <header>
        <div className="row" style={{ gap: 16 }}>
          <Avatar name={d.name} color={d.color} />
          <div>
            <Link className="link small" href="/gente">
              {t('Gente', 'People')}
            </Link>
            <h1>{d.name}</h1>
          </div>
        </div>
        <div className="row wrap">
          <External className="btn" href={d.url}>
            {t('Ver su página', 'View their page')}
          </External>
          <button className="btn quiet" onClick={() => setLeave(true)}>
            {t('Dejar de seguir', 'Unfollow')}
          </button>
        </div>
      </header>
      {d.error && (
        <p className="notice small">
          {d.error}. {t('Última lectura', 'Last read')}: {dateOf(d.checkedAt)}
        </p>
      )}
      <section className="section">
        {d.both ? (
          <>
            <p className="agree">
              {t(
                `Coinciden en ${d.agree} de las ${d.both} obras que calificaron los dos`,
                `You agree on ${d.agree} of the ${d.both} titles you both rated`,
              )}
            </p>
            <p className="muted small">
              {t('Coincidir es media estrella de diferencia o menos.', 'Agreeing means half a star apart or less.')}
              {d.both < 10 && ` ${t('Son pocas para sacar conclusiones.', 'That is too few to draw conclusions.')}`}
            </p>
          </>
        ) : (
          <p className="soft">
            {d.rates
              ? t('Todavía no han calificado la misma obra.', 'You have not rated the same title yet.')
              : t(
                  `${d.name} no publica sus calificaciones, así que no se pueden comparar.`,
                  `${d.name} does not publish ratings, so they cannot be compared.`,
                )}
          </p>
        )}
      </section>
      {row(t('Le gustó y no la has visto', 'Loved it, and you have not seen it'), d.forYou, { take: true })}
      {row(t('Los dos la tienen pendiente', 'On both your lists'), d.together, {})}
      {row(t('Les encantó a los dos', 'You both loved'), d.loved, { mine: true })}
      {row(t('En esto no coinciden', 'Where you disagree'), d.apart, { mine: true })}
      {row(
        t('Está viendo', 'Currently on'),
        d.now.map(x => x.work),
        { take: true },
      )}
      {!!d.reviews.length && (
        <section className="section">
          <h2>{t('Sus reseñas', 'Their reviews')}</h2>
          <ul className="news">
            {d.reviews.map(r => (
              <li key={r.n}>
                <Cover src={r.work.src} kind={r.work.kind} size="md" />
                <div className="grow">
                  <h3>{r.work.title}</h3>
                  <Rating value={r.work.rating} />
                  <Review {...r} title={r.work.title} />
                </div>
                <Take w={r.work} by={d.name} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {leave && (
        <Confirm
          title={t(`¿Dejar de seguir a ${d.name}?`, `Unfollow ${d.name}?`)}
          text={t(
            'Se borra la copia de lo que publica. Tu biblioteca no cambia.',
            'The copy of what they publish is deleted. Your library does not change.',
          )}
          action={t('Dejar de seguir', 'Unfollow')}
          close={() => setLeave(false)}
          run={async () => {
            await api(`/follows/${id}`, 'DELETE')
            await reload()
            go('/gente')
          }}
        />
      )}
    </div>
  )
}
