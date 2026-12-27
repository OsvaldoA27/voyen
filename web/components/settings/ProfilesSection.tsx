import { useState } from 'react'
import type { Profile } from '../../../server/routes/profiles.ts'
import { Avatar } from '../ui/Avatar.tsx'
import { ColorField } from '../ui/ColorField.tsx'
import { Confirm, Modal } from '../ui/Modal.tsx'
import { Tick } from '../ui/Tick.tsx'
import { Select } from '../ui/Select.tsx'
import { Field, FormActions, PasswordField } from '../ui/fields.tsx'
import { api, qc } from '../../lib/api.ts'
import { formData } from '../../lib/form.ts'
import { useAct } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'
import { picked, useProfiles } from '../../lib/profile.ts'
import { toast } from '../../lib/toast.ts'
import type { Me } from '../../lib/types.ts'

const again = () => Promise.all(['me', 'profiles', 'state'].map(k => qc.invalidateQueries({ queryKey: [k] })))
const roleName = (r: Profile['role']) =>
  ({ admin: t('Administra', 'Manages'), member: t('Persona', 'Person'), child: t('Infantil', 'Child') })[r]

/** Cómo te ve la casa: nombre, color y PIN. */
export function MyProfile({ me }: { me: Me }) {
  const [busy, act] = useAct(),
    [clear, setClear] = useState(false)
  return (
    <section id="perfil">
      <h2>{t('Tu perfil', 'Your profile')}</h2>
      <form
        className="stack"
        onSubmit={e => {
          const f = e.currentTarget,
            d = formData(e)
          act(async () => {
            await api('/me/profile', 'PATCH', {
              name: d.name,
              color: +d.color,
              ...(d.pin ? { pin: d.pin } : clear ? { pin: null } : {}),
            })
            await again()
            const pin = f.elements.namedItem('pin') as HTMLInputElement
            pin.value = ''
            setClear(false)
            toast(t('Perfil guardado', 'Profile saved'))
          })
        }}
      >
        <Field label={t('Nombre', 'Name')}>
          <input className="input" name="name" required maxLength={40} defaultValue={me.name} />
        </Field>
        <ColorField key={me.color} value={me.color} />
        <PasswordField
          label={
            me.hasPin
              ? t('PIN nuevo, de 4 a 8 números', 'New PIN, 4 to 8 digits')
              : t('PIN, de 4 a 8 números, opcional', 'PIN, 4 to 8 digits, optional')
          }
          name="pin"
          inputMode="numeric"
          pattern="[0-9]{4,8}"
          autoComplete="off"
          disabled={clear}
        />
        <p className="muted small">
          {t(
            'Se pide al elegir tu perfil en un equipo de la casa. Evita curiosos, no sustituye a la contraseña.',
            'Asked when picking your profile on a home device. It keeps out the curious, it does not replace the password.',
          )}
        </p>
        {me.hasPin && (
          <label className="tick">
            <input type="checkbox" checked={clear} onChange={e => setClear(e.target.checked)} />
            {t('Quitar el PIN', 'Remove the PIN')}
          </label>
        )}
        <button className="btn" style={{ justifySelf: 'start' }} disabled={busy}>
          {t('Guardar perfil', 'Save profile')}
        </button>
      </form>
    </section>
  )
}

/** Qué dejo ver y hacer a los demás perfiles. */
export function SharingAtHome({ me }: { me: Me }) {
  const set = async (b: object) => {
    await api('/me/settings', 'PATCH', b)
    await again()
  }
  return (
    <section>
      <h2>{t('Con la casa', 'With your household')}</h2>
      <p className="soft">
        {t(
          'Tu historial, notas y calificaciones solo los ves tú. Esto es lo único que se puede compartir.',
          'Only you can see your history, notes and ratings. This is all that can be shared.',
        )}
      </p>
      <Tick
        label={t('Usar mis pendientes en "¿Qué vemos hoy?"', 'Use my list in "What to watch tonight"')}
        checked={me.settings.shareHome === 'planned'}
        save={on => set({ shareHome: on ? 'planned' : 'none' })}
      />
      <Tick
        label={t(
          'Dejar que otros anoten en mi diario lo que vimos juntos',
          'Let others log in my diary what we watched together',
        )}
        checked={me.settings.togetherLog !== false}
        save={on => set({ togetherLog: on })}
      />
    </section>
  )
}

/** Alta, edición y baja de perfiles. Solo la ve quien administra. */
export function Household({ me, home }: { me: Me; home: boolean }) {
  const q = useProfiles(),
    [edit, setEdit] = useState<Profile | 'new' | null>(null),
    [del, setDel] = useState<Profile | null>(null),
    rest = q.data?.filter(p => p.id !== me.id) ?? []
  return (
    <section id="casa">
      <h2>{t('Perfiles de la casa', 'Household profiles')}</h2>
      <p className="soft">
        {t(
          'Cada persona lleva su propio diario, biblioteca y números en este mismo Voyen.',
          'Each person keeps their own diary, library and stats on this same Voyen.',
        )}
      </p>
      {!!rest.length && (
        <ul className="list">
          {rest.map(p => (
            <li key={p.id} className="item">
              <Avatar name={p.name} color={p.color} />
              <div className="grow">
                <h3 className="clip">{p.name}</h3>
                <p className="soft small clip">
                  {[
                    roleName(p.role),
                    p.canSignIn && t(`entra como ${p.username}`, `signs in as ${p.username}`),
                    p.lock === 'pin' && t('con PIN', 'with PIN'),
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </p>
              </div>
              <button
                className="btn quiet small"
                aria-label={t(`Editar ${p.name}`, `Edit ${p.name}`)}
                onClick={() => setEdit(p)}
              >
                {t('Editar', 'Edit')}
              </button>
              <button
                className="btn quiet small"
                aria-label={t(`Borrar ${p.name}`, `Delete ${p.name}`)}
                onClick={() => setDel(p)}
              >
                {t('Borrar', 'Delete')}
              </button>
            </li>
          ))}
        </ul>
      )}
      <button className="btn" style={{ justifySelf: 'start' }} onClick={() => setEdit('new')}>
        {t('Agregar persona', 'Add person')}
      </button>
      {me.profiles > 1 && (
        <>
          <Tick
            label={t('Este es un equipo de la casa', 'This is a home device')}
            checked={home}
            save={async on => {
              await api('/home-device', 'POST', { on })
              picked()
              await again()
              toast(
                on
                  ? t('Aquí se preguntará quién eres al abrir', 'This device will ask who you are when opened')
                  : t('Este equipo ya no pregunta', 'This device no longer asks'),
              )
            }}
          />
          <p className="muted small">
            {t(
              'Al abrir Voyen aquí se elige perfil, sin escribir usuario. Actívalo en la tele o la tableta de la sala, no en un equipo ajeno.',
              'Opening Voyen here lets you pick a profile, with no username. Turn it on for the TV or the living room tablet, not on a device that is not yours.',
            )}
          </p>
        </>
      )}
      {edit && <EditProfile p={edit === 'new' ? null : edit} close={() => setEdit(null)} />}
      {del && (
        <Confirm
          title={t(`¿Borrar el perfil de ${del.name}?`, `Delete the profile of ${del.name}?`)}
          text={t(
            'Se borra todo su historial, sus listas y sus accesos. Antes se guarda una copia en la carpeta de datos.',
            'All of its history, lists and access tokens are deleted. A copy is saved in the data folder first.',
          )}
          action={t('Borrar perfil', 'Delete profile')}
          close={() => setDel(null)}
          run={async () => {
            await api(`/profiles/${del.id}`, 'DELETE')
            await again()
          }}
        />
      )}
    </section>
  )
}
function EditProfile({ p, close }: { p: Profile | null; close: () => void }) {
  const [busy, act] = useAct(),
    [role, setRole] = useState<string>(p?.role ?? 'member'),
    needs = role === 'admin' && !p?.canSignIn
  return (
    <Modal title={p ? t(`Editar ${p.name}`, `Edit ${p.name}`) : t('Agregar persona', 'Add person')} close={close}>
      <form
        onSubmit={e => {
          const d = formData(e)
          act(async () => {
            await api(p ? `/profiles/${p.id}` : '/profiles', p ? 'PATCH' : 'POST', {
              name: d.name,
              color: +d.color,
              role: d.role,
              ...(d.username && d.username !== p?.username && { username: d.username }),
              ...(d.password && { password: d.password }),
              ...(d.pin ? { pin: d.pin } : d.nopin ? { pin: null } : {}),
            })
            await again()
            close()
          })
        }}
      >
        <Field label={t('Nombre', 'Name')}>
          <input className="input" name="name" required maxLength={40} defaultValue={p?.name} autoFocus />
        </Field>
        <ColorField value={p?.color ?? 1} />
        <Select
          label={t('Tipo de perfil', 'Profile type')}
          name="role"
          value={role}
          onPick={setRole}
          options={[
            ['member', t('Persona', 'Person')],
            ['child', t('Infantil', 'Child')],
            ['admin', t('Administra', 'Manages')],
          ]}
        />
        <p className="muted small">
          {role === 'child'
            ? t(
                'Lleva su propio diario. No puede publicar enlaces, crear accesos, exportar ni cambiar el servidor.',
                'Keeps their own diary. Cannot publish links, create tokens, export or change the server.',
              )
            : role === 'admin'
              ? t(
                  'Puede crear y borrar perfiles y cambiar el servidor. Tampoco ve el diario de los demás.',
                  'Can create and delete profiles and change the server. Cannot see other diaries either.',
                )
              : t('Lleva su propio diario y sus conexiones.', 'Keeps their own diary and connections.')}
        </p>
        {role !== 'child' && (
          <div className="fields">
            <Field label={t('Usuario para entrar, opcional', 'Username to sign in, optional')}>
              <input
                className="input"
                name="username"
                minLength={2}
                maxLength={40}
                autoCapitalize="none"
                autoComplete="off"
                defaultValue={p?.canSignIn ? p.username : ''}
              />
            </Field>
            <PasswordField
              label={
                p?.canSignIn
                  ? t('Contraseña nueva, opcional', 'New password, optional')
                  : needs
                    ? t('Contraseña, 10 caracteres o más', 'Password, 10 characters or more')
                    : t('Contraseña, opcional', 'Password, optional')
              }
              name="password"
              minLength={10}
              required={needs}
              autoComplete="new-password"
            />
          </div>
        )}
        {role === 'member' && !p?.canSignIn && (
          <p className="muted small">
            {t(
              'Sin contraseña solo entra desde un equipo de la casa.',
              'Without a password it only opens from a home device.',
            )}
          </p>
        )}
        <PasswordField
          label={t('PIN de 4 a 8 números, opcional', 'PIN, 4 to 8 digits, optional')}
          name="pin"
          inputMode="numeric"
          pattern="[0-9]{4,8}"
          autoComplete="off"
        />
        {p?.lock === 'pin' && (
          <label className="tick">
            <input type="checkbox" name="nopin" value="1" />
            {t('Quitar el PIN que tiene', 'Remove the current PIN')}
          </label>
        )}
        <FormActions close={close} submit={t('Guardar', 'Save')} busy={busy} />
      </form>
    </Modal>
  )
}
