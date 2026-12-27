import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'wouter'
import type { stats } from '../../server/library/stats.ts'
import { Goals } from '../components/stats/Goals.tsx'
import { ShareDialog } from '../components/social/ShareDialog.tsx'
import type { Me } from '../lib/types.ts'
import { BarList } from '../components/stats/BarList.tsx'
import { Heatmap } from '../components/stats/Heatmap.tsx'
import { Failed, Loading } from '../components/ui/states.tsx'
import { api } from '../lib/api.ts'
import { dateOf, hours, money, nf, trend } from '../lib/format.ts'
import { genreName } from '../lib/genres.ts'
import { t } from '../lib/i18n.ts'
import { Select } from '../components/ui/Select.tsx'
import { kindMode, kindPlural, kindUnit } from '../lib/kinds.ts'

type S = ReturnType<typeof stats>
export default function Numbers({ me }: { me: Me }) {
  const [share, setShare] = useState(false)
  const [year, setYear] = useState(''),
    q = useQuery<S>({
      queryKey: ['stats', year],
      queryFn: () => api(`/stats${year ? `?year=${year}` : ''}`),
      placeholderData: p => p,
    }),
    s = q.data
  if (q.error) return <Failed error={q.error} retry={() => q.refetch()} />
  if (!s) return <Loading />
  const units = (k: S['byKind'][number]) =>
    kindMode(k.kind) === 'once' || kindMode(k.kind) === 'time'
      ? k.works === 1
        ? t('1 obra', '1 title')
        : t(`${nf(k.works)} obras`, `${nf(k.works)} titles`)
      : `${nf(k.units)} ${kindUnit(k.kind)}${k.units === 1 ? '' : 's'}`
  return (
    <div className="page">
      <header>
        <h1>{t('Números', 'Stats')}</h1>
        <div className="row wrap">
          {year && me.role !== 'child' && s.minutes > 0 && (
            <button className="btn" onClick={() => setShare(true)}>
              {t(`Compartir mi ${year}`, `Share my ${year}`)}
            </button>
          )}
          {s.years.length > 0 && (
            <Select
              bare
              label={t('Periodo', 'Period')}
              value={year}
              onPick={setYear}
              options={[['', t('Todo el tiempo', 'All time')], ...s.years.map(String)]}
            />
          )}
        </div>
      </header>
      {share && <ShareDialog kind="year" id={+year} title={year} close={() => setShare(false)} />}
      {!s.minutes ? (
        <div className="empty">
          <h2>{t('Aún no hay qué contar', 'Nothing to count yet')}</h2>
          <p className="soft">
            {t(
              'Con tu primer registro aparecen aquí tus horas, rachas y lugares.',
              'Your hours, streaks and places appear here with your first entry.',
            )}
          </p>
        </div>
      ) : (
        <>
          <dl className="figures">
            <div>
              <dt>{t('Tiempo', 'Time')}</dt>
              <dd>
                {hours(s.minutes)}
                <small>
                  {trend(s.minutes, s.before) && `${trend(s.minutes, s.before)}, `}
                  {s.estimatedShare > 0.01
                    ? t(`${nf(s.estimatedShare * 100)}% estimado`, `${nf(s.estimatedShare * 100)}% estimated`)
                    : t('medido', 'measured')}
                </small>
              </dd>
            </div>
            <div>
              <dt>{t('Registros', 'Entries')}</dt>
              <dd>
                {nf(s.events)}
                <small>{t('con fecha', 'with a date')}</small>
              </dd>
            </div>
            <div>
              <dt>{t('Días activos', 'Active days')}</dt>
              <dd>
                {nf(s.activeDays)}
                <small>
                  {s.activeDays
                    ? t(`${nf(s.events / s.activeDays, 1)} por día`, `${nf(s.events / s.activeDays, 1)} per day`)
                    : ' '}
                </small>
              </dd>
            </div>
            <div>
              <dt>{t('Mejor racha', 'Best streak')}</dt>
              <dd>
                {t(
                  s.streak.best === 1 ? '1 día' : `${s.streak.best} días`,
                  s.streak.best === 1 ? '1 day' : `${s.streak.best} days`,
                )}

                <small>
                  {s.streak.current
                    ? t(`${s.streak.current} ahora`, `${s.streak.current} now`)
                    : t('sin racha ahora', 'no streak now')}
                </small>
              </dd>
            </div>
          </dl>
          <section className="section">
            <h2>
              {s.year
                ? t(`Cada día de ${s.year}`, `Every day of ${s.year}`)
                : t('Los últimos 12 meses', 'The last 12 months')}
            </h2>
            <Heatmap s={s} />
          </section>
          <div className="two">
            <section className="section">
              <h2>{t('En qué se va el tiempo', 'Where the time goes')}</h2>
              <BarList
                lead
                rows={s.byKind.map(k => ({
                  key: k.kind,
                  name: kindPlural(k.kind),
                  sub: units(k),
                  value: k.minutes,
                  text: hours(k.minutes),
                }))}
              />
            </section>
            <Goals goals={s.goals} year={s.year} />
            {s.taste.genres.length > 2 && (
              <section className="section">
                <div>
                  <h2>{t('Qué géneros', 'Which genres')}</h2>
                  <p className="muted small num">
                    {s.taste.known < s.taste.works
                      ? t(
                          `Se conoce el género de ${nf(s.taste.known)} de ${nf(s.taste.works)} obras`,
                          `Genre known for ${nf(s.taste.known)} of ${nf(s.taste.works)} titles`,
                        )
                      : t('Una obra puede contar en varios', 'A title can count in several')}
                  </p>
                </div>
                <BarList
                  rows={s.taste.genres.slice(0, 8).map(g => ({
                    key: g.genre,
                    name: genreName(g.genre),
                    sub:
                      g.rating == null ? undefined : t(`le das ${nf(g.rating, 1)}`, `you give it ${nf(g.rating, 1)}`),
                    value: g.minutes,
                    text: hours(g.minutes),
                  }))}
                />
              </section>
            )}
            {s.taste.decades.length > 1 && (
              <section className="section">
                <h2>{t('De qué época', 'From which decade')}</h2>
                <BarList
                  rows={s.taste.decades.slice(0, 8).map(d => ({
                    key: String(d.decade),
                    name: t(`Años ${d.decade}`, `${d.decade}s`),
                    value: d.works,
                    text: d.works === 1 ? t('1 obra', '1 title') : t(`${nf(d.works)} obras`, `${nf(d.works)} titles`),
                  }))}
                />
              </section>
            )}
            {s.platforms.length > 0 && (
              <section className="section">
                <h2>{t('Dónde', 'Where')}</h2>
                <BarList
                  rows={s.platforms
                    .slice(0, 8)
                    .map(p => ({ key: p.platform, name: p.platform, value: p.minutes, text: hours(p.minutes) }))}
                />
              </section>
            )}
            <section className="section">
              <h2>{t('A lo que más tiempo le diste', 'What you gave most time to')}</h2>
              <table>
                <tbody>
                  {s.top.map(w => (
                    <tr key={w.id}>
                      <td>
                        <Link href={`/obra/${w.id}`}>{w.title}</Link>
                      </td>
                      <td className="r num soft">{hours(w.minutes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            {s.companions.length > 0 && (
              <section className="section">
                <h2>{t('Con quién', 'With whom')}</h2>
                <BarList
                  rows={s.companions.map(p => ({
                    key: p.companions,
                    name: p.companions,
                    value: p.minutes,
                    text: hours(p.minutes),
                  }))}
                />
              </section>
            )}
            {s.ratings.length > 0 && (
              <section className="section">
                <h2>{t('Cómo calificas', 'How you rate')}</h2>
                <table>
                  <thead>
                    <tr>
                      <th>{t('Estrellas', 'Stars')}</th>
                      <th className="r">{t('Obras', 'Titles')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...s.ratings].reverse().map(r => (
                      <tr key={r.rating}>
                        <td className="num">{nf(r.rating, 1)}</td>
                        <td className="r num">{nf(r.n)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}
            {s.recommended.length > 0 && (
              <section className="section">
                <h2>{t('Quién te recomienda bien', 'Whose recommendations work')}</h2>
                <table>
                  <thead>
                    <tr>
                      <th>{t('De', 'From')}</th>
                      <th className="r">{t('Obras', 'Titles')}</th>
                      <th className="r">{t('Tu promedio', 'Your average')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.recommended.map(r => (
                      <tr key={r.name}>
                        <td>{r.name}</td>
                        <td className="r num">{nf(r.n)}</td>
                        <td className="r num">
                          {r.rating == null ? t('sin calificar', 'not rated') : nf(r.rating, 1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}
            {s.dropped.length > 0 && (
              <section className="section">
                <h2>{t('Por qué abandonas', 'Why you drop things')}</h2>
                <table>
                  <tbody>
                    {s.dropped.map(d => (
                      <tr key={d.reason}>
                        <td>{d.reason || t('Sin motivo', 'No reason given')}</td>
                        <td className="r num">{d.n}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}
            {s.stale.length > 0 && (
              <section className="section">
                <h2>{t('Lo que más lleva esperando', 'Waiting the longest')}</h2>
                <table>
                  <tbody>
                    {s.stale.map(w => (
                      <tr key={w.id}>
                        <td>
                          <Link href={`/obra/${w.id}`}>{w.title}</Link>
                        </td>
                        <td className="r soft small">
                          {t('desde', 'since')} {dateOf(w.since, { month: 'short', year: 'numeric' })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}
          </div>
          <section className="section">
            <h2>{t('Lo que te cuesta cada hora', 'What each hour costs you')}</h2>
            {s.subscriptions.length ? (
              <table>
                <thead>
                  <tr>
                    <th>{t('Suscripción', 'Subscription')}</th>
                    <th className="r">{t('Al mes', 'Per month')}</th>
                    <th className="r">{t('Últimos 30 días', 'Last 30 days')}</th>
                    <th className="r">{t('Por hora', 'Per hour')}</th>
                  </tr>
                </thead>
                <tbody>
                  {s.subscriptions.map(x => (
                    <tr key={x.id}>
                      <td>{x.platform}</td>
                      <td className="r num">{money(x.price, x.currency)}</td>
                      <td className="r num">{hours(x.minutes)}</td>
                      <td className="r num">
                        {x.perHour == null ? t('sin uso', 'unused') : money(x.perHour, x.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="soft">
                {t('Anota tus suscripciones en ', 'Add your subscriptions in ')}
                <Link className="link" href="/ajustes#suscripciones">
                  {t('Ajustes', 'Settings')}
                </Link>
                {t(' y sabrás cuál vale la pena.', ' to see which one is worth it.')}
              </p>
            )}
          </section>
        </>
      )}
    </div>
  )
}
