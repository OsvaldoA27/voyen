import type { FormEvent } from 'react'

/** Evita el envío normal y devuelve los campos como texto. */
export const formData = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault()
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
}
