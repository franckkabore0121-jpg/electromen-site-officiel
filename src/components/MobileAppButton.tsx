import {
  APK_DOWNLOAD_URL,
  DEFAULT_APK_DOWNLOAD_URL,
  validateApkDownloadUrl,
} from '../lib/appConfig'

interface MobileAppButtonProps {
  apkUrl?: string | null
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
  const mobileUrl = resolveSafeApkUrl(apkUrl)

  return (
    <a
      href={mobileUrl}
      download="ELECTRO-MEN.apk"
      rel="noopener noreferrer"
      className="btn-gold-bright inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-[10px] px-3.5 text-xs font-semibold tracking-tight"
    >
      Télécharger
    </a>
  )
}
