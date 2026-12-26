import { CheckCircle2, Download } from 'lucide-react'
import { usePWAInstall } from '../hooks/usePWAInstall'

export default function MobileAppButton() {
  const { isInstallable, isInstalled, install } = usePWAInstall()

  if (isInstalled) {
    return (
      <span className="btn-gold-outline inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 text-xs font-semibold text-[#7A6126] sm:px-3.5">
        <CheckCircle2 size={14} strokeWidth={2.1} className="shrink-0 text-emerald-700" />
        <span>Application installée</span>
      </span>
    )
  }

  const handleInstallClick = () => {
    if (isInstallable) {
      void install()
    }
  }

  return (
    <button
      type="button"
      onClick={handleInstallClick}
      className="btn-gold-bright inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 text-xs font-semibold tracking-tight sm:px-3.5"
    >
      <Download size={14} strokeWidth={2.1} className="shrink-0" />
      <span className="hidden sm:inline">Télécharger l’application</span>
      <span className="sm:hidden">Télécharger</span>
    </button>
  )
}
