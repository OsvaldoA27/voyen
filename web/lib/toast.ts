import { useSyncExternalStore } from 'react'
import { undo } from './actions.ts'

// ---------- Avisos ----------
type Toast = { id: number; text: string; undo?: () => void; error?: boolean }
let toasts: Toast[] = []
const subs = new Set<() => void>(),
  emit = () => subs.forEach(f => f())
export function toast(text: string, undo?: () => void, error = false) {
  const id = Date.now() + Math.random()
  toasts = [...toasts.slice(-2), { id, text, undo, error }]
  emit()
  setTimeout(() => dismiss(id), undo || error ? 8000 : 3500)
}
export const dismiss = (id: number) => {
  toasts = toasts.filter(x => x.id !== id)
  emit()
}
export const useToasts = () =>
  useSyncExternalStore(
    f => (
      subs.add(f),
      () => {
        subs.delete(f)
      }
    ),
    () => toasts,
  )
