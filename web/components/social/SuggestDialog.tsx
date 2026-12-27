import { useState } from 'react'
import type { Profile } from '../../../server/routes/profiles.ts'
import { Modal } from '../ui/Modal.tsx'
import { People } from './People.tsx'
import { Field, FormActions } from '../ui/fields.tsx'
import { api } from '../../lib/api.ts'
import { formData } from '../../lib/form.ts'
import { useAct } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'
import { toast } from '../../lib/toast.ts'

export function SuggestDialog({
  w,
  people,
  close,
}: {
  w: { id: number; title: string }
  people: Profile[]
  close: () => void
}) {
  const [to, setTo] = useState<number[]>(people.length === 1 ? [people[0].id] : []),
    [busy, act] = useAct()
  return (
    <Modal title={t(`Recomendar ${w.title}`, `Recommend ${w.title}`)} close={close}>
      <form
        onSubmit={e => {
          const { note } = formData(e)
          act(async () => {
            const { sent } = await api(`/works/${w.id}/suggest`, 'POST', { to, note })
            toast(
              sent
                ? t('Recomendación enviada', 'Recommendation sent')
                : t('Ya se la habías recomendado', 'Already recommended'),
            )
            close()
          })
        }}
      >
        <People label={t('A quién', 'To whom')} people={people} value={to} onChange={setTo} />
        <Field label={t('Mensaje, opcional', 'Message, optional')}>
          <input className="input" name="note" maxLength={300} />
        </Field>
        <FormActions close={close} submit={t('Recomendar', 'Recommend')} busy={busy || !to.length} />
      </form>
    </Modal>
  )
}
