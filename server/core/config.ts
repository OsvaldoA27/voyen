import type { DB } from './db.ts'
import { identity } from './net.ts'

// Ajustes de la instalación, no de la persona. Se cambian en la interfaz; una variable de entorno manda si existe,
// para quien despliega con archivos. PORT, HOST y DATA_DIR quedan fuera: hacen falta antes de abrir la base.
const ENV = { contact: 'CONTACT', sourceUrl: 'SOURCE_URL', trustProxy: 'TRUST_PROXY', publicUrl: 'PUBLIC_URL' } as const
/** Código del proyecto. La AGPL pide ofrecerlo; quien publique una versión modificada pone aquí la suya desde Ajustes. */
const REPO = 'https://github.com/OsvaldoA27/voyen'
export type ConfigKey = keyof typeof ENV
const KEYS = Object.keys(ENV) as ConfigKey[]
const fixed = (k: ConfigKey) => process.env[ENV[k]] || undefined

export function config(db: DB) {
  const saved = Object.fromEntries(db.all('select key,value from config').map(r => [r.key, r.value as string])),
    v = (k: ConfigKey) => fixed(k) ?? saved[k] ?? ''
  return {
    contact: v('contact'),
    sourceUrl: /^https?:\/\//.test(v('sourceUrl')) ? v('sourceUrl').replace(/\/+$/, '') : REPO,
    trustProxy: v('trustProxy') === '1',
    /** Dirección con la que otros llegan, si no es la misma con la que lo abres tú. Con ella se arman los enlaces. */
    publicUrl: /^https?:\/\//.test(v('publicUrl')) ? v('publicUrl').replace(/\/+$/, '') : '',
    /** Los que fija el entorno: la interfaz los muestra, pero no los cambia. */
    locked: KEYS.filter(fixed),
  }
}
export function saveConfig(
  db: DB,
  c: { contact?: string; sourceUrl?: string; trustProxy?: boolean; publicUrl?: string },
) {
  db.tx(() => {
    for (const k of KEYS) {
      const v = c[k]
      if (v === undefined || fixed(k)) continue
      db.run('insert or replace into config values(?,?)', k, typeof v === 'boolean' ? (v ? '1' : '0') : v)
    }
  })
  applyConfig(db)
}
export const applyConfig = (db: DB) => void (identity.contact = config(db).contact)

const settingsOf = (db: DB, userId: number) =>
  JSON.parse(db.get('select settings from users where id=?', userId)?.settings ?? '{}') as Record<string, any>

export const tzOf = (db: DB, userId: number) => settingsOf(db, userId).tz || 'UTC'
