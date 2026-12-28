import { Field } from '../ui/fields.tsx'
import { Select } from '../ui/Select.tsx'
import { api, qc } from '../../lib/api.ts'
import { formData } from '../../lib/form.ts'
import { useAct } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'
import { toast } from '../../lib/toast.ts'
import type { Me } from '../../lib/types.ts'

/** Lo que antes solo se podía poner en variables de entorno. */
export function ServerSection({ me }: { me: Me }) {
  const [busy, act] = useAct(),
    s = me.private?.server
  if (!s) return null
  const locked = (k: string) => s.locked.includes(k)
  return (
    <section id="servidor">
      <h2>{t('Servidor', 'Server')}</h2>
      <form
        className="stack"
        onSubmit={e => {
          const d = formData(e)
          act(async () => {
            await api('/server', 'PATCH', {
              contact: d.contact,
              publicUrl: d.publicUrl,
              sourceUrl: d.sourceUrl,
              ...(d.trustProxy && { trustProxy: d.trustProxy === '1' }),
            })
            await Promise.all([
              qc.invalidateQueries({ queryKey: ['me'] }),
              qc.invalidateQueries({ queryKey: ['state'] }),
            ])
            toast(t('Servidor guardado', 'Server saved'))
          })
        }}
      >
        <Field label={t('Dirección pública, opcional', 'Public address, optional')}>
          <input
            className="input"
            name="publicUrl"
            type="url"
            maxLength={2000}
            defaultValue={s.publicUrl}
            disabled={locked('publicUrl')}
            placeholder="https://voyen.ejemplo.org"
          />
        </Field>
        <p className="muted small">
          {t(
            'Con ella se arman los enlaces que compartes. Escríbela si otros llegan por una dirección distinta a la tuya.',
            'Used to build the links you share. Set it if others reach Voyen at a different address than you do.',
          )}
        </p>
        <Field label={t('Contacto para las fuentes de datos, opcional', 'Contact for data sources, optional')}>
          <input
            className="input"
            name="contact"
            maxLength={120}
            defaultValue={s.contact}
            disabled={locked('contact')}
            placeholder={t('correo o sitio web', 'email or website')}
          />
        </Field>
        <p className="muted small">
          {t(
            'Se envía a todas las fuentes. Wikipedia y Open Library permiten más consultas a quien se identifica.',
            'Sent to every source. Wikipedia and Open Library allow more requests from those who identify themselves.',
          )}
        </p>
        <Select
          label={t('¿Hay un proxy inverso tuyo delante?', 'Is there a reverse proxy of yours in front?')}
          name="trustProxy"
          defaultValue={s.trustProxy ? '1' : '0'}
          disabled={locked('trustProxy')}
          options={[
            ['0', t('No, o no sé', 'No, or not sure')],
            ['1', t('Sí, y todo pasa por él', 'Yes, and everything goes through it')],
          ]}
        />
        <p className="muted small">
          {t(
            'Actívalo solo si nadie puede llegar a Voyen sin pasar por el proxy. Si no, se podría evadir el límite de intentos de contraseña.',
            'Turn it on only if nobody can reach Voyen without the proxy. Otherwise the password attempt limit could be bypassed.',
          )}
        </p>
        <Field label={t('Dirección del código fuente, opcional', 'Source code address, optional')}>
          <input
            className="input"
            name="sourceUrl"
            type="url"
            maxLength={2000}
            defaultValue={s.sourceUrl}
            disabled={locked('sourceUrl')}
          />
        </Field>
        <p className="muted small">
          {t(
            'Aparece en el pie del sitio. La licencia la pide si ofreces una versión modificada a otras personas.',
            'Shown in the site footer. The license requires it if you offer a modified version to other people.',
          )}
        </p>
        {s.locked.length > 0 && (
          <p className="small">
            {t(
              'Los campos apagados están fijados por variables de entorno.',
              'Disabled fields are set by environment variables.',
            )}
          </p>
        )}
        <button className="btn" style={{ justifySelf: 'start' }} disabled={busy}>
          {t('Guardar servidor', 'Save server')}
        </button>
      </form>
    </section>
  )
}
