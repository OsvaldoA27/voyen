import { useQuery } from '@tanstack/react-query'
import { api, qc } from './api.ts'
import type { Profile } from '../../server/routes/profiles.ts'

// Un perfil a la vez por navegador. Al cambiar no debe quedar en pantalla ni guardado nada del anterior.

export const useProfiles = (on = true) =>
  useQuery<Profile[]>({ queryKey: ['profiles'], queryFn: () => api('/profiles'), enabled: on })

/** Borra la copia para usar sin conexión, que es de quien estaba antes. */
export async function forget() {
  const sw = navigator.serviceWorker?.controller
  if (sw)
    await new Promise(done => {
      const { port1, port2 } = new MessageChannel()
      port1.onmessage = done
      sw.postMessage('clear', [port2])
      setTimeout(done, 500)
    })
  else if ('caches' in window) await caches.delete('voyen-data-1').catch(() => {})
}
/** Recarga la app sin rastro del perfil anterior. */
export async function fresh(to = '/') {
  await forget()
  qc.clear()
  location.href = to
}
export async function signOut() {
  await api('/logout', 'POST', {})
  delete sessionStorage.picked
  await fresh()
}
/** Marca que en esta pestaña ya se eligió perfil. */
export const picked = () => (sessionStorage.picked = '1')
export async function switchProfile() {
  await api('/profiles/leave', 'POST', {})
  delete sessionStorage.picked
  await fresh()
}

// En un equipo de la casa, abrir Voyen de nuevo pregunta quién eres. Una segunda pestaña no cuenta como abrirlo de nuevo.
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('voyen') : null
channel?.addEventListener('message', e => {
  if (e.data === '?' && sessionStorage.picked) channel.postMessage('!')
})
export const isFreshOpen = async () => {
  if (sessionStorage.picked) return false
  const other = await new Promise<boolean>(done => {
    channel?.addEventListener('message', e => e.data === '!' && done(true))
    channel?.postMessage('?')
    setTimeout(() => done(false), 200)
  })
  if (other) picked()
  return !other
}
