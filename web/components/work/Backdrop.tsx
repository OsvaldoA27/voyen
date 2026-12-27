import type { Card } from '../../../server/library/library.ts'

/** Imagen ancha de la obra que se funde con el fondo. Si la fuente no tiene una, usa la portada desenfocada. */
export const Backdrop = ({ c }: { c: Pick<Card, 'backdrop' | 'cover'> }) => {
  const src = c.backdrop ?? c.cover
  return src ? (
    <div className={`backdrop ${c.backdrop ? '' : 'soft-focus'}`} aria-hidden>
      <img key={src} src={src} alt="" onError={e => (e.currentTarget.hidden = true)} />
    </div>
  ) : null
}
