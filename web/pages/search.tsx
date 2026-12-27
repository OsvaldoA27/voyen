import { useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'wouter'
import { HitRow } from '../components/work/HitRow.tsx'
import { ManualWorkDialog } from '../components/work/ManualWorkDialog.tsx'
import { Row } from '../components/work/cards.tsx'
import { KindChips, SearchBox } from '../components/ui/fields.tsx'
import { Failed, Loading } from '../components/ui/states.tsx'
import { api, refresh } from '../lib/api.ts'
import { type Hit, useAct, useDebounced, useSearch } from '../lib/hooks.ts'
import { t } from '../lib/i18n.ts'
import { toast } from '../lib/toast.ts'

export const KINDS = ['movie', 'tv', 'anime', 'manga', 'novel', 'book', 'audiobook', 'comic', 'game', 'podcast']

export function Search() {
  const [sp, setSp] = useSearchParams(),
    shared =
      [sp.get('url'), sp.get('text'), sp.get('title')]
        .map(x => /https?:\/\/\S+/.exec(x ?? '')?.[0] ?? '')
        .find(Boolean) ||
      sp.get('title') ||
      sp.get('text')
  const [q, setQ] = useState(sp.get('q') ?? shared ?? ''),
    d = useDebounced(q),
    kind = sp.get('kind') ?? '',
    r = useSearch(d, kind),
    [manual, setManual] = useState(false),
    [, go] = useLocation(),
    [busy, act] = useAct()
  useEffect(
    () =>
      setSp(
        p => {
          const n = new URLSearchParams()
          if (d) n.set('q', d)
          const k = p.get('kind')
          if (k) n.set('kind', k)
          return n
        },
        { replace: true },
      ),
    [d],
  )
  const add = (h: Hit, status: string, open = false) =>
    act(async () => {
      const { id } = await api('/works', 'POST', {
        provider: h.provider,
        externalId: h.externalId,
        kind: h.kind,
        title: h.title,
        year: h.year,
        coverUrl: h.coverUrl,
        status,
      })
      refresh()
      r.refetch()
      if (open) go(`/obra/${id}`)
      else toast(t(`${h.title} está en tus pendientes`, `${h.title} is on your list`))
    })
  // Un enlace compartido de Voyen no se busca: se abre para revisarlo.
  const link = /https?:\/\/\S+\/c\/\S*[a-f0-9]{24}\b/.exec(q)?.[0]
  useEffect(() => {
    if (link) go(`/recibir?de=${encodeURIComponent(link)}`, { replace: true })
  }, [link])
  const items = r.data?.items.filter(h => !h.workId || !r.data!.library.some(c => c.id === h.workId)) ?? []
  return (
    <div className="page">
      <h1>{t('Buscar', 'Search')}</h1>
      <div className="filters">
        <SearchBox
          label={t('Título o enlace', 'Title or link')}
          autoFocus
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder={t('Título, o pega un enlace de YouTube', 'Title, or paste a YouTube link')}
        />
        <KindChips
          kinds={KINDS}
          value={kind}
          onChange={k =>
            setSp(
              p => {
                const n = new URLSearchParams(p)
                k ? n.set('kind', k) : n.delete('kind')
                return n
              },
              { replace: true },
            )
          }
        />
      </div>
      {d.length < 2 ? (
        <div className="empty" style={{ paddingTop: 0 }}>
          <p className="soft">
            {t(
              'Busca en todas las fuentes a la vez. Si algo no aparece, agrégalo a mano.',
              'Search every source at once. If something is missing, add it by hand.',
            )}
          </p>
          <button className="btn" onClick={() => setManual(true)}>
            {t('Agregar a mano', 'Add by hand')}
          </button>
        </div>
      ) : r.error ? (
        <Failed error={r.error} retry={() => r.refetch()} />
      ) : !r.data ? (
        <Loading />
      ) : (
        <>
          {!!r.data.library.length && (
            <section className="section">
              <h2>{t('En tu biblioteca', 'In your library')}</h2>
              <ul className="list">
                {r.data.library.map(c => (
                  <Row key={c.id} c={c} />
                ))}
              </ul>
            </section>
          )}
          <section className="section">
            <h2>{t('Agregar', 'Add')}</h2>
            {r.data.failed.length > 0 && (
              <p className="muted small" role="status">
                {t(
                  `No respondió: ${r.data.failed.join(', ')}. Faltan resultados.`,
                  `No response from: ${r.data.failed.join(', ')}. Some results are missing.`,
                )}
              </p>
            )}
            <ul className="list">
              {items.map(h => (
                <HitRow key={`${h.provider}${h.kind}${h.externalId}`} h={h}>
                  {h.workId ? (
                    <Link className="btn" href={`/obra/${h.workId}`}>
                      {t('Abrir', 'Open')}
                    </Link>
                  ) : (
                    <>
                      <button
                        className="btn quiet"
                        disabled={busy}
                        onClick={() => add(h, 'planned')}
                        aria-label={t(`Dejar ${h.title} pendiente`, `Save ${h.title} for later`)}
                      >
                        {t('Pendiente', 'Later')}
                      </button>
                      <button
                        className="btn"
                        disabled={busy}
                        onClick={() => add(h, 'active', true)}
                        aria-label={t(`Empezar ${h.title}`, `Start ${h.title}`)}
                      >
                        {t('Empezar', 'Start')}
                      </button>
                    </>
                  )}
                </HitRow>
              ))}
            </ul>
            <div className="row wrap">
              <span className="soft">
                {items.length ? t('¿No está?', 'Not here?') : t('No hubo resultados.', 'No results.')}
              </span>
              <button className="btn" onClick={() => setManual(true)}>
                {t('Agregar a mano', 'Add by hand')}
              </button>
            </div>
          </section>
        </>
      )}
      {manual && (
        <ManualWorkDialog
          title={/^https?:/.test(q) ? '' : q}
          url={/^https?:/.test(q) ? q : ''}
          kind={kind}
          close={() => setManual(false)}
        />
      )}
    </div>
  )
}
