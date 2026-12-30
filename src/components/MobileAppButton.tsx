import { Check, Copy, Download, ShieldAlert, Share, PlusSquare, Smartphone, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  APK_DOWNLOAD_URL,
  APP_RELEASE_VERSION,
  DEFAULT_APK_DOWNLOAD_URL,
  validateApkDownloadUrl,
} from '../lib/appConfig'

interface MobileAppButtonProps {
  apkUrl?: string | null
}

type DeviceKind = 'android' | 'ios' | 'desktop'

function detectDevice(): DeviceKind {
  if (typeof navigator === 'undefined') return 'desktop'
  const ua = navigator.userAgent || ''
  const platform = navigator.platform || ''
  const maxTouchPoints = navigator.maxTouchPoints || 0

  if (/iphone|ipad|ipod/i.test(ua)) return 'ios'
  if (/macintel/i.test(platform) && maxTouchPoints > 1) return 'ios'
  if (/android/i.test(ua)) return 'android'
  return 'desktop'
}

function resolveSafeApkUrl(propUrl?: string | null): string {
  const envOrDefault = validateApkDownloadUrl(APK_DOWNLOAD_URL)
  const candidate = validateApkDownloadUrl(propUrl)
  if (candidate && /\/releases\/download\/.*\.apk(\?|#|$)/i.test(candidate)) {
    return candidate
  }
  return envOrDefault ?? DEFAULT_APK_DOWNLOAD_URL
}

export default function MobileAppButton({ apkUrl }: MobileAppButtonProps) {
  const [showIosModal, setShowIosModal] = useState(false)
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null)
  const [copied, setCopied] = useState(false)

  const device = useMemo(() => detectDevice(), [])
  const mobileUrl = useMemo(() => resolveSafeApkUrl(apkUrl), [apkUrl])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 9000)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    if (!showIosModal) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowIosModal(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [showIosModal])

  const handleCopyLink = async () => {
    const shareUrl =
      typeof window !== 'undefined' ? window.location.origin : 'https://electromen-site-officiel.vercel.app'
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl)
      } else {
        const input = document.createElement('input')
        input.value = shareUrl
        document.body.appendChild(input)
        input.select()
        document.execCommand('copy')
        document.body.removeChild(input)
      }
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2600)
    } catch {
      setCopied(false)
    }
  }

  const handleDownloadClick = () => {
    if (device === 'android') {
      setNotice({
        title: 'Téléchargement démarré',
        message:
          'Android / Play Protect peut vous demander d’autoriser l’installation depuis cette source.',
      })
    } else if (device === 'desktop') {
      setNotice({
        title: 'Paquet d’installation Android (.apk)',
        message:
          'Transférez le fichier ELECTRO-MEN.apk sur un téléphone Android pour l’installer.',
      })
    }
  }

  const buttonInner = (
    <>
      <span className="relative flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-[6px] border border-[#E6BE53]/70 bg-white shadow-xs sm:size-7">
        <img
          src="/electromen.jpeg"
          alt=""
          aria-hidden="true"
          className="h-full w-full object-contain"
        />
      </span>
      <span className="flex min-w-0 flex-col items-start text-left leading-none">
        <span className="flex items-center gap-1.5">
          <span className="whitespace-nowrap text-[11.5px] font-extrabold tracking-tight text-[#1A1407] sm:text-[12px]">
            <span className="hidden md:inline">Télécharger l’application</span>
            <span className="md:hidden">App Android</span>
          </span>
          <span className="hidden items-center gap-1 rounded-full border border-[#1E7A46]/25 bg-[#E9F7EE] px-1.5 py-[2px] text-[9.5px] font-bold text-[#145A32] sm:inline-flex">
            <span className="size-1.5 rounded-full bg-[#1E7A46]" aria-hidden="true" />
            {APP_RELEASE_VERSION} • Android
          </span>
        </span>
        <span className="mt-0.5 hidden whitespace-nowrap text-[10px] font-medium text-[#6B531A] sm:block">
          {device === 'ios'
            ? 'Installer sur iPhone / iPad'
            : device === 'desktop'
              ? 'Téléchargement direct • .apk Android'
              : 'Téléchargement direct'}
        </span>
      </span>
      <Download
        size={14}
        strokeWidth={2.2}
        className="ml-0.5 hidden shrink-0 text-[#1A1407] sm:block"
        aria-hidden="true"
      />
    </>
  )

  const buttonClassName =
    'btn-gold-bright group inline-flex h-10 shrink-0 items-center gap-2 rounded-[12px] px-2.5 sm:h-11 sm:px-3'

  return (
    <>
      {device === 'ios' ? (
        <button
          type="button"
          onClick={() => setShowIosModal(true)}
          className={buttonClassName}
          aria-label={`Télécharger l'application ELECTRO-MEN ${APP_RELEASE_VERSION}`}
        >
          {buttonInner}
        </button>
      ) : (
        <a
          href={mobileUrl}
          target="_blank"
          rel="noopener noreferrer"
          download="ELECTRO-MEN.apk"
          onClick={handleDownloadClick}
          className={buttonClassName}
          aria-label={`Télécharger l'application ELECTRO-MEN ${APP_RELEASE_VERSION} Android (.apk)`}
        >
          {buttonInner}
        </a>
      )}

      {notice &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-20 right-4 left-4 z-50 mx-auto flex max-w-sm items-start gap-2.5 rounded-2xl border border-[#DFBE68] bg-white px-3.5 py-3 text-xs text-[#2C2518] shadow-[0_16px_38px_-14px_rgba(28,25,23,0.28)] sm:left-auto sm:mx-0 sm:bottom-5 sm:right-5"
          >
            <ShieldAlert size={16} className="mt-0.5 shrink-0 text-[#1E7A46]" />
            <div className="min-w-0 flex-1 leading-snug">
              <p className="font-bold text-[#1A1407]">{notice.title}</p>
              <p className="mt-0.5 text-stone-600">{notice.message}</p>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Fermer la notification"
              className="rounded-lg p-1 text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-700"
            >
              <X size={14} />
            </button>
          </div>,
          document.body,
        )}

      {showIosModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/45 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            onClick={() => setShowIosModal(false)}
          >
            <div
              className="relative w-full max-w-md overflow-hidden rounded-[22px] border border-[#EAE7DF] bg-white shadow-[0_24px_60px_-20px_rgba(28,25,23,0.35)]"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-[#F0EDE6] bg-[#FCFCFB] px-5 py-4">
                <div className="flex items-center gap-3">
                  <img
                    src="/electromen.jpeg"
                    alt="ELECTRO-MEN"
                    className="h-12 w-12 rounded-xl border border-[#E6BE53]/60 bg-white object-contain p-1 shadow-xs"
                  />
                  <div>
                    <h2
                      id="ios-install-title"
                      className="text-base font-extrabold tracking-tight text-[#1C1917]"
                    >
                      Installer ELECTRO-MEN
                    </h2>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-stone-500">
                      <Smartphone size={12} className="text-[#C8962E]" />
                      <span>iPhone &amp; iPad • Safari</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIosModal(false)}
                  aria-label="Fermer"
                  className="rounded-lg p-1.5 text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-700"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-4 px-5 py-5">
                <p className="rounded-xl border border-[#E6DFD0] bg-[#FCF9F0] px-3.5 py-2.5 text-xs leading-relaxed text-[#5F4817]">
                  Le fichier <strong>.apk</strong> est réservé à Android. Sur iPhone ou iPad, ajoutez
                  directement l’application <strong>ELECTRO-MEN</strong> depuis Safari :
                </p>

                <ol className="space-y-3 text-sm text-[#1C1917]">
                  <li className="flex items-start gap-3">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#1C1917] text-xs font-bold text-[#F3D06B]">
                      1
                    </span>
                    <div className="flex-1 pt-0.5 leading-snug">
                      Touchez le bouton{' '}
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#EAE7DF] bg-[#FCFCFB] px-1.5 py-0.5 text-xs font-semibold">
                        <Share size={12} className="text-[#0A66C2]" />
                        Partager
                      </span>{' '}
                      dans la barre de Safari.
                    </div>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#1C1917] text-xs font-bold text-[#F3D06B]">
                      2
                    </span>
                    <div className="flex-1 pt-0.5 leading-snug">
                      Faites défiler et choisissez{' '}
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#EAE7DF] bg-[#FCFCFB] px-1.5 py-0.5 text-xs font-semibold">
                        <PlusSquare size={12} className="text-[#1C1917]" />
                        Sur l’écran d’accueil
                      </span>
                      .
                    </div>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#1E7A46] text-xs font-bold text-white">
                      3
                    </span>
                    <div className="flex-1 pt-0.5 leading-snug">
                      Validez en touchant <strong>Ajouter</strong> en haut à droite.
                    </div>
                  </li>
                </ol>

                <div className="flex flex-wrap items-center gap-2 border-t border-[#F0EDE6] pt-4">
                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className="btn-gold-bright inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold"
                  >
                    {copied ? <Check size={14} className="text-[#145A32]" /> : <Copy size={14} />}
                    <span>{copied ? 'Lien copié !' : 'Copier le lien'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowIosModal(false)}
                    className="inline-flex items-center justify-center rounded-xl border border-[#EAE7DF] bg-white px-4 py-2.5 text-xs font-semibold text-stone-700 transition-colors hover:bg-stone-50"
                  >
                    Fermer
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
