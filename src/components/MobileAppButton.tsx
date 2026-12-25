import { CheckCircle2, Download, ExternalLink, Smartphone, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { buildSyncedAppUrl, usePWAInstall } from '../hooks/usePWAInstall'
import { APK_DOWNLOAD_URL, MOBILE_INSTALL_APP_URL } from '../lib/appConfig'

export default function MobileAppButton() {
  const { isInstallable, isInstalled, isIOS, isAndroid, hasActiveSession, install } =
    usePWAInstall()
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!isModalOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsModalOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isModalOpen])

  // Hide the install trigger when already running inside the standalone installed PWA.
  if (isInstalled) {
    return null
  }

  const handleInstallClick = async () => {
    setStatusMessage(null)

    if (APK_DOWNLOAD_URL) {
      const link = document.createElement('a')
      link.href = APK_DOWNLOAD_URL
      link.setAttribute('download', '')
      link.rel = 'noopener noreferrer'
      link.target = '_blank'
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      return
    }

    if (isInstallable) {
      const result = await install()
      if (result === 'accepted') {
        setStatusMessage('ELECTRO-MEN est en cours d’installation sur votre appareil.')
        return
      }
    }

    setIsModalOpen(true)
  }

  const syncedLaunchUrl = buildSyncedAppUrl(MOBILE_INSTALL_APP_URL)

  return (
    <>
      <button
        type="button"
        onClick={() => void handleInstallClick()}
        className="btn-gold-bright inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-[10px] px-3.5 text-xs font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D3A93C] focus-visible:ring-offset-2"
      >
        Télécharger l’application
      </button>

      {statusMessage && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 flex max-w-xs items-center gap-2 rounded-[12px] border border-[#D3A93C] bg-white px-3.5 py-2.5 text-xs font-medium text-[#1A1407] shadow-lg"
        >
          <CheckCircle2 size={15} className="shrink-0 text-[#B8841E]" />
          <span>{statusMessage}</span>
        </div>
      )}

      {isModalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-app-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/20 p-4 backdrop-blur-[3px]"
            onClick={(event) => {
              if (event.target === event.currentTarget) setIsModalOpen(false)
            }}
          >
            <div className="relative w-full max-w-sm rounded-2xl border border-[#EAE7DF] bg-[#FFFFFF] p-5 text-[#1C1917] shadow-[0_24px_60px_-24px_rgba(28,25,23,0.2)] sm:p-6">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Fermer"
                className="btn-gold-outline absolute right-3.5 top-3.5 inline-flex size-8 items-center justify-center rounded-[10px] text-stone-500 hover:text-[#1C1917] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D3A93C]"
              >
                <X size={15} />
              </button>

              <div className="flex items-center gap-3 pr-8">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#DFBE68] bg-[#FFF8DF] text-[#8F6518]">
                  <Smartphone size={18} strokeWidth={1.8} />
                </span>
                <div>
                  <h3
                    id="install-app-modal-title"
                    className="text-base font-bold tracking-tight text-[#1A1407]"
                  >
                    Installer ELECTRO-MEN
                  </h3>
                  <p className="text-[11px] text-stone-500">
                    Application rapide · Mode hors connexion
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-2.5 text-left text-xs leading-relaxed text-stone-600">
                <div
                  className={`rounded-[12px] border px-3.5 py-2.5 ${
                    isAndroid
                      ? 'border-[#D3A93C] bg-[#FFFDF5]'
                      : 'border-[#EAE7DF] bg-[#FCFCFB]'
                  }`}
                >
                  <p className="font-semibold text-[#1C1917]">Android / Chrome</p>
                  <p className="mt-0.5">
                    Appuyez sur le menu <span className="font-medium text-[#7A6126]">⋮</span> puis
                    sur{' '}
                    <span className="font-medium text-[#7A6126]">Installer l’application</span> ou{' '}
                    <span className="font-medium text-[#7A6126]">Ajouter à l’écran d’accueil</span>.
                  </p>
                </div>

                <div
                  className={`rounded-[12px] border px-3.5 py-2.5 ${
                    isIOS
                      ? 'border-[#D3A93C] bg-[#FFFDF5]'
                      : 'border-[#EAE7DF] bg-[#FCFCFB]'
                  }`}
                >
                  <p className="font-semibold text-[#1C1917]">iOS Safari</p>
                  <p className="mt-0.5">
                    Touchez <span className="font-medium text-[#7A6126]">Partager</span> dans la
                    barre Safari puis{' '}
                    <span className="font-medium text-[#7A6126]">Sur l’écran d’accueil</span>.
                  </p>
                </div>

                <p className="flex items-center gap-1.5 rounded-[10px] border border-[#EAE7DF] bg-[#FCFBF7] px-3 py-2 text-[11px] text-stone-600">
                  <CheckCircle2 size={13} className="shrink-0 text-emerald-600" />
                  <span>
                    {hasActiveSession
                      ? 'Session active détectée : votre compte et votre panier restent synchronisés.'
                      : 'Votre panier et votre future session restent synchronisés automatiquement.'}
                  </span>
                </p>
              </div>

              <div className="mt-4 flex flex-col gap-2">
                {isInstallable ? (
                  <button
                    type="button"
                    onClick={() => void handleInstallClick()}
                    className="btn-gold-bright inline-flex h-10 w-full items-center justify-center gap-2 rounded-[10px] px-4 text-xs font-semibold"
                  >
                    <Download size={14} />
                    <span>Installer maintenant</span>
                  </button>
                ) : (
                  <a
                    href={syncedLaunchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setIsModalOpen(false)}
                    className="btn-gold-bright inline-flex h-10 w-full items-center justify-center gap-2 rounded-[10px] px-4 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D3A93C] focus-visible:ring-offset-2"
                  >
                    <span>Ouvrir l’application</span>
                    <ExternalLink size={14} />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="btn-gold-outline inline-flex h-9 w-full items-center justify-center rounded-[10px] px-4 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D3A93C]"
                >
                  Fermer
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
