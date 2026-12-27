import type { AnchorHTMLAttributes } from 'react'

/** Enlace que sale de Voyen: pestaña nueva y sin decirle al destino de dónde vienes. */
export const External = ({ className = 'link', ...a }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
  <a {...a} className={className} target="_blank" rel="noreferrer" />
)
