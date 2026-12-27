import { api, refresh } from './api.ts'
import { t } from './i18n.ts'
import { toast } from './toast.ts'

export async function logNext(c: { id: number; title: string }) {
  const r = await api(`/works/${c.id}/next`, 'POST', {})
  navigator.vibrate?.(12)
  refresh()
  toast(t(`Anotado: ${c.title}`, `Logged: ${c.title}`), () => undo(r.id))
}
export const undo = (id: number, together = false) =>
  api(`/events/${id}${together ? '?together=1' : ''}`, 'DELETE').then(
    () => {
      refresh()
      toast(t('Deshecho', 'Undone'))
    },
    e => toast(e.message, undefined, true),
  )
