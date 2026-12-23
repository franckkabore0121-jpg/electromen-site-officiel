import { ExternalLink, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { APK_DOWNLOAD_URL, MOBILE_INSTALL_APP_URL } from '../lib/appConfig'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

let cachedInstallPrompt: BeforeInstallPromptEvent | null = null

async function triggerMobileAppDownload(
  onOpenInstallModal: () => void,
): Promise<'apk' | 'prompt' | 'modal'> {
  if (APK_DOWNLOAD_URL) {
    const link = document.createElement('a')
    link.href = APK_DOWNLOAD_URL
    link.setAttribute('download', '')
    link.rel = 'noopener noreferrer'
    link.target = '_blank'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    return 'apk'
  }

  if (cachedInstallPrompt) {
    const promptEvent = cachedInstallPrompt
    cachedInstallPrompt = null
    try {
      await promptEvent.prompt()
      await promptEvent.userChoice
    } catch {
      onOpenInstallModal()
      return 'modal'
    }
    return 'prompt'
  }

  onOpenInstallModal()
  return 'modal'
}

export default function MobileAppButton() {
  const [isModalOpen, setIsModalOpen] = useState(false)

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault()
      cachedInstallPrompt = event as BeforeInstallPromptEvent
    }

    const handleAppInstalled = () => {
      cachedInstallPrompt = null
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [])

  useEffect(() => {
    if (!isModalOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsModalOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isModalOpen])

  return (
    <>
      <button
        type="button"
        onClick={() => void triggerMobileAppDownload(() => setIsModalOpen(true))}
        className="btn-gold-bright inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-[10px] px-3.5 text-xs font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9BE77] focus-visible:ring-offset-2"
      >
        Télécharger l’application
      </button>

      {isModalOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-app-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#FFFFFF]/70 p-4 backdrop-blur-[3px]"
            onClick={(event) => {
              if (event.target === event.currentTarget) setIsModalOpen(false)
            }}
          >
            <div className="relative w-full max-w-sm rounded-2xl border border-[#EAE7DF] bg-[#FFFFFF] p-5 text-[#1C1917] shadow-[0_20px_50px_-20px_rgba(28,25,23,0.16)] sm:p-6">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Fermer"
                className="btn-gold-outline absolute right-3.5 top-3.5 inline-flex size-8 items-center justify-center rounded-[10px] text-stone-500 hover:text-[#1C1917] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9BE77]"
              >
                <X size={15} />
              </button>

              <h3
                id="install-app-modal-title"
                className="pr-8 text-base font-bold tracking-tight text-[#1A1A1A]"
              >
                Installer ELECTRO-MEN
              </h3>

              <div className="mt-4 space-y-2.5 text-left text-xs leading-relaxed text-stone-600">
                <div className="rounded-[10px] border border-[#EAE7DF] bg-[#FCFCFB] px-3.5 py-2.5">
                  <p className="font-semibold text-[#1C1917]">iOS Safari</p>
                  <p className="mt-0.5">
                    Ouvrez l’application ci-dessous, appuyez sur{' '}
                    <span className="font-medium text-[#7A6126]">Partager</span> puis{' '}
                    <span className="font-medium text-[#7A6126]">Sur l’écran d’accueil</span>.
                  </p>
                </div>

                <div className="rounded-[10px] border border-[#EAE7DF] bg-[#FCFCFB] px-3.5 py-2.5">
                  <p className="font-semibold text-[#1C1917]">Android / PC</p>
                  <p className="mt-0.5">
                    Ouvrez le lien ci-dessous puis appuyez sur{' '}
                    <span className="font-medium text-[#7A6126]">Installer l’application</span>{' '}
                    ou <span className="font-medium text-[#7A6126]">Ajouter à l’écran d’accueil</span>.
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-2">
                <a
                  href={MOBILE_INSTALL_APP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setIsModalOpen(false)}
                  className="btn-gold-bright inline-flex h-10 w-full items-center justify-center gap-2 rounded-[10px] px-4 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9BE77] focus-visible:ring-offset-2"
                >
                  <span>Ouvrir ELECTRO-MEN</span>
                  <ExternalLink size={14} />
                </a>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="btn-gold-outline inline-flex h-9 w-full items-center justify-center rounded-[10px] px-4 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9BE77]"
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
