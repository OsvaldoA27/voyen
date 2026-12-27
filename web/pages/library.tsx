import { useEffect, useState } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'wouter'
import type { Card } from '../../server/library.ts'
import { Tile } from '../components/cards.tsx'
import { Field, KindChips, SearchBox } from '../components/fields.tsx'
import { Failed, Loading } from '../components/states.tsx'
import { api } from '../lib/api.ts'
import { nf } from '../lib/format.ts'
import { useFacets } from '../lib/hooks.ts'
import { t } from '../lib/i18n.ts'
import { statusName } from '../lib/progress.ts'

export function Library() {
  const [sp, setSp] = useSearchParams(),
    g = (k: string) => sp.get(k) ?? '',
    f = useFacets().data
  const set = (k: string, v: string) =>
    setSp(
      p => {
        const n = new URLSearchParams(p)
        v ? n.set(k, v) : n.delete(k)
        return n
      },
      { replace: true },
    )
  const [text, setText] = useState(g('q'))
  useEffect(() => {
    const i = setTimeout(() => {
      if (text !== g('q')) set('q', text)
    }, 250)
    return () => clearTimeout(i)
  }, [text])
  const q = useInfiniteQuery<{ total: number; items: Card[] }>({
    queryKey: ['library', sp.toString()],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => {
      const n = new URLSearchParams(sp)
      n.set('offset', String(pageParam))
      return api(`/library?${n}`)
    },
    getNextPageParam: (l, all) => {
      const n = all.reduce((s, x) => s + x.items.length, 0)
      return n < l.total ? n : undefined
    },
    placeholderData: p => p,
  })
  const items = q.data?.pages.flatMap(p => p.items) ?? [],
    total = q.data?.pages[0].total ?? 0
  return (
    <div className="page">
      <header>
        <h1>{t('Biblioteca', 'Library')}</h1>
        <span className="muted num" role="status">
          {q.data && t(total === 1 ? '1 obra' : `${nf(total)} obras`, total === 1 ? '1 title' : `${nf(total)} titles`)}
        </span>
      </header>
      <div className="filters">
        <SearchBox
          label={t('Buscar en tu biblioteca', 'Search your library')}
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder={t('Título, autor o nombre alterno', 'Title, author or alternate name')}
        />
        <KindChips kinds={f?.kinds.map(k => k.k)} value={g('kind')} onChange={k => set('kind', k)} />
        <div className="fields">
          <Field label={t('Estado', 'Status')}>
            <select className="input" value={g('status')} onChange={e => set('status', e.target.value)}>
              <option value="">{t('Cualquiera', 'Any')}</option>
              {['active', 'planned', 'done', 'paused', 'dropped'].map(s => (
                <option key={s} value={s}>
                  {statusName(s)} ({f?.statuses.find(x => x.s === s)?.n ?? 0})
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('Orden', 'Sort')}>
            <select className="input" value={g('sort')} onChange={e => set('sort', e.target.value)}>
              <option value="">{t('Actividad reciente', 'Recent activity')}</option>
              <option value="title">{t('Título', 'Title')}</option>
              <option value="rating">{t('Mejor calificados', 'Highest rated')}</option>
              <option value="year">{t('Año', 'Year')}</option>
              <option value="added">{t('Agregados al final', 'Newest added')}</option>
              <option value="oldest">{t('Más tiempo esperando', 'Waiting longest')}</option>
            </select>
          </Field>
          {!!f?.platforms.length && (
            <Field label={t('Dónde', 'Where')}>
              <select className="input" value={g('platform')} onChange={e => set('platform', e.target.value)}>
                <option value="">{t('Cualquier lugar', 'Anywhere')}</option>
                {f.platforms.map(p => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </Field>
          )}
          {!!f?.tags.length && (
            <Field label={t('Etiqueta', 'Tag')}>
              <select className="input" value={g('tag')} onChange={e => set('tag', e.target.value)}>
                <option value="">{t('Cualquiera', 'Any')}</option>
                {f.tags.map(p => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </Field>
          )}
        </div>
      </div>
      {q.error ? (
        <Failed error={q.error} retry={() => q.refetch()} />
      ) : !q.data ? (
        <Loading />
      ) : items.length ? (
        <>
          <div className="grid">
            {items.map(c => (
              <Tile key={c.id} c={c} />
            ))}
          </div>
          {q.hasNextPage && (
            <button
              className="btn"
              style={{ justifySelf: 'center' }}
              disabled={q.isFetchingNextPage}
              onClick={() => q.fetchNextPage()}
            >
              {t('Ver más', 'Show more')}
            </button>
          )}
        </>
      ) : (
        <div className="empty">
          <h2>
            {sp.size
              ? t('Nada con esos filtros', 'Nothing matches those filters')
              : t('Tu biblioteca está vacía', 'Your library is empty')}
          </h2>
          {sp.size ? (
            <button
              className="btn"
              onClick={() => {
                setText('')
                setSp({})
              }}
            >
              {t('Quitar filtros', 'Clear filters')}
            </button>
          ) : (
            <Link className="btn main-action" href="/buscar">
              {t('Buscar algo', 'Find something')}
            </Link>
          )}
        </div>
      )}
    </div>
  )
}
