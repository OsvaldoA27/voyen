import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation } from 'wouter'
import { ArrowDown, ArrowUp, X } from '@phosphor-icons/react'
import type { ListDetail } from '../../server/library/lists.ts'
import { Cover } from '../components/work/Cover.tsx'
import { ListDialog } from '../components/library/ListDialog.tsx'
import { Confirm } from '../components/ui/Modal.tsx'
import { ShareDialog } from '../components/social/ShareDialog.tsx'
import { Failed, Loading } from '../components/ui/states.tsx'
import { countOf } from '../components/library/ListsView.tsx'
import { api, qc, refresh } from '../lib/api.ts'
import { t } from '../lib/i18n.ts'
import { kindName } from '../lib/kinds.ts'
import { whereAmI } from '../lib/progress.ts'
import { toast } from '../lib/toast.ts'
import type { Me } from '../lib/types.ts'

export default function ListPage({ id, me }: { id: number; me: Me }) {
  const key = ['list', id],
    q = useQuery<ListDetail>({ queryKey: key, queryFn: () => api(`/lists/${id}`) }),
    [dlg, setDlg] = useState<'' | 'edit' | 'delete' | 'share'>(''),
    [, go] = useLocation(),
    l = q.data
  if (q.error) return <Failed error={q.error} retry={() => q.refetch()} />
  if (!l) return <Loading />
  // Se ve al instante; si el servidor lo rechaza, vuelve a como estaba.
  const change = (items: ListDetail['items'], send: () => Promise<unknown>) => {
    qc.setQueryData(key, { ...l, items })
    send().catch(e => {
      toast(e.message, undefined, true)
      q.refetch()
    })
  }
  const move = (i: number, by: number) => {
    const items = [...l.items]
    items.splice(i + by, 0, ...items.splice(i, 1))
    change(items, () =>
      api(
        `/lists/${id}/order`,
        'PUT',
        items.map(x => x.id),
      ),
    )
  }
  return (
    <div className="page">
      <header>
        <div>
          <Link className="link small" href="/biblioteca?ver=listas">
            {t('Listas', 'Lists')}
          </Link>
          <h1 style={{ marginTop: 4 }}>{l.name}</h1>
          {l.description && (
            <p className="soft pre" style={{ marginTop: 8, maxWidth: '64ch' }}>
              {l.description}
            </p>
          )}
          <p className="muted small num" style={{ marginTop: 4 }}>
            {countOf(l.items.length)}
          </p>
        </div>
        <div className="row wrap">
          {me.role !== 'child' && !!l.items.length && (
            <button className="btn main-action" onClick={() => setDlg('share')}>
              {t('Compartir', 'Share')}
            </button>
          )}
          <button className="btn" onClick={() => setDlg('edit')}>
            {t('Editar', 'Edit')}
          </button>
          <button className="btn quiet" onClick={() => setDlg('delete')}>
            {t('Borrar', 'Delete')}
          </button>
        </div>
      </header>
      {l.items.length ? (
        <ol className="ranked">
          {l.items.map((w, i) => (
            <li key={w.id}>
              <span className="n num">{i + 1}</span>
              <Link href={`/obra/${w.id}`} tabIndex={-1} aria-hidden>
                <Cover src={w.cover} kind={w.kind} size="sm" />
              </Link>
              <div className="grow">
                <Link href={`/obra/${w.id}`} className="clip" style={{ display: 'block', fontWeight: 500 }}>
                  {w.title}
                </Link>
                <p className="soft small num clip">
                  {[kindName(w.kind), w.year, whereAmI(w)].filter(Boolean).join(', ')}
                </p>
                <input
                  className="input bare-note"
                  aria-label={t(`Nota de ${w.title}`, `Note for ${w.title}`)}
                  placeholder={t('Por qué está aquí', 'Why it is here')}
                  defaultValue={w.note}
                  maxLength={1000}
                  onBlur={e => {
                    const note = e.target.value.trim()
                    if (note !== w.note)
                      change(
                        l.items.map(x => (x.id === w.id ? { ...x, note } : x)),
                        () => api(`/lists/${id}/items/${w.id}`, 'PATCH', { note }),
                      )
                  }}
                />
              </div>
              <div className="row tools">
                <button
                  className="btn quiet icon"
                  disabled={!i}
                  aria-label={t(`Subir ${w.title}`, `Move ${w.title} up`)}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUp size={18} />
                </button>
                <button
                  className="btn quiet icon"
                  disabled={i === l.items.length - 1}
                  aria-label={t(`Bajar ${w.title}`, `Move ${w.title} down`)}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown size={18} />
                </button>
                <button
                  className="btn quiet icon"
                  aria-label={t(`Quitar ${w.title}`, `Remove ${w.title}`)}
                  onClick={() =>
                    change(
                      l.items.filter(x => x.id !== w.id),
                      () => api(`/lists/${id}/items/${w.id}`, 'DELETE'),
                    )
                  }
                >
                  <X size={18} />
                </button>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <div className="empty">
          <h2>{t('La lista está vacía', 'The list is empty')}</h2>
          <p className="soft">
            {t(
              'Abre una obra y elige "Agregar a una lista" en sus opciones.',
              'Open a title and choose "Add to a list" in its options.',
            )}
          </p>
          <Link className="btn" href="/biblioteca">
            {t('Ir a la biblioteca', 'Go to the library')}
          </Link>
        </div>
      )}
      {dlg === 'edit' && <ListDialog list={l} close={() => setDlg('')} />}
      {dlg === 'share' && <ShareDialog kind="list" id={id} title={l.name} close={() => setDlg('')} />}
      {dlg === 'delete' && (
        <Confirm
          title={t(`¿Borrar ${l.name}?`, `Delete ${l.name}?`)}
          text={t(
            'Se borran la lista y sus enlaces. Las obras siguen en tu biblioteca.',
            'The list and its links are deleted. The titles stay in your library.',
          )}
          action={t('Borrar lista', 'Delete list')}
          close={() => setDlg('')}
          run={async () => {
            await api(`/lists/${id}`, 'DELETE')
            go('/biblioteca?ver=listas')
            refresh()
          }}
        />
      )}
    </div>
  )
}
