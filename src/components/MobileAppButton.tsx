import {
  APK_DOWNLOAD_URL,
  DEFAULT_APK_DOWNLOAD_URL,
  validateApkDownloadUrl,
} from '../lib/appConfig'

interface MobileAppButtonProps {
  apkUrl?: string | null
}

function parseReleaseVersion(url: string): [number, number, number] | null {
  const match = /\/releases\/download\/v?(\d+)\.(\d+)\.(\d+)\//i.exec(url)
  if (!match) return null
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

function isAtLeastRelease(candidate: string, minimum: string): boolean {
  const c = parseReleaseVersion(candidate)
  const m = parseReleaseVersion(minimum)
  if (!c || !m) return false
  for (let i = 0; i < 3; i += 1) {
    if (c[i] !== m[i]) return c[i] > m[i]
  }
  return true
}

function resolveSafeApkUrl(propUrl?: string | null): string {
  const envOrDefault = validateApkDownloadUrl(APK_DOWNLOAD_URL) ?? DEFAULT_APK_DOWNLOAD_URL
  const candidate = validateApkDownloadUrl(propUrl)
  if (
    candidate &&
    /\/releases\/download\/.*\.apk(\?|#|$)/i.test(candidate) &&
    isAtLeastRelease(candidate, envOrDefault)
  ) {
    return candidate
  }
  return envOrDefault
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
