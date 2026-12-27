import { useQuery } from '@tanstack/react-query'
import { ShareNetwork } from '@phosphor-icons/react'
import type { Share } from '../../../server/social/shares.ts'
import { Code } from '../ui/Code.tsx'
import { External } from '../ui/External.tsx'
import { Modal } from '../ui/Modal.tsx'
import { Select } from '../ui/Select.tsx'
import { Field, FormActions } from '../ui/fields.tsx'
import { api } from '../../lib/api.ts'
import { dateOf } from '../../lib/format.ts'
import { formData } from '../../lib/form.ts'
import { useAct } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'

/** Una dirección que solo existe en tu casa no le abre a nadie de fuera. */
const PRIVATE = /^(localhost|.*\.local|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[)|^[^.]+$/
export const useShares = () => useQuery<Share[]>({ queryKey: ['shares'], queryFn: () => api('/shares') })

export function ShareLink({ s, gone }: { s: Share; gone: () => unknown }) {
  const [busy, act] = useAct(),
    url = location.origin + s.path
  return (
    <div className="stack" style={{ gap: 8 }}>
      <Code>{url}</Code>
      <div className="row wrap">
        {!!navigator.share && (
          <button className="btn" onClick={() => navigator.share({ title: s.title, url }).catch(() => {})}>
            <ShareNetwork size={18} aria-hidden />
            {t('Enviar', 'Send')}
          </button>
        )}
        <External className="btn" href={url}>
          {t('Ver cómo se ve', 'See how it looks')}
        </External>
        <button
          className="btn quiet danger"
          disabled={busy}
          onClick={() =>
            act(async () => {
              await api(`/shares/${s.id}`, 'DELETE')
              await gone()
            })
          }
        >
          {t('Dejar de compartir', 'Stop sharing')}
        </button>
      </div>
      <p className="muted small">
        {t('Creado el', 'Created on')} {dateOf(s.createdAt)}
        {s.expiresAt && `. ${t('Vence el', 'Expires on')} ${dateOf(s.expiresAt)}`}
      </p>
    </div>
  )
}
export function ShareDialog({
  kind,
  id,
  title,
  close,
}: {
  kind: Share['kind']
  id: number
  title: string
  close: () => void
}) {
  const q = useShares(),
    [busy, act] = useAct(),
    mine = q.data?.filter(s => s.kind === kind && s.ref === id) ?? []
  return (
    <Modal title={t(`Compartir ${title}`, `Share ${title}`)} close={close}>
      <p className="soft">
        {t(
          'Quien tenga el enlace podrá verlo sin cuenta. Nunca incluye tus notas privadas, con quién estabas, el dispositivo ni la hora.',
          'Anyone with the link can see it without an account. It never includes your private notes, who you were with, the device or the time.',
        )}
      </p>
      {PRIVATE.test(location.hostname) && (
        <p className="notice small">
          {t(
            'Este Voyen solo se abre desde tu red. Quien esté fuera no podrá ver el enlace; ahí también se puede descargar como archivo.',
            'This Voyen only opens from your network. People outside cannot open the link; it can also be downloaded there as a file.',
          )}
        </p>
      )}
      {mine.map(s => (
        <ShareLink key={s.id} s={s} gone={q.refetch} />
      ))}
      <form
        onSubmit={e => {
          const f = e.currentTarget,
            d = formData(e)
          act(async () => {
            await api('/shares', 'POST', {
              kind,
              ref: id,
              name: !!d.name,
              ratings: !!d.ratings,
              message: d.message,
              days: +d.days || null,
            })
            await q.refetch()
            f.reset()
            document.querySelector('dialog')?.scrollTo({ top: 0 })
          })
        }}
      >
        {!!mine.length && <h3>{t('Otro enlace', 'Another link')}</h3>}
        <Field label={t('Mensaje, opcional', 'Message, optional')}>
          <input className="input" name="message" maxLength={500} />
        </Field>
        <div className="stack" style={{ gap: 4 }}>
          <label className="tick">
            <input type="checkbox" name="name" defaultChecked />
            {t('Mostrar mi nombre', 'Show my name')}
          </label>
          <label className="tick">
            <input type="checkbox" name="ratings" defaultChecked />
            {t('Mostrar mis calificaciones', 'Show my ratings')}
          </label>
        </div>
        <Select
          label={t('Disponible', 'Available')}
          name="days"
          options={[
            ['', t('Hasta que lo quite', 'Until I remove it')],
            ['7', t('Una semana', 'One week')],
            ['30', t('Un mes', 'One month')],
          ]}
        />
        <FormActions close={close} submit={t('Crear enlace', 'Create link')} busy={busy} />
      </form>
    </Modal>
  )
}
/** Todos los enlaces vivos, para saber qué está a la vista. */
export function SharesSection() {
  const q = useShares()
  if (!q.data?.length) return null
  return (
    <section>
      <h2>{t('Lo que compartes', 'What you share')}</h2>
      {q.data.map(s => (
        <div key={s.id} className="stack" style={{ gap: 8 }}>
          <h3>{s.kind === 'year' ? t(`Tu ${s.title}`, `Your ${s.title}`) : s.title}</h3>
          <ShareLink s={s} gone={q.refetch} />
        </div>
      ))}
    </section>
  )
}
