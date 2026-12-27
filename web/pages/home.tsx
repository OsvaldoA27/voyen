import { useQuery } from '@tanstack/react-query'
import { Link } from 'wouter'
import { Tray } from '@phosphor-icons/react'
import type { home } from '../../server/library.ts'
import { Advance, Resume } from '../components/Advance.tsx'
import { Backdrop } from '../components/Backdrop.tsx'
import { Cover } from '../components/Cover.tsx'
import { Ribbon } from '../components/Ribbon.tsx'
import { Shelf } from '../components/Shelf.tsx'
import { Continue, Tile } from '../components/cards.tsx'
import { Failed, Loading } from '../components/states.tsx'
import { api } from '../lib/api.ts'
import { dayName } from '../lib/format.ts'
import { t } from '../lib/i18n.ts'
import { kindName } from '../lib/kinds.ts'
import { eventLabel, posLabel, whereAmI } from '../lib/progress.ts'

export function Home() {
  const q = useQuery<ReturnType<typeof home>>({ queryKey: ['home'], queryFn: () => api('/home') }),
    h = q.data
  if (q.error) return <Failed error={q.error} retry={() => q.refetch()} />
  if (!h) return <Loading />
  if (h.empty && !h.pending)
    return (
      <div className="page">
        <div className="empty">
          <img src="/mark.svg" alt="" />
          <h1>{t('¿En qué vas?', 'Where did you leave off?')}</h1>
          <p className="soft">
            {t(
              'Agrega lo que estás viendo, leyendo o jugando. Voyen recuerda el punto exacto y te lleva de vuelta.',
              'Add what you are watching, reading or playing. Voyen remembers the exact spot and takes you back.',
            )}
          </p>
          <div className="row wrap">
            <Link className="btn main-action big" href="/buscar">
              {t('Buscar algo', 'Find something')}
            </Link>
            <Link className="btn big" href="/ajustes#importar">
              {t('Importar historial', 'Import history')}
            </Link>
          </div>
        </div>
      </div>
    )
  const [c, ...rest] = h.continue,
    p = c?.progress
  return (
    <div className="page home">
      <h1 className="sr">{t('Voy en', 'Where I am')}</h1>
      {c ? (
        <section className="lead" aria-label={c.title}>
          <Backdrop c={c} />
          <div className="body">
            <Link href={`/obra/${c.id}`}>
              <h2>{c.title}</h2>
            </Link>
            <p className="where num">{p.number != null ? whereAmI(c, true) : whereAmI(c)}</p>
            <p className="soft">
              {p.next?.number != null
                ? t(`Sigue ${posLabel(c.kind, p.next)}`, `Next up ${posLabel(c.kind, p.next)}`) +
                  (p.next.title ? `: ${p.next.title}` : '')
                : p.total && p.number != null
                  ? t(`de ${p.total}`, `of ${p.total}`)
                  : kindName(c.kind)}
            </p>
            <Ribbon c={c} />
            <div className="row wrap do">
              <Advance c={c} big />
              <Resume c={c} big />
            </div>
          </div>
          {!c.backdrop && (
            <Link className="poster" href={`/obra/${c.id}`} tabIndex={-1} aria-hidden>
              <Cover src={c.cover} kind={c.kind} />
            </Link>
          )}
        </section>
      ) : (
        <div className="empty">
          <h2>{t('Nada a medias', 'Nothing in progress')}</h2>
          <p className="soft">
            {h.upToDate
              ? t(
                  `Estás al día en ${h.upToDate}. Vuelven aquí cuando salga algo nuevo.`,
                  `You are caught up on ${h.upToDate}. They return here when something new comes out.`,
                )
              : t('Empieza algo de tus pendientes.', 'Start something from your list.')}
          </p>
        </div>
      )}
      {h.pending > 0 && (
        <Link className="notice" href="/por-confirmar">
          <Tray size={22} aria-hidden />
          <span>
            {t(
              h.pending === 1 ? 'Hay 1 registro por confirmar' : `Hay ${h.pending} registros por confirmar`,
              h.pending === 1 ? '1 entry to confirm' : `${h.pending} entries to confirm`,
            )}
          </span>
        </Link>
      )}
      {!!rest.length && (
        <Shelf
          title={t('También vas en', 'Also in progress')}
          more={
            rest.length > 20 && (
              <Link className="link" href="/biblioteca?status=active">
                {t(`Ver los ${h.continue.length}`, `See all ${h.continue.length}`)}
              </Link>
            )
          }
        >
          {rest.slice(0, 20).map(x => (
            <Continue key={x.id} c={x} />
          ))}
        </Shelf>
      )}
      {!!h.planned.length && (
        <Shelf title={t('Pendientes', 'Planned')}>
          {h.planned.map(x => (
            <li key={x.id}>
              <Tile c={x} />
            </li>
          ))}
        </Shelf>
      )}
      {!!h.upcoming.length && (
        <section className="section">
          <h2>{t('Próximos', 'Upcoming')}</h2>
          <ul className="dated">
            {h.upcoming.slice(0, 6).map(u => (
              <li key={u.id}>
                <span className="muted small">{dayName(u.date)}</span>
                <Link href={`/obra/${u.id}`}>
                  <h3>{u.title}</h3>
                </Link>
                <span className="soft small num">{posLabel(u.kind, u)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!!h.recent.length && (
        <section className="section">
          <div className="row between">
            <h2>{t('Lo último', 'Latest')}</h2>
            <Link className="link small" href="/diario">
              {t('Ver diario', 'Open diary')}
            </Link>
          </div>
          <ul className="dated">
            {h.recent.map(e => (
              <li key={e.id}>
                <span className="muted small">{dayName(e.day!)}</span>
                <Link href={`/obra/${e.workId}`}>
                  <h3>{e.title}</h3>
                </Link>
                {eventLabel(e) && <span className="soft small num clip">{eventLabel(e)}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
