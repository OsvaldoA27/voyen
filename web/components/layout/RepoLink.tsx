import { GithubLogo, GitBranch } from '@phosphor-icons/react'
import { t } from '../../lib/i18n.ts'
import { useSession } from '../../lib/session.ts'
import { External } from '../ui/External.tsx'

/** Dirección del código de esta instalación. Ya viene en el estado que carga la app. */
export const useSource = () => useSession().data?.source ?? ''

export function RepoLink({ big }: { big?: boolean }) {
  const source = useSource()
  if (!source) return null
  const github = new URL(source).hostname === 'github.com',
    Icon = github ? GithubLogo : GitBranch
  return (
    <External className={`btn repo ${big ? 'big' : ''}`} href={source}>
      <Icon size={20} aria-hidden />
      <span>{github ? 'GitHub' : t('Código', 'Source')}</span>
    </External>
  )
}
