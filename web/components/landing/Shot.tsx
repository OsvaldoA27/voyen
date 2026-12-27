/** Captura real de la app, en el tema de quien mira. Se generan con `npm run shots`. */
export const Shot = (p: { name: string; mode: 'dark' | 'light'; alt: string; width: number; height: number }) => (
  <img
    className="shot"
    src={`/landing/${p.name}-${p.mode}.webp`}
    alt={p.alt}
    width={p.width}
    height={p.height}
    loading="lazy"
    decoding="async"
  />
)
