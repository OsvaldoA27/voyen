import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'wouter'
import { ArrowLeft, Waveform } from '@phosphor-icons/react'
import type { music, recent } from '../../server/music.ts'
import { BarList } from '../components/BarList.tsx'
import { Heatmap } from '../components/Heatmap.tsx'
import { More } from '../components/More.tsx'
import { DiscTile, ListenRow, type Heard, artistUrl } from '../components/MusicList.tsx'
import { Select } from '../components/Select.tsx'
import { Shelf } from '../components/Shelf.tsx'
import { Failed, Loading } from '../components/states.tsx'
import { api } from '../lib/api.ts'
import { dateOf, dayName, hours, nf } from '../lib/format.ts'
import { t } from '../lib/i18n.ts'

type M = ReturnType<typeof music>
const times = (n: number) => t(n === 1 ? '1 vez' : `${nf(n)} veces`, n === 1 ? '1 play' : `${nf(n)} plays`)

/** La frase con la que abre: lo que más sonó, dicho como se lo contarías a alguien. */
function headline(m: M) {
  const top = m.topArtists[0]?.name
  if (m.period === '7') return t(`Tu semana sonó a ${top}`, `Your week sounded like ${top}`)
  if (m.period === '30') return t(`Tu mes sonó a ${top}`, `Your month sounded like ${top}`)
  if (m.period === '365') return t(`Tu último año sonó a ${top}`, `Your last year sounded like ${top}`)
  if (m.period) return t(`Tu ${m.period} sonó a ${top}`, `Your ${m.period} sounded like ${top}`)
  return t(`Nadie te suena tanto como ${top}`, `Nobody plays more for you than ${top}`)
}
function trend(m: M) {
  if (!m.before || m.before < 60) return ' '
  const p = Math.round((m.minutes / m.before - 1) * 100)
  if (Math.abs(p) < 5) return t('igual que antes', 'same as before')
  return p > 0
    ? t(`${nf(p)}% más que antes`, `${nf(p)}% more than before`)
    : t(`${nf(-p)}% menos que antes`, `${nf(-p)}% less than before`)
}

export default function Music() {
  const [sp, setSp] = useSearchParams(),
    artist = sp.get('artista') ?? '',
    period = artist ? '' : (sp.get('periodo') ?? '30').replace('todo', '')
  const q = useQuery<M>({
      queryKey: ['music', period, artist],
      queryFn: () => api(`/music?${new URLSearchParams({ period, ...(artist && { artist }) })}`),
      placeholderData: p => p,
      // Mientras llegan portadas o suena algo, la página se mantiene al día.
      refetchInterval: x =>
        x.state.data?.topAlbums.some(a => a.looking) ? 5000 : x.state.data?.playing ? 30_000 : false,
    }),
    m = q.data
  const list = useInfiniteQuery<ReturnType<typeof recent>>({
    queryKey: ['listens', artist],
    initialPageParam: '',
    queryFn: ({ pageParam }) =>
      api(`/music/listens?${new URLSearchParams({ before: pageParam as string, ...(artist && { artist }) })}`),
    getNextPageParam: l => l.next,
    placeholderData: p => p,
  })
  if (q.error) return <Failed error={q.error} retry={() => q.refetch()} />
  if (!m) return <Loading />
  const days = new Map<string, Heard[]>()
  for (const l of list.data?.pages.flatMap(p => p.items) ?? []) days.set(l.day, [...(days.get(l.day) ?? []), l])
  if (!m.years.length)
    return (
      <div className="page">
        <h1>{t('Música', 'Music')}</h1>
        <div className="empty">
          <h2>{t('Aquí va lo que escuchas', 'What you listen to goes here')}</h2>
          <p className="soft">
            {t(
              'Conecta tu reproductor para que se anote solo, o trae tu historial de Spotify, YouTube Music, ListenBrainz o Last.fm.',
              'Connect your player so it logs on its own, or bring your history from Spotify, YouTube Music, ListenBrainz or Last.fm.',
            )}
          </p>
          <div className="row wrap">
            <Link className="btn main-action" href="/ajustes?ver=conexiones#musica">
              {t('Conectar', 'Connect')}
            </Link>
            <Link className="btn" href="/ajustes?ver=datos">
              {t('Importar historial', 'Import history')}
            </Link>
          </div>
        </div>
      </div>
    )
  const songs = m.topSongs.map(s => ({
    key: String(s.id),
    name: s.title,
    sub: artist ? undefined : s.artist,
    value: s.plays,
    text: times(s.plays),
  }))
  return (
    <div className="page">
      <header>
        <div>
          {artist ? (
            <Link className="link small row" href="/musica" style={{ gap: 4 }}>
              <ArrowLeft size={16} aria-hidden />
              {t('Música', 'Music')}
            </Link>
          ) : (
            <p className="soft">{t('Música', 'Music')}</p>
          )}
          <h1 className="sound">{artist ? m.artist : m.plays ? headline(m) : t('Silencio', 'Silence')}</h1>
          {m.playing && !artist && (
            <p className="soft row" role="status" style={{ marginTop: 12 }}>
              <Waveform size={20} aria-hidden className="accent" />
              {t('Suena ahora: ', 'Playing now: ')}
              {m.playing.title}, {m.playing.artist}
            </p>
          )}
          {artist && m.first && (
            <p className="soft" style={{ marginTop: 8 }}>
              {t(`Desde el ${dateOf(m.first)}`, `Since ${dateOf(m.first)}`)}
            </p>
          )}
        </div>
        {!artist && (
          <Select
            bare
            label={t('Periodo', 'Period')}
            value={period}
            onPick={v => setSp({ periodo: v || 'todo' }, { replace: true })}
            options={[
              ['7', t('Últimos 7 días', 'Last 7 days')],
              ['30', t('Últimos 30 días', 'Last 30 days')],
              ['365', t('Último año', 'Last year')],
              ...m.years.map(y => [y, y] as const),
              ['', t('Todo el tiempo', 'All time')],
            ]}
          />
        )}
      </header>
      {!m.plays ? (
        <p className="soft">{t('No hay nada anotado en este periodo.', 'Nothing was logged in this period.')}</p>
      ) : (
        <>
          {m.topAlbums.length > 0 && (
            <Shelf title={artist ? t('Discos', 'Albums') : t('Los discos que más sonaron', 'Most played albums')}>
              {m.topAlbums.map(a => (
                <li key={a.id}>
                  <DiscTile a={a} />
                </li>
              ))}
            </Shelf>
          )}
          <dl className="figures">
            <div>
              <dt>{t('Tiempo', 'Time')}</dt>
              <dd>
                {hours(m.minutes)}
                <small>{trend(m)}</small>
              </dd>
            </div>
            <div>
              <dt>{t('Reproducciones', 'Plays')}</dt>
              <dd>
                {nf(m.plays)}
                <small>
                  {m.days.length > 0 &&
                    t(`${nf(m.plays / m.days.length)} por día`, `${nf(m.plays / m.days.length)} per day`)}
                </small>
              </dd>
            </div>
            <div>
              <dt>{t('Canciones', 'Songs')}</dt>
              <dd>
                {nf(m.songs)}
                <small> </small>
              </dd>
            </div>
            {!artist && (
              <div>
                <dt>{t('Artistas', 'Artists')}</dt>
                <dd>
                  {nf(m.artists)}
                  <small>
                    {!m.fresh ? ' ' : t(`${nf(m.fresh)} por primera vez`, `${nf(m.fresh)} for the first time`)}
                  </small>
                </dd>
              </div>
            )}
          </dl>
          {(!period || +period >= 365) && (
            <section className="section">
              <h2>
                {period.length === 4
                  ? t(`Cada día de ${period}`, `Every day of ${period}`)
                  : t('Los últimos 12 meses', 'The last 12 months')}
              </h2>
              <Heatmap s={{ year: period.length === 4 ? +period : null, days: m.days }} />
            </section>
          )}
          <div className="two">
            {!artist && (
              <section className="section">
                <h2>{t('Artistas', 'Artists')}</h2>
                <BarList
                  lead
                  rows={m.topArtists.map(a => ({
                    key: a.name,
                    name: a.name,
                    href: artistUrl(a.name),
                    value: a.plays,
                    text: times(a.plays),
                  }))}
                />
              </section>
            )}
            <section className="section">
              <h2>{t('Canciones', 'Songs')}</h2>
              <BarList lead={!!artist} rows={songs} />
            </section>
          </div>
        </>
      )}
      <section className="section">
        <h2>{t('Lo último que sonó', 'Recently played')}</h2>
        <div>
          {[...days].map(([day, l]) => (
            <section className="day" key={day}>
              <h2>{dayName(day)}</h2>
              <ul>
                {l.map(x => (
                  <ListenRow key={x.id} l={x} />
                ))}
              </ul>
            </section>
          ))}
          <More q={list} label={t('Ver anteriores', 'Show earlier')} />
        </div>
      </section>
    </div>
  )
}
