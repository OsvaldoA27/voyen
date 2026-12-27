import { useQuery } from '@tanstack/react-query'
import type { List } from '../../../server/library/lists.ts'
import { Modal } from '../ui/Modal.tsx'
import { Tick } from '../ui/Tick.tsx'
import { Field } from '../ui/fields.tsx'
import { Loading } from '../ui/states.tsx'
import { api, refresh } from '../../lib/api.ts'
import { formData } from '../../lib/form.ts'
import { useAct } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'

export function AddToListDialog({ w, close }: { w: { id: number; title: string }; close: () => void }) {
  const q = useQuery<(List & { has: boolean })[]>({
      queryKey: ['lists', 'of', w.id],
      queryFn: () => api(`/lists?work=${w.id}`),
    }),
    [busy, act] = useAct()
  const put = (id: number, on: boolean) =>
    on ? api(`/lists/${id}/items`, 'POST', { workId: w.id }) : api(`/lists/${id}/items/${w.id}`, 'DELETE')
  return (
    <Modal title={t('Listas', 'Lists')} close={close}>
      {!q.data ? (
        <Loading />
      ) : (
        q.data.map(l => (
          <Tick
            key={l.id}
            label={l.name}
            checked={l.has}
            save={async on => {
              await put(l.id, on)
              refresh()
            }}
          />
        ))
      )}
      <form
        className="row"
        style={{ display: 'flex', alignItems: 'end' }}
        onSubmit={e => {
          const f = e.currentTarget,
            { name } = formData(e)
          act(async () => {
            await put((await api('/lists', 'POST', { name })).id, true)
            f.reset()
            refresh()
          })
        }}
      >
        <div className="grow">
          <Field label={t('Lista nueva', 'New list')}>
            <input className="input" name="name" required maxLength={120} />
          </Field>
        </div>
        <button className="btn" disabled={busy}>
          {t('Crear y agregar', 'Create and add')}
        </button>
      </form>
      <div className="actions">
        <button className="btn main-action" onClick={close}>
          {t('Listo', 'Done')}
        </button>
      </div>
    </Modal>
  )
}
