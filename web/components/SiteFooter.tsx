import { Link } from 'wouter'
import { t } from '../lib/i18n.ts'
import { changePrefs, usePrefs } from '../lib/prefs.ts'
import { Brand } from './Brand.tsx'

export function SiteFooter({ signedIn, setup }: { signedIn: boolean; setup: boolean }) {
  const { lang, theme } = usePrefs()
  return (
    <footer className="site-footer">
      <div className="cols">
        <div>
          <Link href="/">
            <Brand />
          </Link>
          <p>
            {t(
              'El registro de todo lo que ves, lees, oyes y juegas.',
              'A log of everything you watch, read, hear and play.',
            )}
          </p>
        </div>
        <nav aria-label={t('Producto', 'Product')}>
          <h2>{t('Producto', 'Product')}</h2>
          <a href="/#pruebalo">{t('Pruébalo', 'Try it')}</a>
          <a href="/#como">{t('Cómo se anota', 'How it logs')}</a>
          <a href="/#preguntas">{t('Preguntas', 'Questions')}</a>
          <Link href="/entrar">
            {signedIn
              ? t('Ir a mi inicio', 'Go to my home')
              : setup
                ? t('Crear cuenta', 'Create account')
                : t('Entrar', 'Sign in')}
          </Link>
        </nav>
        <nav aria-label={t('Legal', 'Legal')}>
          <h2>{t('Legal', 'Legal')}</h2>
          <Link href="/privacidad">{t('Privacidad', 'Privacy')}</Link>
          <Link href="/terminos">{t('Términos de uso', 'Terms of use')}</Link>
          <Link href="/creditos">{t('Créditos y licencias', 'Credits and licenses')}</Link>
        </nav>
        {!signedIn && (
          <div className="prefs">
            <label className="field">
              <span>{t('Tema', 'Theme')}</span>
              <select className="input" value={theme} onChange={e => changePrefs({ theme: e.target.value })}>
                <option value="auto">{t('Como el sistema', 'Match system')}</option>
                <option value="light">{t('Claro', 'Light')}</option>
                <option value="dark">{t('Oscuro', 'Dark')}</option>
              </select>
            </label>
            <label className="field">
              <span>{t('Idioma', 'Language')}</span>
              <select
                className="input"
                value={lang}
                onChange={e => changePrefs({ lang: e.target.value as 'es' | 'en' })}
              >
                <option value="es">Español</option>
                <option value="en">English</option>
              </select>
            </label>
          </div>
        )}
      </div>
      <p className="small">
        © {new Date().getFullYear()} Voyen.{' '}
        {t(
          'Las marcas, títulos y portadas de las obras pertenecen a sus dueños.',
          'Trademarks, titles and covers of the works belong to their owners.',
        )}
      </p>
    </footer>
  )
}
