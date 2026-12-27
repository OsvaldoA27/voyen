import { skipToken, useQuery } from '@tanstack/react-query'
import { Link } from 'wouter'
import { t } from '../lib/i18n.ts'
import { changePrefs, usePrefs } from '../lib/prefs.ts'
import { Brand } from './Brand.tsx'
import { External } from './External.tsx'
import { LangSelect, ThemeSelect } from './Select.tsx'

export function SiteFooter({ signedIn, setup }: { signedIn: boolean; setup: boolean }) {
  const { lang, theme } = usePrefs(),
    source = useQuery<{ source: string | null }>({ queryKey: ['state'], queryFn: skipToken }).data?.source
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
          <a href="/#asistente">{t('Asistente de IA', 'AI assistant')}</a>
          <a href="/#instalar">{t('Instalar', 'Install')}</a>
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
          {source && (
            <External className="" href={source}>
              {t('Código fuente', 'Source code')}
            </External>
          )}
        </nav>
        {!signedIn && (
          <div className="prefs">
            <ThemeSelect value={theme} onPick={v => changePrefs({ theme: v })} />
            <LangSelect value={lang} onPick={v => changePrefs({ lang: v })} />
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
