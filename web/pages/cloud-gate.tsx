import { useState } from 'react'
import { Link, useSearchParams } from 'wouter'
import { Brand } from '../components/layout/Brand.tsx'
import { Field, PasswordField } from '../components/ui/fields.tsx'
import { api } from '../lib/api.ts'
import { formData } from '../lib/form.ts'
import { useAct } from '../lib/hooks.ts'
import { getLang, t } from '../lib/i18n.ts'

/** La puerta de la nube: cada cuenta vive en su propia dirección, así que aquí solo se crea o se busca. */
export default function CloudGate({ create }: { create: boolean }) {
  const [sp] = useSearchParams(),
    [busy, act] = useAct(),
    [err, setErr] = useState(''),
    [name, setName] = useState(''),
    [made, setMade] = useState('')
  if (made)
    return (
      <main className="gate">
        <div className="empty">
          <h1>{t('Tu Voyen está listo', 'Your Voyen is ready')}</h1>
          <p className="soft">
            {t(
              `Vive en ${new URL(made).host}. Guarda esa dirección: por ahí entras siempre, con el usuario ${name} y tu contraseña.`,
              `It lives at ${new URL(made).host}. Keep that address: it is where you always sign in, with the username ${name} and your password.`,
            )}
          </p>
          <a className="btn main-action big" href={`${made}/entrar`}>
            {t('Entrar', 'Sign in')}
          </a>
        </div>
      </main>
    )
  return (
    <main className="gate">
      <form
        key={String(create)}
        onSubmit={e => {
          const d = formData(e)
          setErr('')
          if (!create)
            return void (location.href = `${location.protocol}//${encodeURIComponent(name)}.${location.host}/entrar`)
          act(async () => {
            try {
              const r = await api('/cloud/homes', 'POST', {
                ...d,
                tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
                lang: getLang(),
              })
              setMade(r.url)
            } catch (x) {
              setErr((x as Error).message)
            }
          })
        }}
      >
        <h1>
          <Link href="/">
            <Brand />
          </Link>
        </h1>
        <p className="soft">
          {create
            ? t(
                'Elige un nombre. Será tu usuario y la dirección de tu Voyen.',
                'Choose a name. It will be your username and the address of your Voyen.',
              )
            : t('Escribe el nombre de tu cuenta', 'Enter the name of your account')}
        </p>
        {create && (
          <Field label={t('Invitación', 'Invitation')}>
            <input
              className="input"
              name="invite"
              required
              maxLength={60}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              defaultValue={sp.get('invitacion') ?? ''}
            />
          </Field>
        )}
        <Field label={t('Nombre', 'Name')}>
          <input
            className="input"
            name="handle"
            required
            minLength={3}
            maxLength={30}
            pattern="[A-Za-z0-9][A-Za-z0-9\-]*[A-Za-z0-9]"
            title={t('Letras sin acento, números y guiones', 'Unaccented letters, numbers and hyphens')}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={name}
            onChange={e => setName(e.target.value.toLowerCase())}
          />
        </Field>
        <p className="muted small clip">
          {name || t('nombre', 'name')}.{location.host}
        </p>
        {create && (
          <PasswordField
            label={t('Contraseña, 10 caracteres o más', 'Password, 10 characters or more')}
            name="password"
            required
            minLength={10}
            autoComplete="new-password"
          />
        )}
        {create && (
          <p className="muted small">
            {t(
              'Tus datos se guardan en este servidor y no hay correo para recuperar la contraseña. ',
              'Your data is stored on this server and there is no email to recover your password. ',
            )}
            <Link className="link" href="/privacidad">
              {t('Privacidad', 'Privacy')}
            </Link>
          </p>
        )}
        {err && (
          <p className="bad" role="alert">
            {err}
          </p>
        )}
        <button className="btn main-action big" disabled={busy}>
          {create ? t('Crear cuenta', 'Create account') : t('Continuar', 'Continue')}
        </button>
        <Link className="link small" href={create ? '/entrar' : '/crear'}>
          {create
            ? t('Ya tengo una cuenta', 'I already have an account')
            : t('Tengo una invitación', 'I have an invitation')}
        </Link>
      </form>
    </main>
  )
}
