interface MobileAppButtonProps {
  apkUrl?: string | null
}

export default function MobileAppButton(_props: MobileAppButtonProps) {
  const downloadUrl = ((import.meta.env.VITE_APP_DOWNLOAD_URL as string | undefined) ?? '').trim()

  return (
    <a
      href={downloadUrl}
      download="ELECTRO-MEN.apk"
      onClick={(e) => {
        if (!downloadUrl) {
          e.preventDefault()
        }
      }}
      className="btn-gold-bright inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-[10px] px-3.5 text-xs font-semibold tracking-tight"
    >
      Télécharger
    </a>
  )
}
