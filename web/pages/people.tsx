import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation, useSearchParams } from 'wouter'
import type { Follow, News } from '../../server/social/follow.ts'
import { Review } from '../components/social/Review.tsx'
import { Take } from '../components/social/Theirs.tsx'
import { Avatar } from '../components/ui/Avatar.tsx'
import { Modal } from '../components/ui/Modal.tsx'
import { Rating } from '../components/ui/Rating.tsx'
import { Field, FormActions } from '../components/ui/fields.tsx'
import { Failed, Loading } from '../components/ui/states.tsx'
import { Cover } from '../components/work/Cover.tsx'
import { api, qc } from '../lib/api.ts'
import { formData } from '../lib/form.ts'
import { byDay, dayName } from '../lib/format.ts'
import { useAct } from '../lib/hooks.ts'
import { t } from '../lib/i18n.ts'
import { posLabel } from '../lib/progress.ts'

export const reload = () => Promise.all(['follows', 'news', 'me'].map(k => qc.invalidateQueries({ queryKey: [k] })))

/** La gente que sigo y lo último que hizo cada quien. */
export default function People() {
  const [sp, setSp] = useSearchParams(),
    [ask, setAsk] = useState(sp.has('seguir')),
    who = useQuery<Follow[]>({ queryKey: ['follows'], queryFn: () => api('/follows') }),
    news = useQuery<News[]>({ queryKey: ['news'], queryFn: () => api('/follows/news') })
  useEffect(() => {
    // Al abrir se pregunta a sus Voyen si hay algo nuevo; mientras, se ve lo último que se leyó.
    api('/follows/refresh', 'POST', {})
      .then(() => Promise.all([who.refetch(), news.refetch()]))
      .catch(() => {})
  }, [])
  if (who.error) return <Failed error={who.error} retry={() => who.refetch()} />
  if (!who.data) return <Loading />
  const days = byDay(news.data ?? [])
  return (
    <div className="page">
      <header>
        <h1>{t('Gente', 'People')}</h1>
        {!!who.data.length && (
          <button className="btn main-action" onClick={() => setAsk(true)}>
            {t('Seguir a alguien', 'Follow someone')}
          </button>
        )}
      </header>
      {who.data.length ? (
        <>
          <ul className="people-row">
            {who.data.map(p => (
              <li key={p.id}>
                <Link href={`/gente/${p.id}`} className="person-chip">
                  <Avatar name={p.name} color={p.color} />
                  <span>
                    <b className="clip">{p.name}</b>
                    <span className="muted small">
                      {p.error ? t('No se pudo leer', 'Could not be read') : t('Comparar gustos', 'Compare tastes')}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {days.length ? (
            days.map(([day, l]) => (
              <section key={day} className="section">
                <h2>{day ? dayName(day) : t('Sin fecha', 'No date')}</h2>
                <ul className="news">
                  {l.map((n, i) => (
                    <li key={i}>
                      <Cover src={n.work.src} kind={n.work.kind} size="md" />
                      <div className="grow">
                        <p className="soft small">
                          {n.review
                            ? t(`Reseña de ${n.who.name}`, `${n.who.name}'s review`)
                            : [n.who.name, n.at && posLabel(n.work.kind, { ...n.at, numberFrom: n.at.from })]
                                .filter(Boolean)
                                .join(', ')}
                        </p>
                        <h3>{n.work.title}</h3>
                        <Rating value={n.work.rating} />
                        {n.review && <Review {...n.review} title={n.work.title} />}
                      </div>
                      <Take w={n.work} by={n.who.name} />
                    </li>
                  ))}
                </ul>
              </section>
            ))
          ) : (
            <p className="soft">
              {t('Nadie ha publicado reseñas ni historial todavía.', 'Nobody has published reviews or history yet.')}
            </p>
          )}
        </>
      ) : (
        <div className="empty">
          <h2>{t('Sigue a alguien que use Voyen', 'Follow someone who uses Voyen')}</h2>
          <p className="soft">
            {t(
              'Con la dirección de su página pública verás lo que ve, sus reseñas y en qué coinciden. La otra persona no recibe aviso.',
              'With the address of their public page you will see what they watch, their reviews and where you agree. They are not notified.',
            )}
          </p>
          <div className="row wrap" style={{ justifyContent: 'center' }}>
            <button className="btn main-action" onClick={() => setAsk(true)}>
              {t('Seguir a alguien', 'Follow someone')}
            </button>
            <Link className="btn" href="/ajustes?ver=perfil#pagina">
              {t('Crear mi página', 'Create my page')}
            </Link>
          </div>
        </div>
      )}
      {ask && (
        <FollowDialog
          url={sp.get('seguir') ?? ''}
          close={() => {
            setAsk(false)
            setSp({}, { replace: true })
          }}
        />
      )}
    </div>
  )
}
/** Llegar desde un enlace deja la dirección escrita, pero seguir siempre lo decide la persona. */
function FollowDialog({ url, close }: { url: string; close: () => void }) {
  const [busy, act] = useAct(),
    [, go] = useLocation()
  return (
    <Modal title={t('Seguir a alguien', 'Follow someone')} close={close}>
      <form
        onSubmit={e => {
          const d = formData(e)
          act(async () => {
            const r = await api('/follows', 'POST', { url: d.url })
            await reload()
            go(`/gente/${r.id}`)
          })
        }}
      >
        <Field label={t('Dirección de su página', 'Address of their page')}>
          <input
            className="input"
            name="url"
            type="url"
            required
            autoFocus
            defaultValue={url}
            placeholder="https://voyen.ejemplo.org/u/ana"
          />
        </Field>
        <p className="muted small">
          {t(
            'Tu Voyen la lee cada hora. No se le avisa a nadie.',
            'Your Voyen reads it every hour. Nobody is notified.',
          )}
        </p>
        <FormActions close={close} submit={t('Seguir', 'Follow')} busy={busy} />
      </form>
    </Modal>
  )
}
