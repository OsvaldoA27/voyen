import { GithubLogo, GitBranch } from '@phosphor-icons/react'
import { skipToken, useQuery } from '@tanstack/react-query'
import { t } from '../lib/i18n.ts'
import { External } from './External.tsx'

/** Dirección del código de esta instalación. Ya viene en el estado que carga la app. */
export const useSource = () =>
  useQuery<{ source: string | null }>({ queryKey: ['state'], queryFn: skipToken }).data?.source ?? ''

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
