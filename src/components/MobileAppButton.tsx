import { CheckCircle2, Download, ExternalLink, Smartphone, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { usePWAInstall } from '../hooks/usePWAInstall'
import { APK_DOWNLOAD_URL, MOBILE_INSTALL_APP_URL } from '../lib/appConfig'

interface MobileAppButtonProps {
  downloadUrl?: string | null
}

function getValidHttpUrl(value?: string | null): string | null {
  const trimmed = value?.trim()
  if (!trimmed || trimmed.toLowerCase() === 'pending') return null
  try {
    const parsed = new URL(trimmed, window.location.origin)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    return parsed.href
  } catch {
    return null
  }
}

function triggerDirectDownload(url: string): void {
  const link = document.createElement('a')
  link.href = url
  link.rel = 'noopener noreferrer'
  link.target = '_blank'
  if (/\.apk(\?|#|$)/i.test(url)) {
    link.setAttribute('download', '')
  }
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  link.remove()
}

export default function MobileAppButton({ downloadUrl }: MobileAppButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall()
  const [helpOpen, setHelpOpen] = useState(false)

  useEffect(() => {
    if (!helpOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setHelpOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [helpOpen])

  const resolvedDownloadUrl =
    typeof window !== 'undefined' ? getValidHttpUrl(downloadUrl ?? APK_DOWNLOAD_URL) : null

  const externalAppUrl =
    typeof window !== 'undefined' &&
    !MOBILE_INSTALL_APP_URL.startsWith(window.location.origin)
      ? MOBILE_INSTALL_APP_URL
      : null

  const handleInstallClick = async () => {
    // 1. Direct download when a valid URL prop or VITE_APK_DOWNLOAD_URL is configured.
    if (resolvedDownloadUrl) {
      triggerDirectDownload(resolvedDownloadUrl)
      return
    }

    // 2. Native PWA install prompt when captured from beforeinstallprompt.
    if (isInstallable) {
      const outcome = await install()
      if (outcome === 'accepted' || outcome === 'dismissed') {
        return
      }
    }

    // 3. Explicit fallback modal (never a silent no-op, never a banner under Catalogue, no form).
    setHelpOpen(true)
  }

  const helpTitle = isInstalled
    ? 'Application déjà installée'
    : 'Installer ELECTRO-MEN'

  const helpSteps = isInstalled
    ? ['L’application est déjà présente sur cet appareil et s’ouvre en mode plein écran.']
    : isIOS
      ? [
          'Appuyez sur l’icône Partager en bas de Safari.',
          'Sélectionnez « Sur l’écran d’accueil » puis validez.',
        ]
      : isAndroid
        ? [
            'Ouvrez le menu du navigateur (⋮) en haut à droite.',
            'Choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil ».',
          ]
        : [
            'Cliquez sur l’icône d’installation dans la barre d’adresse du navigateur.',
            'Confirmez l’installation pour accéder à ELECTRO-MEN en un clic.',
          ]

  return (
    <>
      {isInstalled && !resolvedDownloadUrl ? (
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          className="btn-gold-outline inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 text-xs font-semibold text-[#7A6126] sm:px-3.5"
        >
          <CheckCircle2 size={14} strokeWidth={2.1} className="shrink-0 text-emerald-700" />
          <span>Application installée</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          className="btn-gold-bright inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 text-xs font-semibold tracking-tight sm:px-3.5"
        >
          <Download size={14} strokeWidth={2.1} className="shrink-0" />
          <span className="hidden sm:inline">Télécharger l’application</span>
          <span className="sm:hidden">Télécharger</span>
        </button>
      )}

      {helpOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-[#1C1917]/35 p-4 backdrop-blur-[2px] sm:items-center"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setHelpOpen(false)
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="em-install-help-title"
              className="w-full max-w-sm rounded-[18px] border border-[#E6D5A3] bg-white p-5 text-[#1C1917] shadow-[0_24px_60px_-20px_rgba(28,25,23,0.3)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] border border-[#E6D5A3] bg-[#FCF9F0] text-[#9A741B]">
                    {isInstalled ? (
                      <CheckCircle2 size={18} className="text-emerald-700" />
                    ) : (
                      <Smartphone size={18} />
                    )}
                  </span>
                  <h2 id="em-install-help-title" className="text-[15px] font-bold leading-tight">
                    {helpTitle}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setHelpOpen(false)}
                  aria-label="Fermer l’aide d’installation"
                  className="flex size-8 shrink-0 items-center justify-center rounded-[8px] border border-[#EAE7DF] text-stone-500 transition hover:bg-[#FCF9F0] hover:text-[#1C1917]"
                >
                  <X size={16} />
                </button>
              </div>

              <ol className="mt-4 space-y-2 text-[13px] leading-relaxed text-stone-700">
                {helpSteps.map((step, index) => (
                  <li key={step} className="flex items-start gap-2.5">
                    {!isInstalled && (
                      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-[#FFF6D6] font-mono text-[11px] font-semibold text-[#7A6126]">
                        {index + 1}
                      </span>
                    )}
                    <span>{step}</span>
                  </li>
                ))}
              </ol>

              <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
                {externalAppUrl && !isInstalled && (
                  <a
                    href={externalAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setHelpOpen(false)}
                    className="btn-gold-outline inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3.5 text-xs font-semibold"
                  >
                    <ExternalLink size={13} />
                    Ouvrir l’application
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setHelpOpen(false)}
                  className="btn-gold-bright inline-flex h-9 items-center justify-center rounded-[10px] px-4 text-xs font-semibold"
                >
                  Fermer
                </button>
              </div>
            </section>
          </div>,
          document.body,
        )}
    </>
  )
}
