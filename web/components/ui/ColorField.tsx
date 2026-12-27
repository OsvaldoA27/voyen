import { t } from '../../lib/i18n.ts'
import { COLORS } from './Avatar.tsx'

const names = () => [
  t('Rosa', 'Pink'),
  t('Azul', 'Blue'),
  t('Turquesa', 'Teal'),
  t('Verde', 'Green'),
  t('Ocre', 'Ochre'),
  t('Rojo', 'Red'),
  t('Morado', 'Purple'),
  t('Gris', 'Gray'),
]
export const ColorField = ({ value }: { value: number }) => (
  <fieldset className="colors">
    <legend className="legend">{t('Color', 'Color')}</legend>
    {Array.from({ length: COLORS }, (_, i) => (
      <input
        key={i}
        type="radio"
        name="color"
        value={i}
        defaultChecked={i === value % COLORS}
        aria-label={names()[i]}
        style={{ background: `var(--p${i})` }}
      />
    ))}
  </fieldset>
)
