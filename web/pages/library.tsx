import { useEffect, useState } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'wouter'
import type { Card } from '../../server/library/card.ts'
import { BulkBar } from '../components/library/BulkBar.tsx'
import { SavedViews } from '../components/library/SavedViews.tsx'
import { Chips } from '../components/ui/Chips.tsx'
import { Tile } from '../components/work/cards.tsx'
import { LibraryGroups } from '../components/library/LibraryGroups.tsx'
import { ListsView } from '../components/library/ListsView.tsx'
import { More } from '../components/ui/More.tsx'
import { Select } from '../components/ui/Select.tsx'
import { KindChips, SearchBox } from '../components/ui/fields.tsx'
import { Tour } from '../components/ui/Tour.tsx'
import { Failed, Loading } from '../components/ui/states.tsx'
import { api } from '../lib/api.ts'
import { nf } from '../lib/format.ts'
import { useFacets } from '../lib/hooks.ts'
import { t } from '../lib/i18n.ts'
import { STATUS, statusName } from '../lib/progress.ts'

export function Library() {
  const [sp, setSp] = useSearchParams(),
    g = (k: string) => sp.get(k) ?? '',
    f = useFacets().data,
    view = (['platform', 'saga', 'listas'] as const).find(v => v === g('ver')) ?? ''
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
    enabled: !view,
    getNextPageParam: (l, all) => {
      const n = all.reduce((s, x) => s + x.items.length, 0)
      return n < l.total ? n : undefined
    },
    placeholderData: p => p,
  })
  const items = q.data?.pages.flatMap(p => p.items) ?? [],
    total = q.data?.pages[0].total ?? 0
  const [picked, setPicked] = useState<Set<number> | null>(null)
  // Al cambiar el filtro se empieza de nuevo: no se debe tocar algo que ya no está a la vista.
  useEffect(() => setPicked(null), [sp.toString()])
  const toggle = (id: number) =>
    setPicked(p => {
      const n = new Set(p)
      if (!n.delete(id)) n.add(id)
      return n
    })
  return (
    <div className="page">
      <header>
        <h1>{t('Biblioteca', 'Library')}</h1>
        <div className="row">
          <span className="muted num" role="status">
            {!view &&
              q.data &&
              t(total === 1 ? '1 obra' : `${nf(total)} obras`, total === 1 ? '1 title' : `${nf(total)} titles`)}
          </span>
          {!view && total > 0 && !picked && (
            <button className="btn quiet small" onClick={() => setPicked(new Set())}>
              {t('Seleccionar', 'Select')}
            </button>
          )}
        </div>
      </header>
      <Tour id="biblioteca" />
      <Chips
        guide="vistas"
        label={t('Ver por', 'View by')}
        value={view}
        options={[
          ['', t('Obras', 'Titles')],
          ['listas', t('Listas', 'Lists')],
          ['platform', t('Por plataforma', 'By platform')],
          ['saga', t('Por saga', 'By saga')],
        ]}
        onPick={k => setSp(k ? { ver: k } : {}, { replace: true })}
      />
      {view === 'listas' ? <ListsView /> : view && <LibraryGroups by={view} />}
      {!view && (
        <>
          <div className="filters" data-guide="filtros">
            <SearchBox
              label={t('Buscar en tu biblioteca', 'Search your library')}
              value={text}
              onChange={e => setText(e.target.value)}
              placeholder={t('Título, autor o nombre alterno', 'Title, author or alternate name')}
            />
            <SavedViews
              query={sp.toString()}
              pick={v => {
                const n = new URLSearchParams(v)
                setText(n.get('q') ?? '')
                setSp(n, { replace: true })
              }}
            />
            <KindChips kinds={f?.kinds.map(k => k.k)} value={g('kind')} onChange={k => set('kind', k)} />
            <div className="fields">
              <Select
                label={t('Estado', 'Status')}
                value={g('favorite') ? 'favorite' : g('unrated') ? 'unrated' : g('status')}
                onPick={v =>
                  setSp(
                    p => {
                      const n = new URLSearchParams(p)
                      n.delete('status')
                      n.delete('favorite')
                      n.delete('unrated')
                      if (v) v === 'favorite' || v === 'unrated' ? n.set(v, '1') : n.set('status', v)
                      return n
                    },
                    { replace: true },
                  )
                }
                options={[
                  ['', t('Cualquiera', 'Any')],
                  ...STATUS.map(s => [s, `${statusName(s)} (${f?.statuses.find(x => x.s === s)?.n ?? 0})`] as const),
                  ['favorite', t('Favoritas', 'Favorites')],
                  ['unrated', t('Terminadas sin calificar', 'Finished, not rated')],
                ]}
              />
              <Select
                label={t('Orden', 'Sort')}
                value={g('sort')}
                onPick={v => set('sort', v)}
                options={[
                  ['', t('Actividad reciente', 'Recent activity')],
                  ['title', t('Título', 'Title')],
                  ['rating', t('Mejor calificados', 'Highest rated')],
                  ['year', t('Año', 'Year')],
                  ['added', t('Agregados al final', 'Newest added')],
                  ['release', t('Próximo estreno', 'Next release')],
                  ['oldest', t('Más tiempo esperando', 'Waiting longest')],
                ]}
              />
              {!!f?.platforms.length && (
                <Select
                  label={t('Dónde', 'Where')}
                  value={g('platform')}
                  onPick={v => set('platform', v)}
                  options={[['', t('Cualquier lugar', 'Anywhere')], ...f.platforms]}
                />
              )}
              {!!f?.tags.length && (
                <Select
                  label={t('Etiqueta', 'Tag')}
                  value={g('tag')}
                  onPick={v => set('tag', v)}
                  options={[['', t('Cualquiera', 'Any')], ...f.tags]}
                />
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
                  <Tile
                    key={c.id}
                    c={c}
                    pick={picked ? { on: picked.has(c.id), toggle: () => toggle(c.id) } : undefined}
                  />
                ))}
              </div>
              <More q={q} label={t('Ver más', 'Show more')} />
              {picked && (
                <BulkBar
                  ids={[...picked]}
                  total={total}
                  all={async () => setPicked(new Set(await api<number[]>(`/library/ids?${sp}`)))}
                  close={() => setPicked(null)}
                />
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
        </>
      )}
    </div>
  )
}
