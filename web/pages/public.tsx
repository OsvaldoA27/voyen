import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Rss } from '@phosphor-icons/react'
import type { PublicProfile } from '../../server/social/profile.ts'
import { BarList } from '../components/stats/BarList.tsx'
import { Heatmap } from '../components/stats/Heatmap.tsx'
import { Brand } from '../components/layout/Brand.tsx'
import { MyVoyen } from '../components/social/MyVoyen.tsx'
import { Review } from '../components/social/Review.tsx'
import { YearFigures } from '../components/social/YearFigures.tsx'
import { Avatar } from '../components/ui/Avatar.tsx'
import { Modal } from '../components/ui/Modal.tsx'
import { Rating } from '../components/ui/Rating.tsx'
import { Shelf } from '../components/ui/Shelf.tsx'
import { Cover } from '../components/work/Cover.tsx'
import { countOf } from '../components/library/ListsView.tsx'
import { api } from '../lib/api.ts'
import { byDay, dateOf, hours } from '../lib/format.ts'
import { t } from '../lib/i18n.ts'
import { useFront, useHosted } from '../lib/session.ts'
import { kindName, kindPlural } from '../lib/kinds.ts'
import { posLabel } from '../lib/progress.ts'

type W = PublicProfile['works'][number]

export const NoPage = () => (
  <main className="gate">
    <div className="empty">
      <h1>{t('Aquí no hay una página', 'There is no page here')}</h1>
      <p className="soft">
        {t(
          'Revisa la dirección. También pudo apagarla su dueño.',
          'Check the address. Its owner may have turned it off.',
        )}
      </p>
    </div>
  </main>
)
/** La página de una persona: lo que eligió enseñar y sus enlaces. No necesita cuenta. */
export default function PublicPage({ handle, signedIn }: { handle: string; signedIn: boolean }) {
  const q = useQuery<PublicProfile>({
      queryKey: ['public-profile', handle],
      queryFn: () => api(`/public/u/${encodeURIComponent(handle)}`),
      retry: false,
    }),
    d = q.data,
    front = useFront(),
    hosted = useHosted(),
    [ask, setAsk] = useState(false),
    [list, setList] = useState<PublicProfile['lists'][number] | null>(null)
  useEffect(() => {
    if (d) document.title = `${d.name} · Voyen`
  }, [d?.name])
  if (q.error) return <NoPage />
  if (!d) return null
  const by = new Map(d.works.map(w => [w.n, w])),
    of = (l: number[]) => l.flatMap(n => by.get(n) ?? []),
    src = (w: W) => (w.cover ? `/api/public/u/${d.handle}/covers/${w.n}` : null),
    favorites = of(d.favorites),
    best = of(d.ratings)
      .filter(w => w.rating! >= 4)
      .slice(0, 12),
    follow = `/gente?seguir=${encodeURIComponent(`${location.origin}/u/${d.handle}`)}`,
    days = byDay(d.history).slice(0, 8)
  const tile = (w: W, extra?: string) => (
    <li key={w.n} className="tile">
      <Cover src={src(w)} kind={w.kind} />
      <div>
        <b>{w.title}</b>
        <span className="muted small num">{extra || [kindName(w.kind), w.year].filter(Boolean).join(', ')}</span>
        <Rating value={w.rating} />
      </div>
    </li>
  )
  return (
    <div className="shared person">
      <header className="row between">
        <a href={front}>
          <Brand />
        </a>
        <div className="row">
          <a
            className="btn quiet icon"
            href={`/api/public/u/${d.handle}/feed.xml`}
            aria-label={t('Canal RSS', 'RSS feed')}
          >
            <Rss size={20} />
          </a>
          {hosted && !signedIn && (
            <a className="btn" href="/entrar">
              {t('Entrar', 'Sign in')}
            </a>
          )}
        </div>
      </header>
      <main>
        <div className={`cover-story ${favorites.length ? '' : 'plain'}`}>
          <div className="stack">
            <Avatar name={d.name} color={d.color} big />
            <h1>{d.name}</h1>
            {d.bio && <p className="lede pre">{d.bio}</p>}
            <a
              className="btn main-action big"
              href={follow}
              onClick={e => !signedIn && (e.preventDefault(), setAsk(true))}
            >
              {t('Seguir en mi Voyen', 'Follow in my Voyen')}
            </a>
            {!!d.links.length && (
              <ul className="links" aria-label={t('Enlaces', 'Links')}>
                {d.links.map(l => (
                  <li key={l.url + l.label}>
                    <a className="btn big" href={l.url} target="_blank" rel="noreferrer nofollow">
                      <span className="clip">{l.label}</span>
                      <ArrowUpRight size={18} aria-hidden />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {!!favorites.length && (
            <section aria-label={t('Favoritas', 'Favorites')}>
              <ul className={`faves n${Math.min(favorites.length, 5)}`}>
                {favorites.slice(0, 5).map(w => (
                  <li key={w.n}>
                    <Cover src={src(w)} kind={w.kind} />
                    <span className={w.cover ? 'sr' : 'small'}>{w.title}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        {!!d.now.length && (
          <Shelf title={t('En curso', 'In progress')}>
            {d.now.map(x => {
              const w = by.get(x.n)!
              return tile(w, posLabel(w.kind, x) || kindName(w.kind))
            })}
          </Shelf>
        )}
        {!!d.reviews.length && (
          <section className="section">
            <h2>{t('Reseñas', 'Reviews')}</h2>
            <ul className="reviews">
              {d.reviews.map(r => {
                const w = by.get(r.n)!
                return (
                  <li key={r.n}>
                    <Cover src={src(w)} kind={w.kind} />
                    <article>
                      <h3>{w.title}</h3>
                      <p className="muted small row wrap num">
                        <Rating value={w.rating} />
                        {[w.year, r.day && dateOf(r.day)].filter(Boolean).join(', ')}
                      </p>
                      <Review {...r} title={w.title} />
                    </article>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
        {favorites.length > 5 && (
          <Shelf title={t('Más favoritas', 'More favorites')}>{favorites.slice(5).map(w => tile(w))}</Shelf>
        )}
        {!!best.length && (
          <section className="section">
            <h2>{t('Lo mejor calificado', 'Highest rated')}</h2>
            <ul className="grid">
              {of(d.ratings)
                .slice(0, 12)
                .map(w => tile(w))}
            </ul>
          </section>
        )}
        {!!days.length && (
          <section className="section">
            <h2>{t('Últimos días', 'Recent days')}</h2>
            <ol className="days">
              {days.map(([day, l]) => (
                <li key={day}>
                  <h3 className="num">{dateOf(day, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
                  <p className="soft">
                    {l
                      .map(h => {
                        const w = by.get(h.n)!
                        return [w.title, posLabel(w.kind, { ...h, numberFrom: h.from })].filter(Boolean).join(' ')
                      })
                      .join(', ')}
                  </p>
                </li>
              ))}
            </ol>
          </section>
        )}
        {d.lists.some(l => l.items.length) && (
          <section className="section">
            <h2>{t('Listas', 'Lists')}</h2>
            <ul className="lists">
              {d.lists
                .filter(l => l.items.length)
                .map((l, i) => (
                  <li key={i}>
                    <button className="list-card" onClick={() => setList(l)}>
                      <span className="fan">
                        {of(l.items.slice(0, 4)).map(w => (
                          <Cover key={w.n} src={src(w)} kind={w.kind} />
                        ))}
                      </span>
                      <b>{l.name}</b>
                      <span className="muted small num">{countOf(l.items.length)}</span>
                    </button>
                  </li>
                ))}
            </ul>
          </section>
        )}
        {!!d.planned.length && (
          <Shelf title={t('Quiere ver', 'Wants to watch')}>
            {of(d.planned)
              .slice(0, 12)
              .map(w => tile(w))}
          </Shelf>
        )}
        {d.numbers && d.numbers.minutes > 0 && (
          <section className="section">
            <h2>{t(`Su ${d.numbers.year}`, `Their ${d.numbers.year}`)}</h2>
            <YearFigures y={d.numbers} />
            <Heatmap s={{ year: d.numbers.year, days: d.numbers.days }} />
            <BarList
              lead
              rows={d.numbers.kinds.map(k => ({
                key: k.kind,
                name: kindPlural(k.kind),
                value: k.minutes,
                text: hours(k.minutes),
              }))}
            />
          </section>
        )}
        {!d.works.length && !d.links.length && (
          <p className="soft">{t('Todavía no ha puesto nada aquí.', 'Nothing here yet.')}</p>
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
      {ask && <MyVoyen go={follow} close={() => setAsk(false)} />}
      {list && (
        <Modal title={list.name} close={() => setList(null)}>
          {list.description && <p className="soft pre">{list.description}</p>}
          <ol className="grid" style={{ ['--tile' as string]: '104px' }}>
            {of(list.items).map(w => tile(w))}
          </ol>
        </Modal>
      )}
    </div>
  )
}
