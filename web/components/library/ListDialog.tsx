import { Modal } from '../ui/Modal.tsx'
import { Field, FormActions } from '../ui/fields.tsx'
import { api, refresh } from '../../lib/api.ts'
import { formData } from '../../lib/form.ts'
import { useAct } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'

/** Crear o cambiar el nombre de una lista. */
export function ListDialog({
  list,
  close,
  done,
}: {
  list?: { id: number; name: string; description: string }
  close: () => void
  done?: (id: number) => void
}) {
  const [busy, act] = useAct()
  return (
    <Modal title={list ? t('Editar lista', 'Edit list') : t('Crear lista', 'Create list')} close={close}>
      <form
        onSubmit={e => {
          const d = formData(e)
          act(async () => {
            const r = await api(list ? `/lists/${list.id}` : '/lists', list ? 'PATCH' : 'POST', d)
            refresh()
            close()
            done?.(list?.id ?? r.id)
          })
        }}
      >
        <Field label={t('Nombre', 'Name')}>
          <input className="input" name="name" required maxLength={120} autoFocus defaultValue={list?.name} />
        </Field>
        <Field label={t('Descripción, opcional', 'Description, optional')}>
          <textarea className="input" name="description" maxLength={2000} defaultValue={list?.description} />
        </Field>
        <FormActions close={close} submit={t('Guardar', 'Save')} busy={busy} />
      </form>
    </Modal>
  )
}
