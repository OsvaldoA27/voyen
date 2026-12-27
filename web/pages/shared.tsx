import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Shared } from '../../server/social/shares.ts'
import { BarList } from '../components/stats/BarList.tsx'
import { Brand } from '../components/layout/Brand.tsx'
import { Cover } from '../components/work/Cover.tsx'
import { Heatmap } from '../components/stats/Heatmap.tsx'
import { YearFigures } from '../components/social/YearFigures.tsx'
import { MyVoyen } from '../components/social/MyVoyen.tsx'
import { Rating } from '../components/ui/Rating.tsx'
import { api } from '../lib/api.ts'
import { hours } from '../lib/format.ts'
import { t } from '../lib/i18n.ts'
import { useFront } from '../lib/session.ts'
import { kindName, kindPlural } from '../lib/kinds.ts'

/** Lo que ve quien recibe un enlace. No necesita cuenta. */
export default function SharedPage({ code, signedIn }: { code: string; signedIn: boolean }) {
  const q = useQuery<Shared>({ queryKey: ['public', code], queryFn: () => api(`/public/${code}`) }),
    d = q.data,
    front = useFront(),
    [ask, setAsk] = useState(false),
    receive = `/recibir?de=${encodeURIComponent(location.origin + location.pathname)}`,
    heading = d?.kind === 'year' ? (d.by ? t(`El ${d.title} de ${d.by}`, `${d.by} in ${d.title}`) : d.title) : d?.title
  useEffect(() => {
    if (heading) document.title = `${heading} · Voyen`
  }, [heading])
  if (q.error)
    return (
      <main className="gate">
        <div className="empty">
          <h1>{t('Este enlace ya no existe', 'This link no longer exists')}</h1>
          <p className="soft">
            {t('Quien lo compartió lo quitó o venció.', 'Whoever shared it removed it, or it expired.')}
          </p>
          <a className="btn" href={front}>
            {t('Ir a Voyen', 'Go to Voyen')}
          </a>
        </div>
      </main>
    )
  if (!d) return null
  const one = d.kind === 'work' ? d.items[0] : null,
    src = (i: Shared['items'][number]) => (i.cover ? `/api/public/${code}/covers/${i.n}` : i.coverUrl)
  const get = (
    <div className="row wrap">
      {d.kind !== 'year' && (
        <a
          className="btn main-action big"
          href={receive}
          onClick={e => !signedIn && (e.preventDefault(), setAsk(true))}
        >
          {t('Agregar a mi Voyen', 'Add to my Voyen')}
        </a>
      )}
      {d.kind === 'list' && (
        <a className="btn big" href={`/api/public/${code}?download=1`} download>
          {t('Descargar', 'Download')}
        </a>
      )}
    </div>
  )
  return (
    <div className="shared">
      <header>
        <a href={front}>
          <Brand />
        </a>
      </header>
      <main className={one ? 'one' : ''}>
        {one && <Cover src={src(one)} kind={one.kind} />}
        <div className="stack">
          <div>
            <h1>{heading}</h1>
            <p className="soft">
              {one
                ? [kindName(one.kind), one.year, one.creator].filter(Boolean).join(', ')
                : d.kind === 'list' && d.by && t(`Una lista de ${d.by}`, `A list by ${d.by}`)}
            </p>
          </div>
          {one && <Rating value={one.rating} by={d.by} />}
          {d.message && <p className="lede pre">{d.message}</p>}
          {one?.summary && <p className="soft about">{one.summary}</p>}
          {get}
        </div>
        {d.year && (
          <>
            <YearFigures y={d.year} />
            <Heatmap s={{ year: +d.title, days: d.year.days }} />
            <section className="section">
              <h2>{t('En qué se fue el tiempo', 'Where the time went')}</h2>
              <BarList
                lead
                rows={d.year.kinds.map(k => ({
                  key: k.kind,
                  name: kindPlural(k.kind),
                  value: k.minutes,
                  text: hours(k.minutes),
                }))}
              />
            </section>
          </>
        )}
        {!one && !!d.items.length && (
          <section className="section">
            {d.kind === 'year' && <h2>{t('Lo que más le gustó', 'Favorites')}</h2>}
            <ol className="grid">
              {d.items.map((i, n) => (
                <li key={i.n} className="tile">
                  <Cover src={src(i)} kind={i.kind} />
                  <div>
                    <b>
                      {d.kind === 'list' && <span className="muted num">{n + 1}. </span>}
                      {i.title}
                    </b>
                    <span className="muted small num">{[kindName(i.kind), i.year].filter(Boolean).join(', ')}</span>
                    <Rating value={i.rating} />
                    {i.note && <p className="soft small">{i.note}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}
      </main>
      <footer className="muted small">
        {t(
          'Hecho con Voyen, un registro personal de todo lo que ves, lees y juegas. ',
          'Made with Voyen, a personal log of everything you watch, read and play. ',
        )}
        <a className="link" href={front}>
          {t('Conócelo', 'See what it is')}
        </a>
      </footer>
      {ask && <MyVoyen go={receive} close={() => setAsk(false)} />}
    </div>
  )
}
