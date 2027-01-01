import {
  CheckCircle2,
  Download,
  ExternalLink,
  Share,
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

export default function MobileAppButton({ apkUrl }: MobileAppButtonProps) {
  const [open, setOpen] = useState(false)
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [isInstalled, setIsInstalled] = useState(false)
  const [isIOS, setIsIOS] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)

  const resolvedApkUrl = validateApkDownloadUrl(apkUrl) ?? DEFAULT_APK_DOWNLOAD_URL
  const hostedWebAppUrl = MOBILE_INSTALL_APP_URL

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
      setFeedback('Application ELECTRO-MEN installée sur votre écran d’accueil.')
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
    window.addEventListener('appinstalled', onAppInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt)
      window.removeEventListener('appinstalled', onAppInstalled)
    }
  }, [])

  const handleInstallPrompt = async () => {
    if (!deferredPrompt) return
    try {
      await deferredPrompt.prompt()
      const { outcome } = await deferredPrompt.userChoice
      if (outcome === 'accepted') {
        setIsInstalled(true)
        setDeferredPrompt(null)
        setFeedback('Installation légère lancée.')
      }
    } catch {
      setFeedback('Ouvrez l’application web (PWA) puis acceptez l’installation proposée par le navigateur.')
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setFeedback(null)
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
                  Application ELECTRO-MEN
                </h2>
                <p className="mt-0.5 text-xs text-stone-500">
                  Téléchargez l’APK Android ({APP_RELEASE_VERSION}) ou ouvrez l’application web (PWA).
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
              {/* Primary direct APK download */}
              <a
                href={resolvedApkUrl}
                download="ELECTRO-MEN.apk"
                rel="noopener noreferrer"
                className="btn-gold-bright inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold"
              >
                <Download size={15} />
                <span>Télécharger ELECTRO-MEN.apk ({APP_RELEASE_VERSION})</span>
              </a>

              {/* Secondary PWA hosted web app link */}
              <div className="flex flex-wrap gap-2">
                <a
                  href={hostedWebAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-[#D4AF37] bg-[#FCF9F0] px-3.5 text-xs font-semibold text-[#8F6518] transition hover:bg-[#F5E9C4]"
                >
                  <ExternalLink size={14} />
                  <span>Ouvrir l’application web (PWA)</span>
                </a>

                {deferredPrompt && !isInstalled && (
                  <button
                    type="button"
                    onClick={() => void handleInstallPrompt()}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#EAE7DF] bg-white px-3.5 text-xs font-semibold text-[#1C1917] transition hover:border-[#C89B2B]"
                  >
                    <Smartphone size={14} />
                    <span>Installer</span>
                  </button>
                )}
              </div>

              {/* Device-specific guidance */}
              <div className="space-y-2 rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] p-3.5 text-xs">
                <div
                  className={`flex items-start gap-2.5 rounded-lg p-2 ${
                    !isIOS ? 'border border-[#E6D5A3] bg-[#FCF9F0]/70' : ''
                  }`}
                >
                  <Sparkles size={14} className="mt-0.5 shrink-0 text-[#C89B2B]" />
                  <div>
                    <p className="font-semibold text-[#1C1917]">
                      Android / PC — Installer l’application (PWA légère)
                    </p>
                    <p className="mt-0.5 text-[11.5px] leading-snug text-stone-600">
                      Ouvrir l’application web et accepter l’installation proposée par le navigateur.
                    </p>
                  </div>
                </div>

                <div
                  className={`flex items-start gap-2.5 rounded-lg p-2 ${
                    isIOS ? 'border border-[#E6D5A3] bg-[#FCF9F0]/70' : ''
                  }`}
                >
                  <Share size={14} className="mt-0.5 shrink-0 text-[#C89B2B]" />
                  <div>
                    <p className="font-semibold text-[#1C1917]">iPhone (iOS)</p>
                    <p className="mt-0.5 text-[11.5px] leading-snug text-stone-600">
                      Partager → Sur l’écran d’accueil
                    </p>
                  </div>
                </div>
              </div>

              {isInstalled && (
                <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-emerald-700">
                  <CheckCircle2 size={14} className="shrink-0" />
                  <span>Application déjà installée sur cet appareil.</span>
                </p>
              )}

              {feedback && (
                <p role="status" className="text-[11.5px] font-medium text-[#8F6518]">
                  {feedback}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
