import { Link } from 'wouter'
import { t } from '../../lib/i18n.ts'
import { Brand } from './Brand.tsx'
import { RepoLink } from './RepoLink.tsx'
import { ThemeToggle } from './ThemeToggle.tsx'

export const SiteHeader = ({ signedIn, setup }: { signedIn: boolean; setup: boolean }) => (
  <header className="site-header">
    <Link href="/">
      <Brand />
    </Link>
    {!signedIn && (
      <nav aria-label={t('Secciones', 'Sections')}>
        <a href="/#recorrido">{t('Recorrido', 'Tour')}</a>
        <a href="/#como">{t('Cómo se anota', 'How it logs')}</a>
        <a href="/#instalar">{t('Instalar', 'Install')}</a>
      </nav>
    )}
    <div className="row">
      {/* Con sesión manda el tema de la cuenta, que se cambia en Ajustes. */}
      {!signedIn && <ThemeToggle />}
      <RepoLink />
      <Link className="btn" href="/entrar">
        {signedIn ? t('Inicio', 'Home') : setup ? t('Crear cuenta', 'Create account') : t('Entrar', 'Sign in')}
      </Link>
    </div>
  </header>
)
