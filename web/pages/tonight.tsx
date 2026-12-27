import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation } from 'wouter'
import { DiceFive } from '@phosphor-icons/react'
import type { Wish, tonight } from '../../server/social/together.ts'
import { Cover } from '../components/work/Cover.tsx'
import { People } from '../components/social/People.tsx'
import { Tour } from '../components/ui/Tour.tsx'
import { Select } from '../components/ui/Select.tsx'
import { Failed, Loading } from '../components/ui/states.tsx'
import { api } from '../lib/api.ts'
import { hours } from '../lib/format.ts'
import { t } from '../lib/i18n.ts'
import { kindName, kindPlural } from '../lib/kinds.ts'
import { useProfiles } from '../lib/profile.ts'
import type { Me } from '../lib/types.ts'

const line = (w: Wish) =>
  [kindName(w.kind), w.year, w.minutes && hours(w.minutes), w.where[0]].filter(Boolean).join(', ')
/** Decidir rápido entre lo que ya querían ver. */
export default function Tonight({ me }: { me: Me }) {
  const people = (useProfiles(me.profiles > 1).data ?? []).filter(p => p.id !== me.id),
    [who, setWho] = useState<number[]>([]),
    [kind, setKind] = useState('movie'),
    [minutes, setMinutes] = useState(''),
    [platform, setPlatform] = useState(''),
    [pick, setPick] = useState<Wish | null>(null),
    [, go] = useLocation()
  const qs = new URLSearchParams({ with: who.join(','), kind, minutes, platform }).toString(),
    q = useQuery<ReturnType<typeof tonight>>({
      queryKey: ['tonight', qs],
      queryFn: () => api(`/tonight?${qs}`),
      placeholderData: p => p,
    }),
    items = q.data?.items ?? [],
    together = who.length > 0
  const change =
    <V,>(f: (v: V) => void) =>
    (v: V) => {
      setPick(null)
      f(v)
    }
  const roll = () => {
    // Si hay cosas que quieren todos, el azar escoge entre esas.
    const most = items[0].who.length,
      pool = items.filter(i => i.who.length === most && i.title !== pick?.title)
    setPick((pool.length ? pool : items)[Math.floor(Math.random() * (pool.length || items.length))])
  }
  return (
    <div className="page">
      <header>
        <div>
          <h1>
            {people.length
              ? t('¿Qué vemos hoy?', 'What to watch tonight')
              : t('¿Qué veo hoy?', 'What to watch tonight')}
          </h1>
          <p className="soft" style={{ marginTop: 8, maxWidth: '60ch' }}>
            {people.length
              ? t(
                  'Sale de los pendientes. Lo que quieren todos va primero.',
                  'Taken from your lists. What everyone wants comes first.',
                )
              : t('Sale de tus pendientes, según el tiempo que tengas.', 'Taken from your list, by the time you have.')}
          </p>
        </div>
        <button className="btn main-action big" data-guide="elegir" disabled={!items.length} onClick={roll}>
          <DiceFive size={20} aria-hidden />
          {pick ? t('Elegir otra', 'Pick another') : t('Elegir por mí', 'Pick for me')}
        </button>
      </header>
      <Tour id="hoy" />
      <div className="filters" data-guide="filtros">
        {!!people.length && (
          <People label={t('¿Con quién?', 'With whom?')} people={people} value={who} onChange={change(setWho)} />
        )}
        <div className="fields">
          <Select
            label={t('Tipo', 'Type')}
            value={kind}
            onPick={change(setKind)}
            options={[['', t('Todo', 'All')], ...me.kinds.map(k => [k.slug, kindPlural(k.slug)] as const)]}
          />
          <Select
            label={t('Tiempo disponible', 'Time available')}
            value={minutes}
            onPick={change(setMinutes)}
            options={[
              ['', t('El que haga falta', 'As long as it takes')],
              ['30', t('Media hora', 'Half an hour')],
              ['60', t('Una hora', 'One hour')],
              ['100', t('Hora y media', 'An hour and a half')],
              ['130', t('Dos horas', 'Two hours')],
            ]}
          />
          {!!q.data?.platforms.length && (
            <Select
              label={t('Dónde', 'Where')}
              value={platform}
              onPick={change(setPlatform)}
              options={[['', t('Cualquier lugar', 'Anywhere')], ...q.data.platforms]}
            />
          )}
        </div>
      </div>
      {!!q.data?.closed.length && (
        <p className="soft small" role="status">
          {t(
            `${q.data.closed.join(', ')}: aún no comparte sus pendientes. Se activa en Ajustes, Perfil.`,
            `${q.data.closed.join(', ')}: list not shared yet. It can be turned on in Settings, Profile.`,
          )}
        </p>
      )}
      <div aria-live="polite">
        {pick && (
          <article className="panel pick" key={pick.title}>
            <Cover src={pick.cover} kind={pick.kind} />
            <div className="stack">
              <div>
                <h2>{pick.title}</h2>
                <p className="soft">{line(pick)}</p>
                {together && (
                  <p className="soft small">
                    {t(`Lo quiere ver: ${pick.who.join(', ')}`, `Wanted by: ${pick.who.join(', ')}`)}
                  </p>
                )}
              </div>
              {pick.summary && <p className="soft about">{pick.summary}</p>}
              {pick.workId && (
                <Link className="btn main-action" style={{ justifySelf: 'start' }} href={`/obra/${pick.workId}`}>
                  {t('Ver esta', 'Watch this')}
                </Link>
              )}
            </div>
          </article>
        )}
      </div>
      {q.error ? (
        <Failed error={q.error} retry={() => q.refetch()} />
      ) : !q.data ? (
        <Loading />
      ) : items.length ? (
        <ul className="grid">
          {items.map(w => {
            const tile = (
              <>
                <Cover src={w.cover} kind={w.kind} />
                <div>
                  <b>{w.title}</b>
                  <span className="muted small num">{line(w)}</span>
                  {together && <span className="small who-wants">{w.who.join(', ')}</span>}
                </div>
              </>
            )
            return (
              <li key={`${w.kind}${w.title}${w.year}`}>
                {w.workId ? (
                  <Link className="tile" href={`/obra/${w.workId}`}>
                    {tile}
                  </Link>
                ) : (
                  <div className="tile">{tile}</div>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="empty">
          <h2>{t('Nada con esos filtros', 'Nothing matches those filters')}</h2>
          <p className="soft">
            {t(
              'Prueba con más tiempo u otro tipo, o agrega pendientes.',
              'Try more time or another type, or add to your list.',
            )}
          </p>
          <button className="btn" onClick={() => go('/buscar')}>
            {t('Buscar algo', 'Find something')}
          </button>
        </div>
      )}
    </div>
  )
}
