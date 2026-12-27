import { useState } from 'react'
import { Modal } from '../ui/Modal.tsx'
import { FormActions, PasswordField } from '../ui/fields.tsx'
import { api, qc } from '../../lib/api.ts'
import { formData } from '../../lib/form.ts'
import { useAct } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'
import { forget } from '../../lib/profile.ts'

/** Solo en la nube: donde el equipo es tuyo, basta con borrar la carpeta. */
export function CloseAccount() {
  const [ask, setAsk] = useState(false),
    [busy, act] = useAct()
  return (
    <section>
      <h2>{t('Cerrar la cuenta', 'Close the account')}</h2>
      <p className="soft">
        {t(
          'Borra todo lo registrado, de todos los perfiles, con sus copias. No se puede deshacer. Descarga antes tus datos si los quieres conservar.',
          'Deletes everything logged, in every profile, with its copies. It cannot be undone. Download your data first if you want to keep it.',
        )}
      </p>
      <div className="row wrap">
        <a className="btn" href="/api/export.json" download>
          {t('Descargar todo', 'Download everything')}
        </a>
        <button className="btn quiet" onClick={() => setAsk(true)}>
          {t('Cerrar la cuenta', 'Close the account')}
        </button>
      </div>
      {ask && (
        <Modal title={t('¿Borrar todo?', 'Delete everything?')} close={() => setAsk(false)}>
          <form
            onSubmit={e => {
              const d = formData(e)
              act(async () => {
                await api('/cloud/close', 'POST', { password: d.password })
                await forget()
                qc.clear()
                location.href = `${location.protocol}//${location.host.replace(/^[^.]+\./, '')}/`
              })
            }}
          >
            <PasswordField
              label={t('Confirma con tu contraseña', 'Confirm with your password')}
              name="password"
              required
              autoComplete="current-password"
            />
            <FormActions close={() => setAsk(false)} submit={t('Borrar todo', 'Delete everything')} busy={busy} />
          </form>
        </Modal>
      )}
    </section>
  )
}
