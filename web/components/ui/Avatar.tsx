export const COLORS = 8
/** Un separador de libro con la inicial: la misma forma del logo, en el color de cada quien. */
export const Avatar = ({ name, color, big }: { name: string; color: number; big?: boolean }) => (
  <span className={`avatar ${big ? 'big' : ''}`} style={{ background: `var(--p${color % COLORS})` }} aria-hidden>
    {[...name.trim()][0]?.toUpperCase()}
  </span>
)
