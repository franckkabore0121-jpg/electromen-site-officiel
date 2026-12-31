import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  APP_RELEASE_VERSION,
  DEFAULT_APK_DOWNLOAD_URL,
  MOBILE_INSTALL_APP_URL,
  validateApkDownloadUrl,
} from '../lib/appConfig'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

interface MobileAppButtonProps {
  apkUrl?: string | null
}

const APK_SIZE_LABEL = '~11,6 Mo'

export default function MobileAppButton({ apkUrl }: MobileAppButtonProps) {
  const [open, setOpen] = useState(false)
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [isInstalled, setIsInstalled] = useState(false)
  const [isIOS, setIsIOS] = useState(false)
  const [showIOSGuide, setShowIOSGuide] = useState(false)

  const [pwaBusy, setPwaBusy] = useState(false)
  const [pwaFeedback, setPwaFeedback] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null)

  const [apkBusy, setApkBusy] = useState(false)
  const [apkFeedback, setApkFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const [openingApp, setOpeningApp] = useState(false)

  const resolvedApkUrl = validateApkDownloadUrl(apkUrl) ?? DEFAULT_APK_DOWNLOAD_URL
  const hostedAppUrl = MOBILE_INSTALL_APP_URL

  const handleOpenHostedApp = async (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    setPwaFeedback(null)

    if (!hostedAppUrl || !/^https?:\/\//i.test(hostedAppUrl)) {
      setPwaFeedback({
        type: 'error',
        text: 'URL de l’application hébergée invalide ou indisponible.',
      })
      return
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setPwaFeedback({
        type: 'error',
        text: 'Aucune connexion internet détectée. Impossible d’ouvrir l’application hébergée.',
      })
      return
    }

    setOpeningApp(true)
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 5000)
    try {
      await fetch(hostedAppUrl, {
        method: 'HEAD',
        mode: 'no-cors',
        cache: 'no-store',
        signal: controller.signal,
      })
      const link = document.createElement('a')
      link.href = hostedAppUrl
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      document.body.appendChild(link)
      link.click()
      link.remove()
      setPwaFeedback({
        type: 'success',
        text: 'Application web ELECTRO-MEN ouverte dans un nouvel onglet.',
      })
    } catch {
      setPwaFeedback({
        type: 'error',
        text: 'Application hébergée momentanément inaccessible. Vérifiez votre réseau ou utilisez l’APK Android ci-dessous.',
      })
    } finally {
      window.clearTimeout(timer)
      setOpeningApp(false)
    }
  }

  useEffect(() => {
    if (typeof window === 'undefined') return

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
      setPwaFeedback({
        type: 'success',
        text: 'ELECTRO-MEN est installée sur votre écran d’accueil.',
      })
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
    window.addEventListener('appinstalled', onAppInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt)
      window.removeEventListener('appinstalled', onAppInstalled)
    }
  }, [])

  const handleInstallPwa = async () => {
    setPwaFeedback(null)
    if (isInstalled) {
      setPwaFeedback({
        type: 'success',
        text: 'L’application légère (PWA) est déjà installée sur cet appareil.',
      })
      return
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setPwaFeedback({
        type: 'error',
        text: 'Connexion internet requise pour installer ou ouvrir l’application.',
      })
      return
    }

    setPwaBusy(true)
    try {
      if (deferredPrompt) {
        await deferredPrompt.prompt()
        const { outcome } = await deferredPrompt.userChoice
        if (outcome === 'accepted') {
          setIsInstalled(true)
          setDeferredPrompt(null)
          setPwaFeedback({
            type: 'success',
            text: 'Installation légère lancée — les données se synchronisent automatiquement.',
          })
        } else {
          setPwaFeedback({
            type: 'info',
            text: 'Installation annulée. Vous pouvez réessayer à tout moment.',
          })
        }
        return
      }

      if (isIOS) {
        setShowIOSGuide(true)
        setPwaFeedback({
          type: 'info',
          text: 'Suivez les 2 étapes Safari ci-dessous pour ajouter l’application légère.',
        })
        return
      }

      setPwaFeedback({
        type: 'info',
        text: 'Dans le menu du navigateur, touchez « Installer l’application » ou « Ajouter à l’écran d’accueil », ou ouvrez l’application web ci-dessous.',
      })
    } catch {
      setPwaFeedback({
        type: 'error',
        text: 'Impossible de déclencher l’installation automatique. Utilisez le menu du navigateur ou le lien APK de secours.',
      })
    } finally {
      setPwaBusy(false)
    }
  }


  const handleDownloadApk = async (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    setApkFeedback(null)

    if (!resolvedApkUrl || !/^https?:\/\//i.test(resolvedApkUrl)) {
      setApkFeedback({
        type: 'error',
        text: 'Lien APK indisponible. Utilisez l’installation légère (PWA) ci-dessus.',
      })
      return
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setApkFeedback({
        type: 'error',
        text: 'Connexion internet requise pour télécharger l’APK Android.',
      })
      return
    }

    setApkBusy(true)
    try {
      // Trigger direct navigation to the real GitHub Release asset (avoids CORS failures on binary HEAD checks).
      const link = document.createElement('a')
      link.href = resolvedApkUrl
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.download = 'ELECTRO-MEN.apk'
      document.body.appendChild(link)
      link.click()
      link.remove()

      setApkFeedback({
        type: 'success',
        text: `Téléchargement de ELECTRO-MEN ${APP_RELEASE_VERSION} (${APK_SIZE_LABEL}) lancé depuis GitHub Releases.`,
      })
    } catch {
      setApkFeedback({
        type: 'error',
        text: 'Échec du lancement du téléchargement. Vérifiez votre connexion réseau ou ouvrez l’application web.',
      })
    } finally {
      window.setTimeout(() => setApkBusy(false), 700)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setPwaFeedback(null)
          setApkFeedback(null)
          setOpen(true)
        }}
        className="btn-gold-bright inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-[10px] px-3.5 text-xs font-semibold tracking-tight"
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        Télécharger
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#1C1917]/45 p-3 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="em-download-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false)
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#EAE7DF] bg-white shadow-2xl">
            <div className="h-[3px] w-full bg-gradient-to-r from-[#D4AF37] via-[#C89B2B] to-[#E6BE53]" />

            <div className="flex items-start justify-between gap-3 border-b border-[#F0EDE6] px-5 py-4">
              <div>
                <h2 id="em-download-title" className="text-base font-bold text-[#1C1917]">
                  Installer ELECTRO-MEN
                </h2>
                <p className="mt-0.5 text-xs text-stone-500">
                  Choisissez l’installation légère recommandée ou l’APK Android complet.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fermer"
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#EAE7DF] text-stone-500 transition hover:bg-stone-50 hover:text-[#1C1917]"
              >
                <X size={15} />
              </button>
            </div>

            <div className="space-y-3 p-5">
              {/* Recommended lightweight PWA option */}
              <div className="rounded-2xl border border-[#E6D5A3] bg-[#FCF9F0]/60 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles size={16} className="shrink-0 text-[#C89B2B]" />
                    <h3 className="text-sm font-bold text-[#1C1917]">
                      Application légère (PWA)
                    </h3>
                  </div>
                  <span className="rounded-md border border-[#E6D5A3] bg-white px-2 py-0.5 text-[10.5px] font-semibold text-[#8F6518]">
                    Recommandé · &lt; 1 Mo
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-stone-600">
                  Point d’entrée léger avec mise en cache rapide : vos données se synchronisent à la demande sans téléchargement lourd.
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={pwaBusy}
                    onClick={() => void handleInstallPwa()}
                    className="btn-gold-bright inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold disabled:opacity-60"
                  >
                    {pwaBusy ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : isInstalled ? (
                      <CheckCircle2 size={14} />
                    ) : (
                      <Smartphone size={14} />
                    )}
                    <span>
                      {pwaBusy
                        ? 'Préparation…'
                        : isInstalled
                          ? 'Déjà installée'
                          : 'Installer (léger)'}
                    </span>
                  </button>

                  <a
                    href={hostedAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(event) => void handleOpenHostedApp(event)}
                    aria-busy={openingApp}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#EAE7DF] bg-white px-3 text-xs font-semibold text-[#1C1917] transition hover:border-[#C89B2B] hover:text-[#8F6518]"
                  >
                    {openingApp ? (
                      <Loader2 size={13} className="animate-spin text-[#C89B2B]" />
                    ) : (
                      <ExternalLink size={13} />
                    )}
                    <span>{openingApp ? 'Vérification…' : 'Ouvrir l’app web'}</span>
                  </a>
                </div>

                {showIOSGuide && (
                  <p className="mt-2.5 rounded-lg border border-[#E6D5A3] bg-white px-3 py-2 text-[11.5px] leading-relaxed text-stone-700">
                    1. Touchez <strong>Partager</strong> dans Safari.
                    <br />
                    2. Touchez <strong>Sur l’écran d’accueil</strong> pour installer ELECTRO-MEN.
                  </p>
                )}

                {pwaFeedback && (
                  <p
                    role="status"
                    className={`mt-2.5 flex items-start gap-1.5 text-[11.5px] leading-snug ${
                      pwaFeedback.type === 'error'
                        ? 'text-rose-700'
                        : pwaFeedback.type === 'success'
                          ? 'text-emerald-700'
                          : 'text-[#8F6518]'
                    }`}
                  >
                    {pwaFeedback.type === 'error' ? (
                      <AlertCircle size={13} className="mt-0.5 shrink-0" />
                    ) : (
                      <CheckCircle2 size={13} className="mt-0.5 shrink-0" />
                    )}
                    <span>{pwaFeedback.text}</span>
                  </p>
                )}
              </div>

              {/* Fallback full Android APK option */}
              <div className="rounded-2xl border border-[#EAE7DF] bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Download size={15} className="shrink-0 text-stone-500" />
                    <h3 className="text-xs font-bold text-[#1C1917]">
                      Téléchargement complet Android (APK)
                    </h3>
                  </div>
                  <span className="font-mono text-[10.5px] font-semibold text-stone-500">
                    {APP_RELEASE_VERSION} · {APK_SIZE_LABEL}
                  </span>
                </div>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-stone-500">
                  Secours uniquement si vous préférez un fichier Android autonome complet ({APK_SIZE_LABEL}), hébergé sur la release officielle GitHub.
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <a
                    href={resolvedApkUrl}
                    download="ELECTRO-MEN.apk"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(event) => void handleDownloadApk(event)}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#F3D06B] bg-white px-3.5 text-xs font-semibold text-[#8F6518] transition hover:border-[#C89B2B] hover:bg-[#FAF7EE]"
                  >
                    {apkBusy ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Download size={13} />
                    )}
                    <span>{apkBusy ? 'Téléchargement…' : `Télécharger l’APK (${APK_SIZE_LABEL})`}</span>
                  </a>
                </div>

                {apkFeedback && (
                  <p
                    role="status"
                    className={`mt-2.5 flex items-start gap-1.5 text-[11.5px] leading-snug ${
                      apkFeedback.type === 'error' ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {apkFeedback.type === 'error' ? (
                      <AlertCircle size={13} className="mt-0.5 shrink-0" />
                    ) : (
                      <CheckCircle2 size={13} className="mt-0.5 shrink-0" />
                    )}
                    <span>{apkFeedback.text}</span>
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
