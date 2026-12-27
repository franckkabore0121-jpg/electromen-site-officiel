import { Download } from 'lucide-react'
import { APK_DOWNLOAD_URL } from '../lib/appConfig'

interface MobileAppButtonProps {
  apkUrl?: string | null
}

function validateMobileDownloadUrl(value?: string | null): string | null {
  const trimmed = value?.trim()
  if (!trimmed || trimmed.toLowerCase() === 'pending') return null
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    return parsed.href
  } catch {
    return null
  }
}

export default function MobileAppButton({ apkUrl }: MobileAppButtonProps) {
  const mobileUrl = validateMobileDownloadUrl(APK_DOWNLOAD_URL ?? apkUrl)
  const isDirectPackage = mobileUrl ? /\.(apk|aab|ipa)(\?|#|$)/i.test(mobileUrl) : false

  if (!mobileUrl) {
    return (
      <button
        type="button"
        disabled
        aria-disabled="true"
        title="Lien de téléchargement de l’application mobile non configuré"
        className="btn-gold-bright inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 text-xs font-semibold tracking-tight sm:px-3.5"
      >
        <Download size={14} strokeWidth={2.1} className="shrink-0" />
        <span className="hidden sm:inline">Télécharger l’application</span>
        <span className="sm:hidden">Télécharger</span>
      </button>
    )
  }

  return (
    <a
      href={mobileUrl}
      target="_blank"
      rel="noopener noreferrer"
      {...(isDirectPackage ? { download: '' } : {})}
      className="btn-gold-bright inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 text-xs font-semibold tracking-tight sm:px-3.5"
    >
      <Download size={14} strokeWidth={2.1} className="shrink-0" />
      <span className="hidden sm:inline">Télécharger l’application</span>
      <span className="sm:hidden">Télécharger</span>
    </a>
  )
}
