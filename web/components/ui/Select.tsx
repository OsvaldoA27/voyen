import type { SelectHTMLAttributes } from 'react'
import { Field } from './fields.tsx'
import { t } from '../../lib/i18n.ts'
import { kindName } from '../../lib/kinds.ts'
import { STATUS, statusName } from '../../lib/progress.ts'
import type { Me } from '../../lib/types.ts'

export type Option = string | readonly [value: string, label: string]
type Props = {
  label: string
  /** La etiqueta solo la oye un lector de pantalla: el contexto ya la dice. */
  bare?: boolean
  options: readonly Option[]
  onPick?: (value: string) => void
} & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'>

/**
 * Única lista desplegable de la app. Es un `select` real: teclado, lector de pantalla y, en el teléfono,
 * el selector del sistema. En escritorio el CSS le da el aspecto de Voyen donde el navegador lo permite.
 */
export function Select({ label, bare, options, onPick, ...rest }: Props) {
  const box = (
    <select {...rest} className="input select" onChange={onPick && (e => onPick(e.target.value))}>
      {options.map(o => {
        const [v, text] = typeof o === 'string' ? [o, o] : o
        return (
          <option key={v} value={v}>
            {text}
          </option>
        )
      })}
    </select>
  )
  return bare ? (
    <label className="bare">
      <span className="sr">{label}</span>
      {box}
    </label>
  ) : (
    <Field label={label}>{box}</Field>
  )
}

export const statusOptions = (): Option[] => STATUS.map(s => [s, statusName(s)])
export const KindSelect = ({ me, value }: { me?: Me; value: string }) => (
  <Select
    label={t('Tipo', 'Type')}
    name="kind"
    defaultValue={value}
    options={me?.kinds.map(k => [k.slug, kindName(k.slug)] as const) ?? []}
  />
)
export const ThemeSelect = ({ value, onPick }: { value: string; onPick: (v: string) => void }) => (
  <Select
    label={t('Tema', 'Theme')}
    value={value}
    onPick={onPick}
    options={[
      ['auto', t('Automático', 'Automatic')],
      ['light', t('Claro', 'Light')],
      ['dark', t('Oscuro', 'Dark')],
    ]}
  />
)
export const LangSelect = ({ value, onPick }: { value: string; onPick: (v: 'es' | 'en') => void }) => (
  <Select
    label={t('Idioma', 'Language')}
    value={value}
    onPick={v => onPick(v as 'es' | 'en')}
    options={[
      ['es', 'Español'],
      ['en', 'English'],
    ]}
  />
)
