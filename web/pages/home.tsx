import { useQuery } from '@tanstack/react-query'
import { Link } from 'wouter'
import { FilmStrip, Gift, Tray, X } from '@phosphor-icons/react'
import type { home } from '../../server/library/home.ts'
import { Featured } from '../components/home/Featured.tsx'
import { FirstSteps, useFirstSteps } from '../components/home/FirstSteps.tsx'
import { RateNext } from '../components/home/RateNext.tsx'
import { Shelf } from '../components/ui/Shelf.tsx'
import { Tour } from '../components/ui/Tour.tsx'
import { Continue, Tile } from '../components/work/cards.tsx'
import { Failed, Loading } from '../components/ui/states.tsx'
import { MusicShelf } from '../components/music/MusicShelf.tsx'
import { markSeen, seen } from '../lib/guides.ts'
import { useMe } from '../lib/session.ts'
import { api } from '../lib/api.ts'
import { dayName, today } from '../lib/format.ts'
import { t } from '../lib/i18n.ts'
import { eventLabel, posLabel } from '../lib/progress.ts'

const yearsAgo = (day: string) => {
  const n = +today().slice(0, 4) - +day.slice(0, 4)
  return t(n === 1 ? 'Hace 1 año' : `Hace ${n} años`, n === 1 ? '1 year ago' : `${n} years ago`)
}
export function Home() {
  const q = useQuery<ReturnType<typeof home>>({ queryKey: ['home'], queryFn: () => api('/home') }),
    h = q.data
  const me = useMe()
  const steps = useFirstSteps(h?.start)
  if (q.error) return <Failed error={q.error} retry={() => q.refetch()} />
  if (!h) return <Loading />
  if (h.empty && !h.pending && !h.suggested)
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
            {!steps && (
              <Link className="btn big" href="/ajustes?ver=datos">
                {t('Importar historial', 'Import history')}
              </Link>
            )}
          </div>
        </div>
        <FirstSteps start={h.start} />
        <Tour id="inicio" />
      </div>
    )
  const rest = h.continue.filter(c => c.id !== h.featured[0]?.id)
  return (
    <div className="page home">
      <h1 className="sr">{t('Voy en', 'Where I am')}</h1>
      {h.featured.length ? (
        <Featured items={h.featured} />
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
      <FirstSteps start={h.start} />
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
      {h.misread > 0 && me && me.role !== 'child' && !seen(me, 'episodios') && (
        <div className="notice">
          <FilmStrip size={22} aria-hidden />
          <Link href="/ajustes?ver=datos#revisar">
            {t(
              `${h.misread} películas de Netflix parecen episodios. Revisar`,
              `${h.misread} Netflix movies look like episodes. Review`,
            )}
          </Link>
          <button
            className="btn quiet icon"
            aria-label={t('No volver a avisar', 'Do not show again')}
            onClick={() => markSeen('episodios')}
          >
            <X size={18} />
          </button>
        </div>
      )}
      {h.suggested > 0 && (
        <Link className="notice" href="/por-confirmar">
          <Gift size={22} aria-hidden />
          <span>
            {t(
              h.suggested === 1 ? 'Te recomendaron algo' : `Te recomendaron ${h.suggested} cosas`,
              h.suggested === 1 ? 'You have a recommendation' : `You have ${h.suggested} recommendations`,
            )}
          </span>
        </Link>
      )}
      {!!rest.length && (
        <Shelf
          wide
          title={t('Seguir', 'Continue')}
          more={
            h.continueTotal > 20 && (
              <Link className="link" href="/biblioteca?status=active">
                {t(`Ver los ${h.continueTotal}`, `See all ${h.continueTotal}`)}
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
        <Shelf
          title={t('Pendientes', 'Planned')}
          more={
            <>
              <Link className="link" href="/hoy">
                {t('Ayúdame a elegir', 'Help me choose')}
              </Link>
              <Link className="link" href="/biblioteca?status=planned">
                {t('Ver todos', 'See all')}
              </Link>
            </>
          }
        >
          {h.planned.map(x => (
            <li key={x.id}>
              <Tile c={x} />
            </li>
          ))}
        </Shelf>
      )}
      {me?.music && <MusicShelf />}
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
      <RateNext />
      {!!h.memories.length && (
        <Shelf title={t('Un día como hoy', 'On this day')}>
          {h.memories.map(x => (
            <li key={x.id}>
              <Tile c={x} note={yearsAgo(x.day)} />
            </li>
          ))}
        </Shelf>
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
      <Tour id="inicio" />
    </div>
  )
}
