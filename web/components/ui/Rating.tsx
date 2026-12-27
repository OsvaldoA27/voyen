import { Star } from '@phosphor-icons/react'
import { nf } from '../../lib/format.ts'
import { t } from '../../lib/i18n.ts'

/** Calificación de otra persona: solo se lee. */
export const Rating = ({ value, by }: { value: number | null; by?: string | null }) =>
  value == null ? null : (
    <p className="rating num" aria-label={t(`${value} de 5`, `${value} out of 5`)}>
      <Star size={16} weight="fill" aria-hidden />
      {nf(value, 1)}
      {by && <span className="soft"> {t(`según ${by}`, `by ${by}`)}</span>}
    </p>
  )
