const DIRECT_APK_URL =
  'https://github.com/franckkabore0121-jpg/ELECTRO-MEN/releases/download/v1.0.9/ELECTRO-MEN.apk'

interface MobileAppButtonProps {
  apkUrl?: string | null
}

export default function MobileAppButton(_props: MobileAppButtonProps) {
  return (
    <a
      href={DIRECT_APK_URL}
      download="ELECTRO-MEN.apk"
      rel="noopener noreferrer"
      className="btn-gold-bright inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-[10px] px-3.5 text-xs font-semibold tracking-tight"
    >
      Télécharger
    </a>
  )
}
