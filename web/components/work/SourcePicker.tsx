import { useEffect, useState } from 'react'
import { HitRow } from './HitRow.tsx'
import { Field } from '../ui/fields.tsx'
import { Loading } from '../ui/states.tsx'
import { api } from '../../lib/api.ts'
import { useAct, useDebounced, useSearch } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'

/** Busca una ficha en sus fuentes y la enlaza con la que se elija. `done` recibe la ficha que quedó. */
export function SourcePicker({
  w,
  done,
}: {
  w: { id: number; title: string; kind: string }
  done: (id: number) => unknown
}) {
  // "The Office (EE. UU.)": la aclaración es de la plataforma y ninguna fuente la conoce.
  const [q, setQ] = useState(() => w.title.replace(/\s*\([^)]*\)$/, '') || w.title),
    [typed, setTyped] = useState(false),
    r = useSearch(useDebounced(q), w.kind),
    [busy, act] = useAct()
  const none = !!r.data && !r.isFetching && !r.data.items.length
  useEffect(() => {
    // Sin resultados se prueba sin el subtítulo, salvo que la persona ya esté escribiendo.
    if (none && !typed) setQ(v => v.split(': ').slice(0, -1).join(': ') || v)
  }, [none, typed, q])
  return (
    <>
      <Field label={t('Título', 'Title')}>
        <input
          className="input"
          type="search"
          value={q}
          onChange={e => {
            setTyped(true)
            setQ(e.target.value)
          }}
          autoFocus
        />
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
                    await done(id)
                  })
                }
              >
                {t('Usar', 'Use')}
              </button>
            </HitRow>
          ))}
          {none && <li className="muted item">{t('No hubo resultados', 'No results')}</li>}
        </ul>
      )}
    </>
  )
}
