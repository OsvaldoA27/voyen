/** Grupo de opciones donde solo una está activa: vistas de la biblioteca, apartados de Ajustes. */
export const Chips = <V extends string>({
  label,
  value,
  options,
  onPick,
  guide,
}: {
  label: string
  value: V
  options: readonly (readonly [V, string])[]
  onPick: (v: V) => void
  /** Ancla para las guías. */
  guide?: string
}) => (
  <div className="chips" data-guide={guide} role="group" aria-label={label}>
    {options.map(([k, name]) => (
      <button key={k} className="chip" aria-pressed={value === k} onClick={() => onPick(k)}>
        {name}
      </button>
    ))}
  </div>
)
