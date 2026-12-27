import './styles/index.css'
import { Suspense, lazy, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { useLocation } from 'wouter'
import { Shell } from './components/layout/Shell.tsx'
import { Toasts } from './components/ui/Toasts.tsx'
import { Guard } from './components/ui/Guard.tsx'
import { Failed } from './components/ui/states.tsx'
import { qc } from './lib/api.ts'
import { useSession } from './lib/session.ts'
import { SignIn } from './pages/sign-in.tsx'

const Landing = lazy(() => import('./pages/landing.tsx'))
const Legal = lazy(() => import('./pages/legal.tsx'))
const Who = lazy(() => import('./pages/who.tsx'))
const Shared = lazy(() => import('./pages/shared.tsx'))
const PublicPage = lazy(() => import('./pages/public.tsx'))
const NoPage = lazy(() => import('./pages/public.tsx').then(m => ({ default: m.NoPage })))
const CloudGate = lazy(() => import('./pages/cloud-gate.tsx'))
const LEGAL = ['/privacidad', '/terminos', '/creditos']

function App() {
  const s = useSession()
  const [path, go] = useLocation()
  useEffect(() => {
    if (s.data?.signedIn && path === '/entrar') go('/', { replace: true })
  }, [s.data?.signedIn, path])
  if (s.error)
    return (
      <main className="gate">
        <Failed error={s.error} retry={() => s.refetch()} />
      </main>
    )
  const { setup, signedIn, home, publicOnly, hosted, front } = s.data ?? {},
    code = /^\/c\/(?:.*-)?([a-f0-9]{24})$/.exec(path)?.[1]
  return (
    <>
      {s.data && (
        <Guard>
          <Suspense fallback={null}>
            {path.startsWith('/c/') ? (
              <Shared code={code ?? 'x'} signedIn={!!signedIn} />
            ) : path.startsWith('/u/') ? (
              <PublicPage handle={path.slice(3).replace(/\/$/, '')} signedIn={!!signedIn} />
            ) : publicOnly ? (
              <NoPage />
            ) : LEGAL.includes(path) ? (
              <Legal path={path} signedIn={!!signedIn} setup={!!setup} />
            ) : signedIn ? (
              <Shell />
            ) : home ? (
              <Who />
            ) : front && path !== '/' ? (
              <CloudGate create={path === '/crear'} />
            ) : path === '/' && (front || !hosted) ? (
              <Landing setup={!!setup} hosted={!!front} />
            ) : (
              <SignIn setup={!!setup} />
            )}
          </Suspense>
        </Guard>
      )}
      <Toasts />
    </>
  )
}
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={qc}>
    <App />
  </QueryClientProvider>,
)
if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('/sw.js')

// Tras actualizar Voyen, una pestaña abierta pide archivos que ya no existen: se recarga una vez con la versión nueva.
addEventListener('vite:preloadError', () => {
  if (Date.now() - Number(sessionStorage.reloaded ?? 0) < 10_000) return
  sessionStorage.reloaded = String(Date.now())
  location.reload()
})
