import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { LockSimple } from '@phosphor-icons/react'
import { Avatar } from '../components/ui/Avatar.tsx'
import { Brand } from '../components/layout/Brand.tsx'
import { Modal } from '../components/ui/Modal.tsx'
import { FormActions, PasswordField } from '../components/ui/fields.tsx'
import { Failed } from '../components/ui/states.tsx'
import type { Profile } from '../../server/routes/profiles.ts'
import { api } from '../lib/api.ts'
import { formData } from '../lib/form.ts'
import { useAct } from '../lib/hooks.ts'
import { t } from '../lib/i18n.ts'
import { fresh, picked } from '../lib/profile.ts'

/** Primera pantalla en un equipo de la casa. */
export default function Who() {
  const q = useQuery<Profile[]>({ queryKey: ['pick'], queryFn: () => api('/profiles/pick') }),
    [ask, setAsk] = useState<Profile | null>(null),
    [err, setErr] = useState(''),
    [busy, act] = useAct()
  const enter = async (p: Profile, secret = '') => {
    await api(`/profiles/${p.id}/enter`, 'POST', { secret })
    picked()
    await fresh(location.pathname + location.search)
  }
  if (q.error)
    return (
      <main className="gate">
        <Failed error={q.error} retry={() => q.refetch()} />
      </main>
    )
  if (!q.data) return null
  return (
    <main className="who">
      <Brand />
      <h1>{t('¿Quién eres?', 'Who is it?')}</h1>
      <ul>
        {q.data.map(p => (
          <li key={p.id}>
            <button
              disabled={busy}
              onClick={() => {
                setErr('')
                p.lock ? setAsk(p) : act(() => enter(p))
              }}
            >
              <Avatar name={p.name} color={p.color} big />
              <span className="row">
                {p.lock && (
                  <LockSimple
                    size={16}
                    aria-label={p.lock === 'pin' ? t('con PIN', 'with PIN') : t('con contraseña', 'with password')}
                  />
                )}
                <span>{p.name}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button
        className="btn quiet"
        disabled={busy}
        onClick={() =>
          act(async () => {
            await api('/profiles/sign-out', 'POST', {})
            await fresh()
          })
        }
      >
        {t('Cerrar sesión en este equipo', 'Sign out of this device')}
      </button>
      {ask && (
        <Modal title={ask.name} close={() => setAsk(null)}>
          <form
            onSubmit={e => {
              const f = e.currentTarget,
                { secret } = formData(e)
              setErr('')
              act(async () => {
                try {
                  await enter(ask, secret)
                } catch (x) {
                  setErr((x as Error).message)
                  f.reset()
                  f.querySelector('input')?.focus()
                }
              })
            }}
          >
            <PasswordField
              label={ask.lock === 'pin' ? 'PIN' : t('Contraseña', 'Password')}
              name="secret"
              required
              autoFocus
              autoComplete="off"
              inputMode={ask.lock === 'pin' ? 'numeric' : undefined}
              maxLength={ask.lock === 'pin' ? 8 : 200}
            />
            {err && (
              <p className="bad" role="alert">
                {err}
              </p>
            )}
            <FormActions close={() => setAsk(null)} submit={t('Entrar', 'Enter')} busy={busy} />
          </form>
        </Modal>
      )}
    </main>
  )
}
