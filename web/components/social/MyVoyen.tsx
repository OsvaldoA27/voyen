import { Modal } from '../ui/Modal.tsx'
import { Field, FormActions } from '../ui/fields.tsx'
import { formData } from '../../lib/form.ts'
import { t } from '../../lib/i18n.ts'

/** Lleva a quien abrió un enlace ajeno a hacer algo en su propio Voyen, que está en otra dirección. */
export const MyVoyen = ({ go, close }: { go: string; close: () => void }) => (
  <Modal title={t('¿Dónde está tu Voyen?', 'Where is your Voyen?')} close={close}>
    <p className="soft">
      {t(
        'Escribe la dirección con la que lo abres. Se recuerda en este navegador y no se envía a nadie.',
        'Enter the address you use to open it. It is remembered in this browser and not sent to anyone.',
      )}
    </p>
    <form
      onSubmit={e => {
        const u = formData(e).url.trim().replace(/\/+$/, ''),
          full = /^https?:\/\//.test(u) ? u : `http://${u}`
        if (!URL.canParse(full)) return
        localStorage.myVoyen = full
        location.href = full + go
      }}
    >
      <Field label={t('Dirección', 'Address')}>
        <input
          className="input"
          name="url"
          required
          autoFocus
          autoCapitalize="none"
          defaultValue={localStorage.myVoyen ?? ''}
          placeholder="http://192.168.1.20:4747"
        />
      </Field>
      <FormActions close={close} submit={t('Continuar', 'Continue')} busy={false} />
    </form>
  </Modal>
)
