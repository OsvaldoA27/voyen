import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'wouter'
import { Suggestions } from '../components/social/Suggestions.tsx'
import { Cover } from '../components/work/Cover.tsx'
import { HitRow } from '../components/work/HitRow.tsx'
import { Modal } from '../components/ui/Modal.tsx'
import { Failed, Loading } from '../components/ui/states.tsx'
import { api, refresh } from '../lib/api.ts'
import { nf } from '../lib/format.ts'
import { useAct, useDebounced, useSearch } from '../lib/hooks.ts'
import { t } from '../lib/i18n.ts'
import { kindName } from '../lib/kinds.ts'
import { posLabel } from '../lib/progress.ts'
import { toast } from '../lib/toast.ts'

type P = {
  id: number
  kind: string
  title: string
  season: number | null
  platform: string | null
  url: string | null
  count: number
  numbers: number[]
  suggestions: { id: number; title: string; kind: string; year: number | null; score: number }[]
}
export function Inbox() {
  const q = useQuery<P[]>({ queryKey: ['captures'], queryFn: () => api('/captures') })
  if (q.error) return <Failed error={q.error} retry={() => q.refetch()} />
  if (!q.data) return <Loading />
  return (
    <div className="page">
      <header>
        <div>
          <h1>{t('Por confirmar', 'To confirm')}</h1>
          {!!q.data.length && (
            <p className="soft" style={{ marginTop: 8, maxWidth: '60ch' }}>
              {t(
                'Voyen detectó esto y no está seguro de qué es. Dilo una vez y lo recordará.',
                'Voyen picked this up and is not sure what it is. Tell it once and it will remember.',
              )}
            </p>
          )}
        </div>
      </header>
      <Suggestions />
      {q.data.length ? (
        <ul className="stack">
          {q.data.map(p => (
            <Pending key={p.id} p={p} />
          ))}
        </ul>
      ) : (
        <div className="empty">
          <h2>{t('Nada por confirmar', 'Nothing to confirm')}</h2>
          <p className="soft">
            {t(
              'Lo que detecten la extensión, Plex o Jellyfin y no se reconozca aparecerá aquí.',
              'Anything the extension, Plex or Jellyfin detects but cannot be matched shows up here.',
            )}
          </p>
          <Link className="btn" href="/ajustes?ver=conexiones#conexiones">
            {t('Conectar', 'Connect')}
          </Link>
        </div>
      )}
      <Ignored />
    </div>
  )
}
/** Lo que se pidió ignorar siempre, para poder arrepentirse. */
function Ignored() {
  const q = useQuery<string[]>({ queryKey: ['ignored'], queryFn: () => api('/ignored') }),
    [busy, act] = useAct()
  if (!q.data?.length) return null
  return (
    <section className="section">
      <h2>{t('Ignorados', 'Ignored')}</h2>
      <ul className="list">
        {q.data.map(n => {
          // Se guarda como «grupo:título».
          const name = n.slice(n.indexOf(':') + 1)
          return (
            <li key={n} className="item">
              <span className="grow clip">{name}</span>
              <button
                className="btn quiet small"
                disabled={busy}
                aria-label={t(`Dejar de ignorar ${name}`, `Stop ignoring ${name}`)}
                onClick={() =>
                  act(async () => {
                    await api(`/ignored/${encodeURIComponent(n)}`, 'DELETE')
                    refresh()
                  })
                }
              >
                {t('Dejar de ignorar', 'Stop ignoring')}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
function Pending({ p }: { p: P }) {
  const [busy, act] = useAct(),
    [find, setFind] = useState(false),
    lo = p.numbers[0],
    hi = p.numbers.at(-1)
  const solve = (b: object) =>
    act(async () => {
      const r = await api(`/captures/${p.id}/resolve`, 'POST', b)
      setFind(false)
      refresh()
      toast(
        t(
          r.logged === 1 ? 'Se anotó 1 registro' : `Se anotaron ${r.logged} registros`,
          r.logged === 1 ? '1 entry logged' : `${r.logged} entries logged`,
        ),
      )
    })
  const drop = (forever: boolean) =>
    act(async () => {
      await api(`/captures/${p.id}${forever ? '?forever=1' : ''}`, 'DELETE')
      refresh()
    })
  return (
    <li className="panel">
      <div>
        <h2>{p.title}</h2>
        <p className="soft small num">
          {[
            kindName(p.kind),
            hi != null && posLabel(p.kind, { season: p.season, number: hi, numberFrom: lo }),
            p.platform,
            p.count > 1 && t(`${nf(p.count)} registros`, `${nf(p.count)} entries`),
          ]
            .filter(Boolean)
            .join(', ')}
        </p>
      </div>
      {!!p.suggestions.length && (
        <div className="stack" style={{ gap: 8 }}>
          <p className="legend">{t('¿Es alguna de estas?', 'Is it one of these?')}</p>
          <div className="chips">
            {p.suggestions.map(s => (
              <button key={s.id} className="btn" disabled={busy} onClick={() => solve({ workId: s.id })}>
                {s.title}
                {s.year ? ` (${s.year})` : ''}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="row wrap">
        <button className={`btn ${p.suggestions.length ? '' : 'main-action'}`} onClick={() => setFind(true)}>
          {t('Buscar', 'Search')}
        </button>
        <button className="btn quiet" disabled={busy} onClick={() => solve({ create: true })}>
          {t('Crear con este nombre', 'Create with this name')}
        </button>
        <button className="btn quiet" disabled={busy} onClick={() => drop(false)}>
          {t('Descartar', 'Dismiss')}
        </button>
        <button className="btn quiet" disabled={busy} onClick={() => drop(true)}>
          {t('Ignorar siempre', 'Always ignore')}
        </button>
      </div>
      {find && <Find p={p} busy={busy} solve={solve} close={() => setFind(false)} />}
    </li>
  )
}
function Find({ p, busy, solve, close }: { p: P; busy: boolean; solve: (b: object) => void; close: () => void }) {
  const [q, setQ] = useState(p.title),
    r = useSearch(useDebounced(q), p.kind)
  return (
    <Modal title={p.title} close={close}>
      <input
        className="input"
        type="search"
        aria-label={t('Título', 'Title')}
        autoFocus
        value={q}
        onChange={e => setQ(e.target.value)}
      />
      {!r.data ? (
        <Loading />
      ) : (
        <ul className="list">
          {r.data.library.map(c => (
            <li key={c.id} className="item">
              <Cover src={c.cover} kind={c.kind} size="sm" />
              <div className="grow">
                <h3>{c.title}</h3>
                <p className="soft small">{t('En tu biblioteca', 'In your library')}</p>
              </div>
              <button className="btn" disabled={busy} onClick={() => solve({ workId: c.id })}>
                {t('Es esta', 'This one')}
              </button>
            </li>
          ))}
          {r.data.items
            .filter(h => !h.workId)
            .slice(0, 8)
            .map(h => (
              <HitRow key={h.provider + h.externalId} h={h}>
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() =>
                    solve({
                      provider: h.provider,
                      externalId: h.externalId,
                      kind: h.kind,
                      title: h.title,
                      year: h.year,
                      coverUrl: h.coverUrl,
                    })
                  }
                >
                  {t('Es esta', 'This one')}
                </button>
              </HitRow>
            ))}
        </ul>
      )}
      <div className="actions">
        <button className="btn" onClick={close}>
          {t('Cerrar', 'Close')}
        </button>
      </div>
    </Modal>
  )
}
