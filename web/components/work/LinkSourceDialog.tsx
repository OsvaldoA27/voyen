import { useState } from 'react'
import { useLocation } from 'wouter'
import type { WorkDetail } from '../../../server/library/library.ts'
import { HitRow } from './HitRow.tsx'
import { Modal } from '../ui/Modal.tsx'
import { Field } from '../ui/fields.tsx'
import { Loading } from '../ui/states.tsx'
import { api, refresh } from '../../lib/api.ts'
import { useAct, useDebounced, useSearch } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'

export function LinkSourceDialog({ w, close }: { w: WorkDetail; close: () => void }) {
  const [q, setQ] = useState(w.title),
    r = useSearch(useDebounced(q), w.kind),
    [busy, act] = useAct(),
    [, go] = useLocation()
  return (
    <Modal title={t('Enlazar con una fuente', 'Link to a source')} close={close}>
      <p className="soft small">
        {t(
          'Completa portada, episodios y nombres alternos. Tu historial no cambia. Si ya tienes esa obra, se unen.',
          'Fills in cover, episodes and alternate names. Your history stays. If you already have that title, they are merged.',
        )}
      </p>
      <Field label={t('Título', 'Title')}>
        <input className="input" type="search" value={q} onChange={e => setQ(e.target.value)} autoFocus />
      </Field>
      {r.isFetching && !r.data ? (
        <Loading />
      ) : (
        <ul className="list">
          {r.data?.items.slice(0, 8).map(h => (
            <HitRow key={h.provider + h.externalId} h={h}>
              <button
                className="btn"
                disabled={busy}
                aria-label={t(`Usar ${h.title} ${h.year ?? ''}`, `Use ${h.title} ${h.year ?? ''}`)}
                onClick={() =>
                  act(async () => {
                    const { id } = await api(`/works/${w.id}/link`, 'POST', {
                      provider: h.provider,
                      externalId: h.externalId,
                      kind: h.kind,
                    })
                    close()
                    if (id !== w.id) go(`/obra/${id}`)
                    refresh()
                  })
                }
              >
                {t('Usar', 'Use')}
              </button>
            </HitRow>
          ))}
          {r.data && !r.data.items.length && <li className="muted item">{t('No hubo resultados', 'No results')}</li>}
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
