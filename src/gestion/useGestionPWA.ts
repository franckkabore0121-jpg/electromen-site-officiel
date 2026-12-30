import { useCallback, useEffect, useState } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

export function useGestionPWA() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [isInstalled, setIsInstalled] = useState(false)
  const [isIOS, setIsIOS] = useState(false)
  const [installFeedback, setInstallFeedback] = useState<string | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return

    // Point document manifest & metadata to the dedicated /gestion PWA.
    const previousTitle = document.title
    document.title = 'ELECTRO-MEN Gestion'

    let manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
    const createdManifestLink = !manifestLink
    const previousManifestHref = manifestLink?.getAttribute('href') ?? null
    if (!manifestLink) {
      manifestLink = document.createElement('link')
      manifestLink.rel = 'manifest'
      document.head.appendChild(manifestLink)
    }
    manifestLink.setAttribute('href', '/gestion-manifest.json')

    const appleTitle = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]')
    const previousAppleTitle = appleTitle?.getAttribute('content') ?? null
    appleTitle?.setAttribute('content', 'EM Gestion')

    const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    const previousThemeColor = themeColor?.getAttribute('content') ?? null
    themeColor?.setAttribute('content', '#D4AF37')

    // Register dedicated /gestion service worker scoped strictly to /gestion.
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker
        .register('/gestion-sw.js', { scope: '/gestion' })
        .catch(() => undefined)
    }

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true
    setIsInstalled(standalone)
    setIsIOS(/iphone|ipad|ipod/i.test(window.navigator.userAgent))

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault()
      setDeferredPrompt(event as BeforeInstallPromptEvent)
    }
    const onAppInstalled = () => {
      setIsInstalled(true)
      setDeferredPrompt(null)
      setInstallFeedback('Application installée sur l’écran d’accueil.')
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
    window.addEventListener('appinstalled', onAppInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt)
      window.removeEventListener('appinstalled', onAppInstalled)
      document.title = previousTitle
      if (createdManifestLink) {
        manifestLink?.remove()
      } else if (previousManifestHref) {
        manifestLink?.setAttribute('href', previousManifestHref)
      }
      if (previousAppleTitle) appleTitle?.setAttribute('content', previousAppleTitle)
      if (previousThemeColor) themeColor?.setAttribute('content', previousThemeColor)
    }
  }, [])

  const triggerInstall = useCallback(async (): Promise<'prompted' | 'ios' | 'fallback'> => {
    setInstallFeedback(null)
    if (deferredPrompt) {
      await deferredPrompt.prompt()
      const { outcome } = await deferredPrompt.userChoice
      if (outcome === 'accepted') {
        setIsInstalled(true)
        setDeferredPrompt(null)
      }
      return 'prompted'
    }
    if (isIOS) {
      return 'ios'
    }
    setInstallFeedback(
      'Ouvrez le menu du navigateur puis choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil ».',
    )
    return 'fallback'
  }, [deferredPrompt, isIOS])

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    installFeedback,
    clearInstallFeedback: () => setInstallFeedback(null),
    triggerInstall,
  }
}
