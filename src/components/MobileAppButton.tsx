import { CheckCircle2, Download } from 'lucide-react'
import { useEffect, useState } from 'react'
import { usePWAInstall } from '../hooks/usePWAInstall'
import { APK_DOWNLOAD_URL } from '../lib/appConfig'

interface MobileAppButtonProps {
  latestApkUrl?: string | null
}

function validateHttpUrl(value?: string | null): string | null {
  const trimmed = value?.trim()
  if (!trimmed || trimmed.toLowerCase() === 'pending') return null
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null
  } catch {
    return null
  }
}

function triggerDirectDownload(url: string) {
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', '')
  link.rel = 'noopener noreferrer'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

export default function MobileAppButton({ latestApkUrl }: MobileAppButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall()
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 4500)
    return () => window.clearTimeout(timer)
  }, [notice])

  // Auto-hide when already running inside the standalone installed PWA.
  if (isInstalled) {
    return null
  }

  const effectiveApkUrl = validateHttpUrl(latestApkUrl) ?? APK_DOWNLOAD_URL

  const handleDirectDownloadOrInstall = async () => {
    setNotice(null)

    // 1. Direct APK download when configured in site_settings.latest_apk_url or VITE_APK_DOWNLOAD_URL.
    if (effectiveApkUrl && (isAndroid || !isInstallable)) {
      if (isIOS && !effectiveApkUrl.toLowerCase().endsWith('.ipa')) {
        setNotice('iOS : touchez Partager puis « Sur l’écran d’accueil ».')
        return
      }
      triggerDirectDownload(effectiveApkUrl)
      setNotice('Téléchargement lancé.')
      return
    }

    // 2. Native PWA install prompt (Android / Chrome / Edge / Desktop).
    if (isInstallable) {
      const result = await install()
      if (result === 'accepted') {
        setNotice('Installation ELECTRO-MEN lancée.')
      }
      return
    }

    // 3. No redirect to the web app and no blocking modal/form: display a concise non-blocking instruction.
    if (isIOS) {
      setNotice('iOS : touchez Partager puis « Sur l’écran d’accueil ».')
    } else if (isAndroid) {
      setNotice('Android : menu ⋮ puis « Installer l’application ».')
    } else {
      setNotice('Utilisez l’icône d’installation dans la barre d’adresse du navigateur.')
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void handleDirectDownloadOrInstall()}
        className="btn-gold-bright inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 text-xs font-semibold tracking-tight sm:px-3.5"
      >
        <Download size={14} strokeWidth={2.1} className="shrink-0" />
        <span className="hidden sm:inline">Télécharger l’application</span>
        <span className="sm:hidden">Télécharger</span>
      </button>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 flex max-w-xs items-center gap-2 rounded-[12px] border border-[#D4AF37] bg-white px-3.5 py-2.5 text-xs font-medium text-[#1A1407] shadow-[0_12px_28px_-12px_rgba(28,25,23,0.22)]"
        >
          <CheckCircle2 size={15} className="shrink-0 text-[#B8841E]" />
          <span>{notice}</span>
        </div>
      )}
    </>
  )
}
