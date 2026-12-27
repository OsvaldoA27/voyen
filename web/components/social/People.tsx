import { Avatar } from '../ui/Avatar.tsx'
import type { Profile } from '../../../server/routes/profiles.ts'

/** Elegir a una o varias personas de la casa. */
export const People = ({
  label,
  people,
  value,
  onChange,
}: {
  label: string
  people: Profile[]
  value: number[]
  onChange: (ids: number[]) => void
}) => (
  <fieldset className="chips">
    <legend className="legend" style={{ marginBottom: 6 }}>
      {label}
    </legend>
    {people.map(p => (
      <button
        type="button"
        key={p.id}
        className="chip person"
        aria-pressed={value.includes(p.id)}
        onClick={() => onChange(value.includes(p.id) ? value.filter(x => x !== p.id) : [...value, p.id])}
      >
        <Avatar name={p.name} color={p.color} />
        {p.name}
      </button>
    ))}
  </fieldset>
)
