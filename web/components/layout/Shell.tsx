import { Suspense, lazy } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, Route, Switch, useLocation } from 'wouter'
import {
  Books,
  ChartBar,
  DiceFive,
  ClockCounterClockwise,
  GearSix,
  House,
  MagnifyingGlass,
  MusicNotes,
  SignOut,
  Signpost,
  Tray,
  UserCircle,
  Users,
  UsersThree,
} from '@phosphor-icons/react'
import { Avatar } from '../ui/Avatar.tsx'
import { Brand } from './Brand.tsx'
import { Guard } from '../ui/Guard.tsx'
import { Menu } from '../ui/Menu.tsx'
import { Failed } from '../ui/states.tsx'
import { api } from '../../lib/api.ts'
import { openGuide, useGuides } from '../../lib/guides.ts'
import { useAct } from '../../lib/hooks.ts'
import { t } from '../../lib/i18n.ts'
import { useAccount, useSession } from '../../lib/session.ts'
import { signOut, switchProfile } from '../../lib/profile.ts'
import { type Me } from '../../lib/types.ts'
import { Diary } from '../../pages/diary.tsx'
import { Home } from '../../pages/home.tsx'
import { Inbox } from '../../pages/inbox.tsx'
import { Library } from '../../pages/library.tsx'
import { Search } from '../../pages/search.tsx'
import { Work } from '../../pages/work.tsx'

const Numbers = lazy(() => import('../../pages/numbers.tsx')),
  Settings = lazy(() => import('../../pages/settings.tsx')),
  Tonight = lazy(() => import('../../pages/tonight.tsx')),
  ListPage = lazy(() => import('../../pages/list.tsx')),
  Music = lazy(() => import('../../pages/music.tsx')),
  People = lazy(() => import('../../pages/people.tsx')),
  Person = lazy(() => import('../../pages/person.tsx')),
  Receive = lazy(() => import('../../pages/receive.tsx'))

export function Shell() {
  const me = useAccount()
  const home = useQuery<any>({ queryKey: ['home'], queryFn: () => api('/home'), enabled: !!me.data }),
    [path] = useLocation()
  if (me.error)
    return (
      <main className="gate">
        <Failed error={me.error} retry={() => me.refetch()} />
      </main>
    )
  if (!me.data) return null
  const pend = (home.data?.pending ?? 0) + (home.data?.suggested ?? 0),
    family = me.data.profiles > 1
  const nav = [
    ['/', t('Inicio', 'Home'), House],
    ['/buscar', t('Buscar', 'Search'), MagnifyingGlass],
    ['/biblioteca', t('Biblioteca', 'Library'), Books],
    ['/diario', t('Diario', 'Diary'), ClockCounterClockwise],
    ['/numeros', t('Números', 'Stats'), ChartBar],
  ] as const
  const link = ([h, l, I]: readonly [string, string, typeof House]) => (
    <Link
      key={h}
      data-guide={h}
      href={h}
      aria-current={
        (h === '/' ? path === '/' : path.startsWith(h) || (h === '/biblioteca' && /^\/(lista|obra)\//.test(path)))
          ? 'page'
          : undefined
      }
    >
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
            {me.data.music && link(['/musica', t('Música', 'Music'), MusicNotes])}
            {link(['/hoy', family ? t('Qué vemos hoy', 'Tonight') : t('Qué ver hoy', 'Tonight'), DiceFive])}
            {me.data.follows > 0 && link(['/gente', t('Gente', 'People'), Users])}
            {link(['/por-confirmar', t('Por confirmar', 'To confirm'), Tray])}
          </nav>
          <nav className="nav" style={{ marginTop: 'auto' }} aria-label={t('Cuenta', 'Account')}>
            <Account me={me.data} />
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
                data-guide="/por-confirmar"
                className="btn quiet icon"
                aria-label={t(`Por confirmar: ${pend}`, `To confirm: ${pend}`)}
              >
                <Tray size={22} />
                {pend > 0 && <span className="count">{pend}</span>}
              </Link>
              <Link href="/ajustes" className="btn quiet icon" aria-label={t('Ajustes', 'Settings')}>
                <GearSix size={22} />
              </Link>
              <Account me={me.data} small />
            </div>
          </header>
          <main className="main" key={path}>
            <Guard>
              <Suspense fallback={null}>
                <Switch>
                  <Route path="/" component={Home} />
                  <Route path="/buscar" component={Search} />
                  <Route path="/biblioteca" component={Library} />
                  <Route path="/obra/:id">{p => <Work id={+p.id} me={me.data} />}</Route>
                  <Route path="/lista/:id">{p => <ListPage id={+p.id} me={me.data} />}</Route>
                  <Route path="/hoy">
                    <Tonight me={me.data} />
                  </Route>
                  <Route path="/recibir">
                    <Receive />
                  </Route>
                  <Route path="/gente" component={People} />
                  <Route path="/gente/:id">{p => <Person id={+p.id} />}</Route>
                  <Route path="/musica">
                    <Music />
                  </Route>
                  <Route path="/diario" component={Diary} />
                  <Route path="/numeros">
                    <Numbers me={me.data} />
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
            </Guard>
          </main>
        </div>
        <nav className="tabs" aria-label={t('Principal', 'Main')}>
          {nav.map(link)}
        </nav>
      </div>
    </>
  )
}
/** De quién es lo que ves, y la salida. En un equipo de la casa también cambia de perfil. */
function Account({ me, small }: { me: Me; small?: boolean }) {
  const home = useSession().data?.home,
    { here } = useGuides(),
    [, go] = useLocation(),
    [busy, act] = useAct()
  return (
    <Menu
      up={!small}
      guide="cuenta"
      label={t(`Cuenta de ${me.name}`, `${me.name}'s account`)}
      className={small ? 'btn quiet icon' : 'whoami'}
      face={
        <>
          <Avatar name={me.name} color={me.color} />
          {!small && <span className="clip">{me.name}</span>}
        </>
      }
    >
      {home && (
        <button className="btn quiet" disabled={busy} onClick={() => act(switchProfile)}>
          <UsersThree size={20} aria-hidden />
          {t('Cambiar de perfil', 'Switch profile')}
        </button>
      )}
      <Link className="btn quiet" href="/ajustes?ver=perfil">
        <UserCircle size={20} aria-hidden />
        {t('Mi perfil', 'My profile')}
      </Link>
      {me.role !== 'child' && (
        <Link className="btn quiet" href="/gente">
          <Users size={20} aria-hidden />
          {t('Gente que sigues', 'People you follow')}
        </Link>
      )}
      <button
        className="btn quiet"
        onClick={() => {
          if (!here) go('/')
          openGuide(here ?? 'inicio')
        }}
      >
        <Signpost size={20} aria-hidden />
        {t('Ver la guía', 'Show the guide')}
      </button>
      <button className="btn quiet" disabled={busy} onClick={() => act(signOut)}>
        <SignOut size={20} aria-hidden />
        {t('Cerrar sesión', 'Sign out')}
      </button>
    </Menu>
  )
}
