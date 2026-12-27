import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useLocation } from 'wouter'
import { DotsThree, Heart } from '@phosphor-icons/react'
import type { WorkDetail } from '../../server/library.ts'
import { Advance, Resume } from '../components/Advance.tsx'
import { Backdrop } from '../components/Backdrop.tsx'
import { Cover } from '../components/Cover.tsx'
import { EditWorkDialog } from '../components/EditWorkDialog.tsx'
import { LinkSourceDialog } from '../components/LinkSourceDialog.tsx'
import { LogDialog } from '../components/LogDialog.tsx'
import { LogRow } from '../components/LogRow.tsx'
import { Confirm, Modal } from '../components/Modal.tsx'
import { Ribbon } from '../components/Ribbon.tsx'
import { SeasonList } from '../components/SeasonList.tsx'
import { Stars } from '../components/Stars.tsx'
import { WorkNotes } from '../components/WorkNotes.tsx'
import { Field, FormActions } from '../components/fields.tsx'
import { Failed, Loading } from '../components/states.tsx'
import { api, refresh } from '../lib/api.ts'
import { dayName, hours, nf } from '../lib/format.ts'
import { useAct } from '../lib/hooks.ts'
import { t } from '../lib/i18n.ts'
import { kindName } from '../lib/kinds.ts'
import { posLabel, statusName, whereAmI } from '../lib/progress.ts'
import { toast } from '../lib/toast.ts'

export function Work({ id }: { id: number }) {
  const q = useQuery<WorkDetail>({ queryKey: ['work', id], queryFn: () => api(`/works/${id}`) }),
    w = q.data,
    [busy, act] = useAct(),
    [, go] = useLocation()
  const [dlg, setDlg] = useState<'' | 'log' | 'edit' | 'link' | 'delete' | 'restart' | 'drop'>(''),
    [more, setMore] = useState(false),
    menu = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!more) return
    const off = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !menu.current?.contains(e.target as Node)) setMore(false)
    }
    addEventListener('pointerdown', off)
    addEventListener('keydown', off)
    return () => {
      removeEventListener('pointerdown', off)
      removeEventListener('keydown', off)
    }
  }, [more])
  useEffect(() => {
    if (w) document.title = `${w.title} · Voyen`
    return () => {
      document.title = 'Voyen'
    }
  }, [w?.title])
  if (q.error) return <Failed error={q.error} retry={() => q.refetch()} />
  if (!w) return <Loading />
  // Sin el candado de `act`: dos cambios seguidos (notas y calificación) se guardan los dos.
  const patch = async (b: object) => {
      try {
        await api(`/works/${id}`, 'PATCH', b)
        refresh()
        return true
      } catch (e) {
        toast((e as Error).message, undefined, true)
        return false
      }
    },
    p = w.progress
  const pick = (d: typeof dlg) => {
    setMore(false)
    setDlg(d)
  }
  const seasons = [...new Set(w.units.map(u => u.season))].sort((a, b) => (a || 99) - (b || 99))
  return (
    <div className="page">
      <div className="work">
        <Backdrop c={w} />
        <Cover src={w.cover} kind={w.kind} />
        <div className="stack" style={{ gap: 32 }}>
          <div className="row between" style={{ alignItems: 'start' }}>
            <div>
              <h1>{w.title}</h1>
              <p className="soft" style={{ marginTop: 4 }}>
                {[kindName(w.kind), w.year, w.creator].filter(Boolean).join(', ')}
              </p>
              {w.originalTitle && w.originalTitle !== w.title && <p className="muted small">{w.originalTitle}</p>}
            </div>
            <div className="row" style={{ gap: 0 }}>
              <button
                className="btn quiet icon"
                aria-pressed={w.favorite}
                aria-label={t('Favorito', 'Favorite')}
                onClick={() => patch({ favorite: !w.favorite })}
                style={w.favorite ? { color: 'var(--accent-ink)' } : {}}
              >
                <Heart size={22} weight={w.favorite ? 'fill' : 'regular'} />
              </button>
              <div className="menu" ref={menu}>
                <button
                  className="btn quiet icon"
                  aria-label={t('Más opciones', 'More options')}
                  aria-expanded={more}
                  onClick={() => setMore(!more)}
                >
                  <DotsThree size={24} weight="bold" />
                </button>
                {more && (
                  <div>
                    <button className="btn quiet" onClick={() => pick('edit')}>
                      {t('Editar ficha', 'Edit details')}
                    </button>
                    <button className="btn quiet" onClick={() => pick('link')}>
                      {w.sources.length
                        ? t('Cambiar fuente', 'Change source')
                        : t('Enlazar con una fuente', 'Link to a source')}
                    </button>
                    {w.refreshedAt && (
                      <button
                        className="btn quiet"
                        onClick={() => {
                          setMore(false)
                          act(async () => {
                            await api(`/works/${id}/refresh`, 'POST', {})
                            refresh()
                            toast(t('Ficha actualizada', 'Details updated'))
                          })
                        }}
                      >
                        {t('Actualizar datos', 'Refresh data')}
                      </button>
                    )}
                    {p.seen > 0 && (
                      <button className="btn quiet" onClick={() => pick('restart')}>
                        {t('Volver a empezar', 'Start over')}
                      </button>
                    )}
                    <button className="btn quiet danger" onClick={() => pick('delete')}>
                      {t('Quitar de la biblioteca', 'Remove from library')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
          <section className="panel" aria-label={t('Avance', 'Progress')}>
            <div className="row between wrap">
              <div>
                <p className="where num">{whereAmI(w, true)}</p>
                <p className="soft small num">
                  {[
                    p.mode !== 'once' && p.mode !== 'time' && p.total
                      ? t(`${nf(p.seen)} de ${nf(p.total)}`, `${nf(p.seen)} of ${nf(p.total)}`)
                      : '',
                    p.minutes && p.mode !== 'time'
                      ? t(`${hours(p.minutes)} en total`, `${hours(p.minutes)} total`)
                      : '',
                    w.run > 1 ? t(`vuelta ${w.run}`, `run ${w.run}`) : '',
                    p.upToDate && p.mode !== 'once' && w.status !== 'done' ? t('al día', 'caught up') : '',
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </p>
              </div>
              <div className="row wrap">
                <Resume c={w} />
                {!(p.mode === 'once' && p.seen > 0) && !(p.upToDate && p.mode !== 'once') && <Advance c={w} />}
              </div>
            </div>
            <Ribbon c={w} />
            {p.nextAir && (
              <p className="soft small">
                {t(
                  `${posLabel(w.kind, p.nextAir)} sale: ${dayName(p.nextAir.date)}`,
                  `${posLabel(w.kind, p.nextAir)} airs: ${dayName(p.nextAir.date)}`,
                )}
              </p>
            )}
            <div className="row between wrap">
              <Stars value={w.rating} onChange={r => patch({ rating: r })} />
              <div className="row">
                <label className="row">
                  <span className="sr">{t('Estado', 'Status')}</span>
                  <select
                    className="input"
                    value={w.status}
                    disabled={busy}
                    onChange={e => (e.target.value === 'dropped' ? setDlg('drop') : patch({ status: e.target.value }))}
                  >
                    {['planned', 'active', 'paused', 'done', 'dropped'].map(s => (
                      <option key={s} value={s}>
                        {statusName(s)}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="btn" onClick={() => setDlg('log')}>
                  {t('Con detalles', 'With details')}
                </button>
              </div>
            </div>
            {w.status === 'dropped' && w.dropReason && (
              <p className="soft small">
                {t('Lo dejaste porque', 'You dropped it because')}: {w.dropReason}
              </p>
            )}
          </section>
          {(w.summary || w.watch.length > 0 || w.links.length > 0) && (
            <section className="section">
              {w.watch.length > 0 && (
                <p>
                  <span className="muted">{t('Dónde está', 'Where to find it')}: </span>
                  {w.watch.join(', ')}
                </p>
              )}
              {w.summary && (
                <p className="soft pre" style={{ maxWidth: '68ch' }}>
                  {w.summary}
                </p>
              )}
              {w.genres.length > 0 && <p className="muted small">{w.genres.join(', ')}</p>}
              <p className="row wrap small" style={{ gap: 16 }}>
                {w.links.map(l => (
                  <a key={l.url} className="link" href={l.url} target="_blank" rel="noreferrer">
                    {l.label}
                  </a>
                ))}
              </p>
            </section>
          )}
          {seasons.length > 0 && (
            <section className="section">
              <h2>{t('Episodios', 'Episodes')}</h2>
              <div>
                {seasons.map(s => (
                  <SeasonList
                    key={s}
                    w={w}
                    s={s}
                    open={
                      (s === (p.next?.season ?? p.season ?? seasons[0]) && w.kind !== 'podcast') ||
                      (seasons.length === 1 && w.units.length < 60)
                    }
                  />
                ))}
              </div>
            </section>
          )}
        </div>
        <div className="stack work-side">
          <WorkNotes key={id} w={w} save={b => patch(b)} />
          <section className="section">
            <h2>{t('Historial', 'History')}</h2>
            {w.events.length ? (
              <ul>
                {w.events.map(e => (
                  <LogRow key={e.id} e={e} showWork={false} />
                ))}
              </ul>
            ) : (
              <p className="muted">{t('Aún no hay registros', 'No entries yet')}</p>
            )}
          </section>
        </div>
      </div>
      {dlg === 'log' && <LogDialog work={w} close={() => setDlg('')} />}
      {dlg === 'edit' && <EditWorkDialog w={w} close={() => setDlg('')} />}
      {dlg === 'link' && <LinkSourceDialog w={w} close={() => setDlg('')} />}
      {dlg === 'drop' && (
        <Modal title={t('¿Por qué lo dejas?', 'Why are you dropping it?')} close={() => setDlg('')}>
          <form
            onSubmit={e => {
              e.preventDefault()
              const r = String(new FormData(e.currentTarget).get('r') ?? '')
              patch({ status: 'dropped', dropReason: r }).then(() => setDlg(''))
            }}
          >
            <Field label={t('Motivo, opcional. Lo verás en Números', 'Reason, optional. It shows up in Stats')}>
              <input
                className="input"
                name="r"
                list="reasons"
                autoFocus
                maxLength={300}
                defaultValue={w.dropReason ?? ''}
              />
            </Field>
            <datalist id="reasons">
              <option value={t('Me aburrió', 'Got boring')} />
              <option value={t('Muy larga', 'Too long')} />
              <option value={t('La quitaron de la plataforma', 'Left the platform')} />
              <option value={t('No era lo que esperaba', 'Not what I expected')} />
            </datalist>
            <FormActions close={() => setDlg('')} submit={t('Abandonar', 'Drop')} busy={busy} />
          </form>
        </Modal>
      )}
      {dlg === 'restart' && (
        <Confirm
          title={t('¿Volver a empezar?', 'Start over?')}
          text={t(
            'El avance vuelve a cero. Tu historial anterior se conserva.',
            'Progress goes back to zero. Your earlier history is kept.',
          )}
          action={t('Volver a empezar', 'Start over')}
          close={() => setDlg('')}
          run={async () => {
            await api(`/works/${id}/restart`, 'POST', {})
            refresh()
          }}
        />
      )}
      {dlg === 'delete' && (
        <Confirm
          title={t(`¿Quitar ${w.title}?`, `Remove ${w.title}?`)}
          text={t(
            `Se borran la ficha y sus ${w.events.length} registros. No se puede deshacer.`,
            `The title and its ${w.events.length} entries are deleted. This cannot be undone.`,
          )}
          action={t('Quitar', 'Remove')}
          close={() => setDlg('')}
          run={async () => {
            await api(`/works/${id}`, 'DELETE')
            go('/biblioteca')
            refresh()
          }}
        />
      )}
    </div>
  )
}
