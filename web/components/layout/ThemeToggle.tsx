import { Moon, Sun } from '@phosphor-icons/react'
import { t } from '../../lib/i18n.ts'
import { changePrefs, isDark, usePrefs } from '../../lib/prefs.ts'

/** Cambio de un toque. Volver a "Automático" está en el selector del pie. */
export function ThemeToggle() {
  const dark = isDark(usePrefs().theme),
    label = dark
      ? t('Cambiar a tema claro', 'Switch to light theme')
      : t('Cambiar a tema oscuro', 'Switch to dark theme')
  return (
    <button
      className="btn icon quiet"
      aria-label={label}
      title={label}
      onClick={() => changePrefs({ theme: dark ? 'light' : 'dark' })}
    >
      {dark ? <Sun size={20} /> : <Moon size={20} />}
    </button>
  )
}
