import { useState } from 'react'
import { ArrowSquareOut } from '@phosphor-icons/react'
import type { Card } from '../../../server/library/library.ts'
import { External } from '../ui/External.tsx'
import { LogDialog } from './LogDialog.tsx'
import { logNext } from '../../lib/actions.ts'
import { useAct } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'
import { nextLabel } from '../../lib/progress.ts'

/** Botón principal de avance: un toque cuando se puede, formulario cuando hace falta un dato. */
export function Advance({ c, big, compact }: { c: Card; big?: boolean; compact?: boolean }) {
  const [busy, act] = useAct(),
    [open, setOpen] = useState(false),
    p = c.progress
  const form = p.mode === 'position' || p.mode === 'time' || c.kind === 'channel' || (p.mode !== 'once' && !p.next)
  const label = form && p.mode !== 'position' && p.mode !== 'time' ? t('Registrar', 'Log') : nextLabel(c)
  return (
    <>
      <button
        className={`btn ${compact ? '' : 'main-action'} ${big ? 'big' : ''}`}
        disabled={busy}
        aria-label={compact ? `${label}: ${c.title}` : undefined}
        onClick={() => (form ? setOpen(true) : act(() => logNext(c)))}
      >
        {label}
      </button>
      {open && <LogDialog work={c} close={() => setOpen(false)} />}
    </>
  )
}
/** Te lleva a la obra: donde te quedaste o a su página en el servicio donde la ves. */
export const Open = ({ c, big, compact }: { c: Card; big?: boolean; compact?: boolean }) => {
  if (!c.open) return null
  const { name, url } = c.open,
    label = name ? t(`Abrir en ${name}`, `Open in ${name}`) : t('Seguir', 'Resume')
  return (
    <External
      className={`btn ${compact ? 'quiet icon' : ''} ${big ? 'big' : ''}`}
      href={url}
      aria-label={compact ? `${label}: ${c.title}` : undefined}
      title={compact ? label : undefined}
    >
      <ArrowSquareOut size={18} aria-hidden />
      {!compact && label}
    </External>
  )
}
