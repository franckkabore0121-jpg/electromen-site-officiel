import React, { Suspense, lazy } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import ErrorBoundary from './components/ErrorBoundary'
import './index.css'

const GestionApp = lazy(() => import('./gestion/GestionApp'))
const isGestionRoute =
  typeof window !== 'undefined' &&
  (window.location.pathname === '/gestion' ||
    window.location.pathname.startsWith('/gestion/'))

if (typeof window !== 'undefined') {
  const preventZoom = (event: Event) => {
    event.preventDefault()
  }

  // Block Safari/iOS pinch gestures and multi-touch zoom across touch devices.
  document.addEventListener('gesturestart', preventZoom, { passive: false })
  document.addEventListener('gesturechange', preventZoom, { passive: false })
  document.addEventListener('gestureend', preventZoom, { passive: false })
  document.addEventListener(
    'touchmove',
    (event: TouchEvent) => {
      if (event.touches.length > 1) event.preventDefault()
    },
    { passive: false },
  )

  let lastTouchEnd = 0
  document.addEventListener(
    'touchend',
    (event: TouchEvent) => {
      const now = Date.now()
      if (now - lastTouchEnd <= 280) {
        const target = event.target as HTMLElement | null
        if (!target?.closest('button, a, input, select, textarea, [role="button"]')) {
          event.preventDefault()
        }
      }
      lastTouchEnd = now
    },
    { passive: false },
  )

  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller)
    let reloadedForUpdate = false
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloadedForUpdate) return
      reloadedForUpdate = true
      window.location.reload()
    })
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      {isGestionRoute ? (
        <Suspense
          fallback={
            <div className="flex min-h-screen items-center justify-center bg-[#F7F7F5] text-xs font-medium text-stone-500">
              Chargement de ELECTRO-MEN Gestion…
            </div>
          }
        >
          <GestionApp />
        </Suspense>
      ) : (
        <App />
      )}
    </ErrorBoundary>
  </React.StrictMode>,
)
