import { CheckCircle2, Download } from 'lucide-react'
import { useEffect, useState } from 'react'
import { usePWAInstall } from '../hooks/usePWAInstall'

export default function MobileAppButton() {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall()
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 4500)
    return () => window.clearTimeout(timer)
  }, [notice])

  if (isInstalled) {
    return (
      <span className="btn-gold-outline inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 text-xs font-semibold text-[#7A6126] sm:px-3.5">
        <CheckCircle2 size={14} strokeWidth={2.1} className="shrink-0 text-emerald-700" />
        <span>Application installée</span>
      </span>
    )
  }

  const handleInstallClick = async () => {
    setNotice(null)

    if (isInstallable) {
      await install()
      return
    }

    if (isIOS) {
      setNotice("Appuyez sur Partager puis Sur l'écran d'accueil")
      return
    }

    if (isAndroid) {
      setNotice("Menu ⋮ du navigateur puis Installer l'application")
      return
    }

    setNotice("Utilisez l'icône d'installation dans la barre d'adresse")
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void handleInstallClick()}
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
