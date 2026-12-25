import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

const SESSION_SYNC_CHANNEL = 'electromen-session-sync'

function getIsStandalone(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  )
}

export function buildSyncedAppUrl(baseUrl: string): string {
  try {
    const parsed = new URL(baseUrl)
    parsed.searchParams.set('source', 'pwa')
    parsed.searchParams.set('install', '1')
    const currentHash = window.location.hash
    if (currentHash && !parsed.hash) {
      parsed.hash = currentHash
    }
    return parsed.toString()
  } catch {
    return baseUrl
  }
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [isInstalled, setIsInstalled] = useState(getIsStandalone)
  const [isIOS, setIsIOS] = useState(false)
  const [isAndroid, setIsAndroid] = useState(false)
  const [hasActiveSession, setHasActiveSession] = useState(false)

  useEffect(() => {
    const ua = window.navigator.userAgent.toLowerCase()
    setIsIOS(/iphone|ipad|ipod/.test(ua))
    setIsAndroid(/android/.test(ua))
    setIsInstalled(getIsStandalone())

    const mediaQuery = window.matchMedia('(display-mode: standalone)')
    const handleModeChange = (event: MediaQueryListEvent) => {
      if (event.matches) setIsInstalled(true)
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault()
      setDeferredPrompt(event as BeforeInstallPromptEvent)
    }

    const handleAppInstalled = () => {
      setIsInstalled(true)
      setDeferredPrompt(null)
    }

    mediaQuery.addEventListener?.('change', handleModeChange)
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)

    return () => {
      mediaQuery.removeEventListener?.('change', handleModeChange)
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [])

  // Keep Supabase session synchronized across browser tab & installed standalone PWA window.
  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let isMounted = true
    const channel =
      typeof BroadcastChannel !== 'undefined'
        ? new BroadcastChannel(SESSION_SYNC_CHANNEL)
        : null

    void client.auth.getSession().then(({ data }) => {
      if (isMounted) setHasActiveSession(Boolean(data.session))
    })

    const { data: authListener } = client.auth.onAuthStateChange((event, session) => {
      if (isMounted) setHasActiveSession(Boolean(session))
      if (channel && (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'TOKEN_REFRESHED')) {
        channel.postMessage({ type: event, updatedAt: Date.now() })
      }
    })

    const handleStorage = (event: StorageEvent) => {
      if (event.key === 'electromen-site-auth-v1') {
        void client.auth.getSession().then(({ data }) => {
          if (isMounted) setHasActiveSession(Boolean(data.session))
        })
      }
    }

    if (channel) {
      channel.onmessage = () => {
        void client.auth.getSession().then(({ data }) => {
          if (isMounted) setHasActiveSession(Boolean(data.session))
        })
      }
    }

    window.addEventListener('storage', handleStorage)

    return () => {
      isMounted = false
      window.removeEventListener('storage', handleStorage)
      authListener.subscription.unsubscribe()
      channel?.close()
    }
  }, [])

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable'
    const promptEvent = deferredPrompt
    setDeferredPrompt(null)
    try {
      await promptEvent.prompt()
      const { outcome } = await promptEvent.userChoice
      if (outcome === 'accepted') {
        setIsInstalled(true)
      }
      return outcome
    } catch {
      return 'unavailable'
    }
  }, [deferredPrompt])

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    isAndroid,
    hasActiveSession,
    install,
  }
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )

  useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  return isOnline
}
