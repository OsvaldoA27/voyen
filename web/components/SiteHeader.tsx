import { Link } from 'wouter'
import { t } from '../lib/i18n.ts'
import { Brand } from './Brand.tsx'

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
    <Link className="btn" href="/entrar">
      {signedIn ? t('Inicio', 'Home') : setup ? t('Crear cuenta', 'Create account') : t('Entrar', 'Sign in')}
    </Link>
  </header>
)
