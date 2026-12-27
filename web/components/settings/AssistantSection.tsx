import { useQuery } from '@tanstack/react-query'
import { Link } from 'wouter'
import type { Change } from '../../../server/assistant/assistant.ts'
import { Access } from './Access.tsx'
import { Code } from '../ui/Code.tsx'
import { External } from '../ui/External.tsx'
import { Select } from '../ui/Select.tsx'
import { api, refresh } from '../../lib/api.ts'
import { dateOf } from '../../lib/format.ts'
import { useAct } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'
import { toast } from '../../lib/toast.ts'

const FIELD: Record<string, () => string> = {
  status: () => t('estado', 'status'),
  rating: () => t('calificación', 'rating'),
  favorite: () => t('favorito', 'favorite'),
  tags: () => t('etiquetas', 'tags'),
  notes: () => t('notas', 'notes'),
  saga: () => 'saga',
  drop_reason: () => t('motivo', 'reason'),
}
const names = (keys: string[]) => keys.map(k => FIELD[k]?.() ?? k).join(', ')

export function AssistantSection() {
  const url = `${location.origin}/api/mcp`
  return (
    <section id="asistente">
      <h2>{t('Conectar un asistente', 'Connect an assistant')}</h2>
      <p className="soft">
        {t(
          'Pregúntale en qué vas, qué ver esta noche o cuántas horas llevas, y pídele que anote por ti. Funciona con cualquier programa compatible con ',
          'Ask where you left off, what to watch tonight or how many hours you have, and let it log for you. Works with any program that supports ',
        )}
        <External href="https://modelcontextprotocol.io">MCP</External>.
      </p>
      <Access
        ai
        placeholder="Claude"
        show={k => (
          <>
            <Code label="Claude Code">
              {`claude mcp add --transport http voyen ${url} --header "Authorization: Bearer ${k}"`}
            </Code>
            <Code label={t('Otros programas', 'Other programs')}>
              {JSON.stringify(
                { mcpServers: { voyen: { type: 'http', url, headers: { Authorization: `Bearer ${k}` } } } },
                null,
                2,
              )}
            </Code>
          </>
        )}
      >
        <Select
          label={t('Permiso', 'Permission')}
          name="scope"
          options={[
            ['ai-read', t('Solo leer', 'Read only')],
            ['ai-write', t('Leer y registrar', 'Read and log')],
          ]}
        />
      </Access>
      <p className="muted small">
        {t(
          'Lo que consulte, notas incluidas, llega al proveedor de ese asistente. Nunca puede borrar tu historial, ver tus claves ni cambiar tus ajustes.',
          'Whatever it reads, notes included, reaches that assistant’s provider. It can never delete your history, see your keys or change your settings.',
        )}
      </p>
    </section>
  )
}

export function AssistantChanges() {
  const q = useQuery<Change[]>({ queryKey: ['ai-changes'], queryFn: () => api('/ai-changes') }),
    [busy, act] = useAct()
  const what = (c: Change) =>
    c.action === 'add'
      ? t('Agregó la obra', 'Added the work')
      : c.action === 'log'
        ? t(`Registró ${c.detail}`, `Logged ${c.detail}`).trim()
        : t(`Cambió ${names(c.detail.split(','))}`, `Changed ${names(c.detail.split(','))}`)
  return (
    <section>
      <h2>{t('Lo que ha cambiado', 'What it has changed')}</h2>
      {q.data?.length ? (
        <table>
          <tbody>
            {q.data.map(c => (
              <tr key={c.id}>
                <td>
                  {c.workId ? (
                    <Link className="link" href={`/obra/${c.workId}`}>
                      {c.title}
                    </Link>
                  ) : (
                    c.title
                  )}
                  <div className="muted small">
                    {what(c)}. {c.who}, {dateOf(c.at)}
                  </div>
                </td>
                <td className="r">
                  {c.undone ? (
                    <span className="muted small">{t('Deshecho', 'Undone')}</span>
                  ) : (
                    <button
                      className="btn quiet small"
                      disabled={busy}
                      aria-label={t(`Deshacer: ${c.title}, ${what(c)}`, `Undo: ${c.title}, ${what(c)}`)}
                      onClick={() =>
                        act(async () => {
                          const r = await api(`/ai-changes/${c.id}/undo`, 'POST', {})
                          refresh()
                          q.refetch()
                          toast(
                            r.kept.length
                              ? t(
                                  `Deshecho. Se conservó lo que cambiaste después: ${names(r.kept)}`,
                                  `Undone. Kept what you changed later: ${names(r.kept)}`,
                                )
                              : t('Deshecho', 'Undone'),
                          )
                        })
                      }
                    >
                      {t('Deshacer', 'Undo')}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="soft">
          {t(
            'Aquí verás cada registro o cambio que haga un asistente, y podrás deshacerlo.',
            'Every entry or change an assistant makes will show here, and you can undo it.',
          )}
        </p>
      )}
    </section>
  )
}
