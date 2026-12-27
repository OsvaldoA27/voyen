import { Suspense, lazy } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, Route, Switch, useLocation } from 'wouter'
import { Books, ChartBar, ClockCounterClockwise, GearSix, House, MagnifyingGlass, Tray } from '@phosphor-icons/react'
import { Brand } from './Brand.tsx'
import { Failed } from './states.tsx'
import { api } from '../lib/api.ts'
import { setLang, t } from '../lib/i18n.ts'
import { setKinds } from '../lib/kinds.ts'
import { setTheme } from '../lib/theme.ts'
import { type Me } from '../lib/types.ts'
import { Diary } from '../pages/diary.tsx'
import { Home } from '../pages/home.tsx'
import { Inbox } from '../pages/inbox.tsx'
import { Library } from '../pages/library.tsx'
import { Search } from '../pages/search.tsx'
import { Work } from '../pages/work.tsx'

const Numbers = lazy(() => import('../pages/numbers.tsx')),
  Settings = lazy(() => import('../pages/settings.tsx'))

export function Shell() {
  const me = useQuery<Me>({
    queryKey: ['me'],
    queryFn: async () => {
      const m = await api<Me>('/me')
      setKinds(m.kinds)
      setLang(m.settings.lang)
      setTheme(m.settings.theme)
      return m
    },
    staleTime: Infinity,
  })
  const home = useQuery<any>({ queryKey: ['home'], queryFn: () => api('/home'), enabled: !!me.data }),
    [path] = useLocation()
  if (me.error)
    return (
      <main className="gate">
        <Failed error={me.error} retry={() => me.refetch()} />
      </main>
    )
  if (!me.data) return null
  const pend = home.data?.pending ?? 0
  const nav = [
    ['/', t('Inicio', 'Home'), House],
    ['/buscar', t('Buscar', 'Search'), MagnifyingGlass],
    ['/biblioteca', t('Biblioteca', 'Library'), Books],
    ['/diario', t('Diario', 'Diary'), ClockCounterClockwise],
    ['/numeros', t('Números', 'Stats'), ChartBar],
  ] as const
  const link = ([h, l, I]: readonly [string, string, typeof House]) => (
    <Link key={h} href={h} aria-current={(h === '/' ? path === '/' : path.startsWith(h)) ? 'page' : undefined}>
      <I size={20} aria-hidden />
      {l}
      {h === '/por-confirmar' && pend > 0 && <span className="count">{pend}</span>}
    </Link>
  )
  return (
    <>
      <div className="shell">
        <aside className="side">
          <Link href="/">
            <Brand />
          </Link>
          <nav className="nav" aria-label={t('Principal', 'Main')}>
            {nav.map(link)}
            {link(['/por-confirmar', t('Por confirmar', 'To confirm'), Tray])}
          </nav>
          <nav className="nav" style={{ marginTop: 'auto' }} aria-label={t('Cuenta', 'Account')}>
            {link(['/ajustes', t('Ajustes', 'Settings'), GearSix])}
          </nav>
        </aside>
        <div>
          <header className="topbar">
            <Link href="/">
              <Brand />
            </Link>
            <div className="row">
              <Link
                href="/por-confirmar"
                className="btn quiet icon"
                aria-label={t(`Por confirmar: ${pend}`, `To confirm: ${pend}`)}
              >
                <Tray size={22} />
                {pend > 0 && <span className="count">{pend}</span>}
              </Link>
              <Link href="/ajustes" className="btn quiet icon" aria-label={t('Ajustes', 'Settings')}>
                <GearSix size={22} />
              </Link>
            </div>
          </header>
          <main className="main" key={path}>
            <Suspense fallback={null}>
              <Switch>
                <Route path="/" component={Home} />
                <Route path="/buscar" component={Search} />
                <Route path="/biblioteca" component={Library} />
                <Route path="/obra/:id">{p => <Work id={+p.id} />}</Route>
                <Route path="/diario" component={Diary} />
                <Route path="/numeros">
                  <Numbers />
                </Route>
                <Route path="/por-confirmar" component={Inbox} />
                <Route path="/ajustes">
                  <Settings me={me.data} />
                </Route>
                <Route>
                  <div className="empty">
                    <h1>{t('Esta página no existe', 'This page does not exist')}</h1>
                    <Link className="btn" href="/">
                      {t('Ir al inicio', 'Go home')}
                    </Link>
                  </div>
                </Route>
              </Switch>
            </Suspense>
          </main>
        </div>
        <nav className="tabs" aria-label={t('Principal', 'Main')}>
          {nav.map(link)}
        </nav>
      </div>
    </>
  )
}
