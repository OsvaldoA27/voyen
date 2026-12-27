import { useState } from 'react'
import { BookmarkSimple } from '@phosphor-icons/react'
import { Modal } from '../ui/Modal.tsx'
import { Field } from '../ui/fields.tsx'
import { api, qc } from '../../lib/api.ts'
import { formData } from '../../lib/form.ts'
import { useAct } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'
import { useMe } from '../../lib/session.ts'
import type { Me } from '../../lib/types.ts'

/** Mismo filtro, misma clave, sin importar en qué orden se eligió. */
const key = (q: string) => {
  const p = new URLSearchParams(q)
  p.sort()
  return p.toString()
}
/** Filtros con nombre. Se guardan en el perfil, así que aparecen en todos sus equipos. */
export function SavedViews({ query, pick }: { query: string; pick: (query: string) => void }) {
  const me = useMe(),
    [open, setOpen] = useState(false),
    [busy, act] = useAct()
  if (!me) return null
  const views = me.settings.views ?? [],
    now = key(query),
    cur = views.find(v => key(v.query) === now)
  const save = async (next: typeof views) => {
    await api('/me/settings', 'PATCH', { views: next })
    qc.setQueryData<Me>(['me'], { ...me, settings: { ...me.settings, views: next } })
  }
  if (!views.length && !now) return null
  return (
    <div className="chips" role="group" aria-label={t('Vistas guardadas', 'Saved views')}>
      {views.map(v => (
        <button key={v.name} className="chip" aria-pressed={v === cur} onClick={() => pick(v === cur ? '' : v.query)}>
          {v.name}
        </button>
      ))}
      {cur ? (
        <button
          className="btn quiet small"
          disabled={busy}
          onClick={() => act(() => save(views.filter(v => v !== cur)))}
        >
          {t('Borrar vista', 'Delete view')}
        </button>
      ) : (
        now &&
        views.length < 20 && (
          <button className="btn quiet small" onClick={() => setOpen(true)}>
            <BookmarkSimple size={16} aria-hidden />
            {t('Guardar vista', 'Save view')}
          </button>
        )
      )}
      {open && (
        <Modal title={t('Guardar estos filtros', 'Save these filters')} close={() => setOpen(false)}>
          <form
            className="stack"
            onSubmit={e => {
              const name = String(formData(e).name).trim()
              act(async () => {
                // Con el mismo nombre se reemplaza: es la forma de corregir una vista.
                await save([...views.filter(v => v.name !== name), { name, query: now }])
                setOpen(false)
              })
            }}
          >
            <Field label={t('Nombre', 'Name')}>
              <input
                className="input"
                name="name"
                required
                maxLength={40}
                autoFocus
                placeholder={t('Manga por terminar', 'Manga to finish')}
              />
            </Field>
            <div className="actions">
              <button type="button" className="btn" onClick={() => setOpen(false)}>
                {t('Cancelar', 'Cancel')}
              </button>
              <button className="btn main-action" disabled={busy}>
                {t('Guardar', 'Save')}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
