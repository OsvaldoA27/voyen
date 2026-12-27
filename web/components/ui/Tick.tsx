import { useEffect, useState } from 'react'
import { useAct } from '../../lib/hooks.ts'

/** Casilla que guarda al tocarla. Cambia al instante y regresa si el servidor no lo acepta. */
export function Tick({
  label,
  checked,
  save,
}: {
  label: string
  checked: boolean
  save: (on: boolean) => Promise<unknown>
}) {
  const [on, setOn] = useState(checked),
    [busy, act] = useAct()
  useEffect(() => setOn(checked), [checked])
  return (
    <label className="tick">
      <input
        type="checkbox"
        checked={on}
        aria-disabled={busy}
        onChange={async e => {
          if (busy) return
          const next = e.target.checked
          setOn(next)
          if (!(await act(() => save(next)))) setOn(!next)
        }}
      />
      {label}
    </label>
  )
}
