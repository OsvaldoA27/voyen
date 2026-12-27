import { useState, type FormEvent } from 'react'
import { Link } from 'wouter'
import { Brand } from '../components/layout/Brand.tsx'
import { Field, PasswordField } from '../components/ui/fields.tsx'
import { api, qc } from '../lib/api.ts'
import { useAct } from '../lib/hooks.ts'
import { forget } from '../lib/profile.ts'
import { getLang, t } from '../lib/i18n.ts'

export function SignIn({ setup }: { setup: boolean }) {
  const [busy, act] = useAct(),
    [err, setErr] = useState('')
  const go = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const d = Object.fromEntries(new FormData(e.currentTarget))
    setErr('')
    act(async () => {
      try {
        await api(
          setup ? '/setup' : '/login',
          'POST',
          setup
            ? { ...d, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, lang: getLang() }
            : { ...d, keep: d.keep === 'on' },
        )
        await forget()
        await qc.invalidateQueries()
      } catch (x) {
        setErr((x as Error).message)
      }
    })
  }
  return (
    <main className="gate">
      <form onSubmit={go}>
        <h1>
          <Link href="/">
            <Brand />
          </Link>
        </h1>
        <p className="soft">
          {setup
            ? t(
                'Crea tu cuenta. Todo se guarda aquí, y después puedes agregar a tu familia.',
                'Create your account. Everything stays here, and you can add your family later.',
              )
            : t('Entra para ver en qué vas', 'Sign in to see where you left off')}
        </p>
        <Field label={t('Usuario', 'Username')}>
          <input
            className="input"
            name="username"
            required
            minLength={2}
            maxLength={40}
            autoComplete="username"
            autoCapitalize="none"
            autoFocus
          />
        </Field>
        <PasswordField
          label={
            setup
              ? t('Contraseña, 10 caracteres o más', 'Password, 10 characters or more')
              : t('Contraseña', 'Password')
          }
          name="password"
          required
          minLength={setup ? 10 : 1}
          autoComplete={setup ? 'new-password' : 'current-password'}
        />
        {!setup && (
          <label className="tick">
            <input type="checkbox" name="keep" defaultChecked />
            {t('Mantener la sesión iniciada', 'Keep me signed in')}
          </label>
        )}
        {err && (
          <p className="bad" role="alert">
            {err}
          </p>
        )}
        <button className="btn main-action big" disabled={busy}>
          {setup ? t('Crear cuenta', 'Create account') : t('Entrar', 'Sign in')}
        </button>
      </form>
    </main>
  )
}
