import { kindPlural } from '../../lib/kinds.ts'
import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { Eye, EyeSlash, MagnifyingGlass } from '@phosphor-icons/react'
import { t } from '../../lib/i18n.ts'

export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="field">
    <span>{label}</span>
    {children}
  </label>
)

/** Contraseña con botón para mostrarla. El botón queda fuera de la etiqueta para no ensuciar su nombre accesible. */
export function PasswordField({
  label,
  ...input
}: { label: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'id'>) {
  const id = useId(),
    [show, setShow] = useState(false),
    I = show ? EyeSlash : Eye
  return (
    <div className="field">
      <label className="legend" htmlFor={id}>
        {label}
      </label>
      <div className="password">
        <input
          {...input}
          id={id}
          className="input"
          type={show ? 'text' : 'password'}
          spellCheck={false}
          autoCapitalize="none"
        />
        <button
          type="button"
          aria-label={show ? t('Ocultar', 'Hide') : t('Mostrar', 'Show')}
          aria-controls={id}
          onClick={() => setShow(!show)}
        >
          <I size={20} aria-hidden />
        </button>
      </div>
    </div>
  )
}
/** Texto libre con sugerencias de lo que ya escribiste antes. */
export function Suggest({
  label,
  options = [],
  ...input
}: { label: string; options?: string[] } & Omit<InputHTMLAttributes<HTMLInputElement>, 'list'>) {
  const id = useId()
  return (
    <Field label={label}>
      <input {...input} className="input" list={id} />
      <datalist id={id}>
        {options.map(o => (
          <option key={o} value={o} />
        ))}
      </datalist>
    </Field>
  )
}
export const SearchBox = ({
  label,
  ...input
}: { label: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) => (
  <label className="searchbox">
    <span className="sr">{label}</span>
    <MagnifyingGlass size={20} aria-hidden />
    <input {...input} className="input" type="search" />
  </label>
)
/** Filtro por tipo de medio. Volver a pulsar el activo lo quita. */
export const KindChips = ({
  kinds = [],
  value,
  onChange,
}: {
  kinds?: string[]
  value: string
  onChange: (kind: string) => void
}) => (
  <div className="chips scroll" role="group" aria-label={t('Tipo', 'Type')}>
    {['', ...kinds].map(k => (
      <button key={k} className="chip" aria-pressed={value === k} onClick={() => onChange(value === k ? '' : k)}>
        {k ? kindPlural(k) : t('Todo', 'All')}
      </button>
    ))}
  </div>
)
export const FormActions = ({ close, submit, busy }: { close: () => void; submit: string; busy: boolean }) => (
  <div className="actions">
    <button type="button" className="btn" onClick={close}>
      {t('Cancelar', 'Cancel')}
    </button>
    <button className="btn main-action" disabled={busy}>
      {submit}
    </button>
  </div>
)
