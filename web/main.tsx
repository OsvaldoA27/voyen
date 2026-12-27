import './styles.css'
import './site.css'
import { Suspense, lazy, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider, useQuery } from '@tanstack/react-query'
import { useLocation } from 'wouter'
import { Shell } from './components/Shell.tsx'
import { Toasts } from './components/Toasts.tsx'
import { Failed } from './components/states.tsx'
import { api, qc } from './lib/api.ts'
import { SignIn } from './pages/sign-in.tsx'

const Landing = lazy(() => import('./pages/landing.tsx'))
const Legal = lazy(() => import('./pages/legal.tsx'))
const LEGAL = ['/privacidad', '/terminos', '/creditos']

function App() {
  const s = useQuery<{ setup: boolean; signedIn: boolean }>({ queryKey: ['state'], queryFn: () => api('/state') })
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
  const { setup, signedIn } = s.data ?? {}
  return (
    <>
      {s.data && (
        <Suspense fallback={null}>
          {LEGAL.includes(path) ? (
            <Legal path={path} signedIn={!!signedIn} setup={!!setup} />
          ) : signedIn ? (
            <Shell />
          ) : path === '/' ? (
            <Landing setup={!!setup} />
          ) : (
            <SignIn setup={!!setup} />
          )}
        </Suspense>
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
