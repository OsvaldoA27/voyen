import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation } from 'wouter'
import { ArrowSquareOut, DotsThree, Heart } from '@phosphor-icons/react'
import type { WorkDetail } from '../../server/library/detail.ts'
import { AddToListDialog } from '../components/library/AddToListDialog.tsx'
import { ShareDialog } from '../components/social/ShareDialog.tsx'
import { SuggestDialog } from '../components/social/SuggestDialog.tsx'
import { Advance, Open } from '../components/work/Advance.tsx'
import { Backdrop } from '../components/work/Backdrop.tsx'
import { Cover } from '../components/work/Cover.tsx'
import { Chips } from '../components/ui/Chips.tsx'
import { External } from '../components/ui/External.tsx'
import { Related } from '../components/work/Related.tsx'
import { EditWorkDialog } from '../components/work/EditWorkDialog.tsx'
import { LinkSourceDialog } from '../components/work/LinkSourceDialog.tsx'
import { LogDialog } from '../components/work/LogDialog.tsx'
import { Menu } from '../components/ui/Menu.tsx'
import { Confirm, Modal } from '../components/ui/Modal.tsx'
import { Ribbon } from '../components/work/Ribbon.tsx'
import { SeasonList } from '../components/work/SeasonList.tsx'
import { Tour } from '../components/ui/Tour.tsx'
import { Stars } from '../components/ui/Stars.tsx'
import { WorkHistory } from '../components/work/WorkHistory.tsx'
import { WorkReview } from '../components/work/WorkReview.tsx'
import { WorkNotes } from '../components/work/WorkNotes.tsx'
import { Select, statusOptions } from '../components/ui/Select.tsx'
import { FormActions, Suggest } from '../components/ui/fields.tsx'
import { Failed, Loading } from '../components/ui/states.tsx'
import { api, refresh } from '../lib/api.ts'
import { dayName, hours, nf } from '../lib/format.ts'
import { useAct } from '../lib/hooks.ts'
import { t } from '../lib/i18n.ts'
import { kindName } from '../lib/kinds.ts'
import { posLabel, whereAmI } from '../lib/progress.ts'
import { useProfiles } from '../lib/profile.ts'
import { toast } from '../lib/toast.ts'
import type { Me } from '../lib/types.ts'

export function Work({ id, me }: { id: number; me: Me }) {
  const people = (useProfiles(me.profiles > 1).data ?? []).filter(p => p.id !== me.id)
  const q = useQuery<WorkDetail>({ queryKey: ['work', id], queryFn: () => api(`/works/${id}`) }),
    w = q.data,
    [busy, act] = useAct(),
    [, go] = useLocation(),
    [place, setPlace] = useState('')
  const [dlg, setDlg] = useState<
    '' | 'log' | 'edit' | 'list' | 'suggest' | 'share' | 'link' | 'delete' | 'restart' | 'drop'
  >('')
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
  const at = w.openIn.find(x => x.name === place) ?? w.openIn[0]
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
              <Menu
                guide="opciones"
                className="btn quiet icon"
                label={t('Más opciones', 'More options')}
                face={<DotsThree size={24} weight="bold" />}
              >
                <button className="btn quiet" onClick={() => setDlg('list')}>
                  {t('Agregar a una lista', 'Add to a list')}
                </button>
                {!!people.length && (
                  <button className="btn quiet" onClick={() => setDlg('suggest')}>
                    {t('Recomendar en casa', 'Recommend at home')}
                  </button>
                )}
                {me.role !== 'child' && (
                  <button className="btn quiet" onClick={() => setDlg('share')}>
                    {t('Compartir enlace', 'Share a link')}
                  </button>
                )}
                {me.role !== 'child' && (
                  <button className="btn quiet" onClick={() => patch({ hidden: !w.hidden })}>
                    {w.hidden
                      ? t('Mostrar en mi página', 'Show on my page')
                      : t('Ocultar de mi página', 'Hide from my page')}
                  </button>
                )}
                <button className="btn quiet" onClick={() => setDlg('edit')}>
                  {t('Editar ficha', 'Edit details')}
                </button>
                <button className="btn quiet" onClick={() => setDlg('link')}>
                  {w.sources.length
                    ? t('Cambiar fuente', 'Change source')
                    : t('Enlazar con una fuente', 'Link to a source')}
                </button>
                {w.refreshedAt && (
                  <button
                    className="btn quiet"
                    onClick={() => {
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
                  <button className="btn quiet" onClick={() => setDlg('restart')}>
                    {t('Volver a empezar', 'Start over')}
                  </button>
                )}
                <button className="btn quiet danger" onClick={() => setDlg('delete')}>
                  {t('Quitar de la biblioteca', 'Remove from library')}
                </button>
              </Menu>
            </div>
          </div>
          {(w.recommendedBy || w.lists.length > 0) && (
            <p className="soft small row wrap">
              {w.recommendedBy && (
                <span>{t(`Recomendación de ${w.recommendedBy}`, `Recommended by ${w.recommendedBy}`)}</span>
              )}
              {w.lists.map(l => (
                <Link key={l.id} className="chip" href={`/lista/${l.id}`}>
                  {l.name}
                </Link>
              ))}
            </p>
          )}
          <Tour id="obra" />
          <section className="panel" data-guide="avance" aria-label={t('Avance', 'Progress')}>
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
                    w.left && p.mode !== 'once' ? t(`faltan ${hours(w.left)}`, `${hours(w.left)} left`) : '',
                    w.run > 1 ? t(`vuelta ${w.run}`, `run ${w.run}`) : '',
                    p.upToDate && p.mode !== 'once' && w.status !== 'done' ? t('al día', 'caught up') : '',
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </p>
              </div>
              <div className="row wrap">
                <Open c={w} />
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
                <Select
                  bare
                  label={t('Estado', 'Status')}
                  value={w.status}
                  disabled={busy}
                  options={statusOptions()}
                  onPick={v => (v === 'dropped' ? setDlg('drop') : patch({ status: v }))}
                />
                <button className="btn" data-guide="detalles" onClick={() => setDlg('log')}>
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
                <div className="places">
                  <h2>{t('Dónde está', 'Where to find it')}</h2>
                  <ul className="row wrap">
                    {w.watch.map(p => {
                      const url = p.url ?? p.search
                      return (
                        <li key={p.name}>
                          {url ? (
                            <External className="btn" href={url}>
                              <ArrowSquareOut size={18} aria-hidden />
                              {p.url ? p.name : t(`Buscar en ${p.name}`, `Search ${p.name}`)}
                            </External>
                          ) : (
                            <span className="soft">{p.name}</span>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                  <p className="muted small">
                    {t('La disponibilidad cambia según tu país y tu plan.', 'Availability varies by country and plan.')}
                  </p>
                </div>
              )}
              {w.summary && (
                <p className="soft pre" style={{ maxWidth: '68ch' }}>
                  {w.summary}
                </p>
              )}
              {w.genres.length > 0 && <p className="muted small">{w.genres.join(', ')}</p>}
              <p className="row wrap small" style={{ gap: 16 }}>
                {w.links.map(l => (
                  <External key={l.url} href={l.url}>
                    {l.label}
                  </External>
                ))}
              </p>
            </section>
          )}
          <Related w={w} />
          {seasons.length > 0 && (
            <section className="section">
              <h2>{t('Episodios', 'Episodes')}</h2>
              {w.openIn.length > 1 && (
                <div className="row wrap" style={{ marginBottom: 12 }}>
                  <span className="soft small">{t('Abrir en', 'Open on')}</span>
                  <Chips
                    label={t('Abrir los episodios en', 'Open episodes on')}
                    value={at.name}
                    options={w.openIn.map(x => [x.name, x.name] as const)}
                    onPick={setPlace}
                  />
                </div>
              )}
              <div>
                {seasons.map(s => (
                  <SeasonList
                    key={s}
                    w={w}
                    s={s}
                    at={at}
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
          {me.role !== 'child' && <WorkReview key={`r${id}`} w={w} save={patch} />}
          <WorkNotes key={id} w={w} save={b => patch(b)} />
          <WorkHistory key={`h${id}`} w={w} />
        </div>
      </div>
      {dlg === 'log' && <LogDialog work={w} close={() => setDlg('')} />}
      {dlg === 'list' && <AddToListDialog w={w} close={() => setDlg('')} />}
      {dlg === 'suggest' && <SuggestDialog w={w} people={people} close={() => setDlg('')} />}
      {dlg === 'share' && <ShareDialog kind="work" id={id} title={w.title} close={() => setDlg('')} />}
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
            <Suggest
              label={t('Motivo, opcional. Lo verás en Números', 'Reason, optional. It shows up in Stats')}
              name="r"
              autoFocus
              maxLength={300}
              defaultValue={w.dropReason ?? ''}
              options={[
                t('Me aburrió', 'Got boring'),
                t('Muy larga', 'Too long'),
                t('La quitaron de la plataforma', 'Left the platform'),
                t('No era lo que esperaba', 'Not what I expected'),
              ]}
            />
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
            `Se borran la ficha y sus ${w.eventCount} registros. No se puede deshacer.`,
            `The title and its ${w.eventCount} entries are deleted. This cannot be undone.`,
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
