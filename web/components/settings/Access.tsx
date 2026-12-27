import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Scope } from '../../../server/core/auth.ts'
import { Confirm } from '../ui/Modal.tsx'
import { Field } from '../ui/fields.tsx'
import { api } from '../../lib/api.ts'
import { dateOf } from '../../lib/format.ts'
import { useAct } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'
import { formData } from '../../lib/form.ts'

type Token = { id: number; name: string; scope: Scope; createdAt: string; lastUsedAt: string | null }

/** Crear, ver y revocar accesos. Lo usan los programas propios y los asistentes de IA. */
export function Access({
  ai,
  placeholder,
  children,
  show,
}: {
  ai?: boolean
  placeholder: string
  children?: ReactNode
  show: (token: string) => ReactNode
}) {
  const q = useQuery<Token[]>({ queryKey: ['tokens'], queryFn: () => api('/tokens') }),
    [fresh, setFresh] = useState<{ token: string; name: string } | null>(null),
    [busy, act] = useAct(),
    [del, setDel] = useState<number | null>(null),
    mine = q.data?.filter(k => (k.scope !== 'app') === !!ai) ?? []
  return (
    <>
      <form
        className="fields"
        style={{ alignItems: 'end' }}
        onSubmit={e => {
          const f = e.currentTarget,
            d = formData(e)
          act(async () => {
            const r = await api('/tokens', 'POST', d)
            setFresh({ token: r.token, name: d.name })
            f.reset()
            q.refetch()
          })
        }}
      >
        <Field label={t('Nombre', 'Name')}>
          <input className="input" name="name" required maxLength={60} placeholder={placeholder} />
        </Field>
        {children}
        <button className="btn" disabled={busy}>
          {t('Crear acceso', 'Create access')}
        </button>
      </form>
      {fresh && (
        <div className="panel" role="status">
          <p>
            <b>{fresh.name}</b>. {t('Cópialo ahora: no se vuelve a mostrar.', 'Copy it now: it is not shown again.')}
          </p>
          {show(fresh.token)}
        </div>
      )}
      {!!mine.length && (
        <table>
          <tbody>
            {mine.map(k => (
              <tr key={k.id}>
                <td>
                  {k.name}
                  <div className="muted small">
                    {[
                      k.scope === 'ai-read' && t('Solo lee', 'Read only'),
                      k.scope === 'ai-write' && t('Lee y registra', 'Reads and logs'),
                      k.lastUsedAt
                        ? t(`Usado: ${dateOf(k.lastUsedAt)}`, `Used: ${dateOf(k.lastUsedAt)}`)
                        : t('Sin usar', 'Not used'),
                    ]
                      .filter(Boolean)
                      .join('. ')}
                  </div>
                </td>
                <td className="r">
                  <button
                    className="btn quiet small"
                    aria-label={t(`Revocar ${k.name}`, `Revoke ${k.name}`)}
                    onClick={() => setDel(k.id)}
                  >
                    {t('Revocar', 'Revoke')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {del && (
        <Confirm
          title={t('¿Revocar este acceso?', 'Revoke this access?')}
          text={t('Lo que lo use dejará de funcionar.', 'Anything using it will stop working.')}
          action={t('Revocar', 'Revoke')}
          close={() => setDel(null)}
          run={async () => {
            await api(`/tokens/${del}`, 'DELETE')
            q.refetch()
          }}
        />
      )}
    </>
  )
}
