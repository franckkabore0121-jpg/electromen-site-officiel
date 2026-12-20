import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  MOBILE_APP_DOWNLOAD_URL,
  MOBILE_CANONICAL_APP_URL,
} from '../lib/appConfig'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

function isIosSafariBrowser(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  const isIosDevice =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|OPiOS|EdgiOS/.test(ua)
  return isIosDevice && isSafari
}

const buttonClassName =
  'btn-gold-bright inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-full px-3.5 text-xs font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53] focus-visible:ring-offset-2'

export default function MobileAppButton() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [isIosModalOpen, setIsIosModalOpen] = useState(false)
  const isIosSafari = isIosSafariBrowser()
  const targetUrl = MOBILE_APP_DOWNLOAD_URL ?? MOBILE_CANONICAL_APP_URL

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault()
      setDeferredPrompt(event as BeforeInstallPromptEvent)
    }

    const handleAppInstalled = () => {
      setDeferredPrompt(null)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [])

  useEffect(() => {
    if (!isIosModalOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsIosModalOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isIosModalOpen])

  const handlePromptClick = async () => {
    if (!deferredPrompt) return
    try {
      await deferredPrompt.prompt()
      await deferredPrompt.userChoice
    } finally {
      setDeferredPrompt(null)
    }
  }

  if (deferredPrompt) {
    return (
      <button type="button" onClick={handlePromptClick} className={buttonClassName}>
        Télécharger l’application
      </button>
    )
  }

  if (isIosSafari) {
    return (
      <>
        <button
          type="button"
          onClick={() => setIsIosModalOpen(true)}
          className={buttonClassName}
        >
          Télécharger l’application
        </button>

        {isIosModalOpen &&
          createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="ios-install-modal-title"
              className="fixed inset-0 z-50 flex items-center justify-center bg-[#FFFFFF]/70 p-4 backdrop-blur-[3px]"
              onClick={(event) => {
                if (event.target === event.currentTarget) setIsIosModalOpen(false)
              }}
            >
              <div className="relative w-full max-w-xs rounded-2xl border border-[#E6DEC8] bg-[#FFFFFF] p-5 text-center text-[#1A1A1A] shadow-[0_18px_44px_-20px_rgba(143,101,24,0.32)]">
                <button
                  type="button"
                  onClick={() => setIsIosModalOpen(false)}
                  aria-label="Fermer"
                  className="absolute right-3 top-3 inline-flex size-7 items-center justify-center rounded-full border border-[#E6DEC8] bg-[#FFFFFF] text-stone-500 transition-colors hover:border-[#E6BE53] hover:text-[#1A1407]"
                >
                  <X size={14} />
                </button>
                <h3
                  id="ios-install-modal-title"
                  className="text-sm font-bold text-[#1A1A1A]"
                >
                  Installer sur l’écran d’accueil
                </h3>
                <p className="mt-2 text-sm text-stone-600">
                  Partager → Sur l’écran d’accueil
                </p>
              </div>
            </div>,
            document.body,
          )}
      </>
    )
  }

  return (
    <a
      href={targetUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={buttonClassName}
    >
      Télécharger l’application
    </a>
  )
}
