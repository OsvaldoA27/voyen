import { Code } from '../ui/Code.tsx'
import { Field } from '../ui/fields.tsx'
import { api, qc } from '../../lib/api.ts'
import { formData } from '../../lib/form.ts'
import { useAct } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'
import { toast } from '../../lib/toast.ts'
import type { Me } from '../../lib/types.ts'

export function NoticesSection({ me }: { me: Me }) {
  const [busy, act] = useAct(),
    p = me.private,
    run = (f: () => Promise<unknown>) =>
      act(async () => {
        await f()
        await qc.invalidateQueries({ queryKey: ['me'] })
      })
  return (
    <section id="estrenos">
      <h2>{t('Estrenos', 'Releases')}</h2>
      <p className="soft">
        {t(
          'Los episodios de lo que sigues y de tus pendientes, en tu calendario o como aviso cada mañana.',
          'Episodes of what you follow and plan, in your calendar or as a morning notice.',
        )}
      </p>
      {p?.calendarKey ? (
        <div className="panel">
          <p className="legend">
            {t('Suscríbete a esta dirección desde tu calendario', 'Subscribe to this address from your calendar')}
          </p>
          <Code>{`${location.origin}/api/calendar/${p.calendarKey}.ics`}</Code>
          <p className="muted small">
            {t(
              'Quien la tenga puede ver tus estrenos, y nada más. El calendario debe poder llegar a tu Voyen.',
              'Anyone with it can see your releases and nothing else. Your calendar must be able to reach your Voyen.',
            )}
          </p>
          <div className="row wrap">
            <button className="btn" disabled={busy} onClick={() => run(() => api('/me/calendar', 'POST', {}))}>
              {t('Cambiar dirección', 'Change address')}
            </button>
            <button
              className="btn quiet danger"
              disabled={busy}
              onClick={() => run(() => api('/me/calendar', 'DELETE'))}
            >
              {t('Desactivar', 'Turn off')}
            </button>
          </div>
        </div>
      ) : (
        <button
          className="btn"
          style={{ justifySelf: 'start' }}
          disabled={busy}
          onClick={() => run(() => api('/me/calendar', 'POST', {}))}
        >
          {t('Crear calendario', 'Create calendar')}
        </button>
      )}
      <form
        className="row wrap"
        style={{ alignItems: 'end' }}
        onSubmit={e => {
          const { url } = formData(e)
          run(async () => {
            await api('/me/settings', 'PATCH', { notifyUrl: url })
            if (url) await api('/me/notify-test', 'POST', {})
            toast(url ? t('Aviso de prueba enviado', 'Test notice sent') : t('Avisos desactivados', 'Notices off'))
          })
        }}
      >
        <div className="grow">
          <Field label={t('Avisar a ntfy, Discord o Gotify', 'Notify ntfy, Discord or Gotify')}>
            <input
              key={p?.notifyUrl}
              className="input"
              name="url"
              type="url"
              defaultValue={p?.notifyUrl}
              placeholder="https://ntfy.sh/tu-tema"
            />
          </Field>
        </div>
        <button className="btn" disabled={busy}>
          {t('Guardar y probar', 'Save and test')}
        </button>
      </form>
    </section>
  )
}
