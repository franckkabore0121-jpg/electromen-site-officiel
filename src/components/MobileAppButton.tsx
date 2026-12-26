import { CheckCircle2, Download } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { usePWAInstall } from '../hooks/usePWAInstall'

export default function MobileAppButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall()
  const [iosTip, setIosTip] = useState(false)

  useEffect(() => {
    if (!iosTip) return
    const timer = window.setTimeout(() => setIosTip(false), 4500)
    return () => window.clearTimeout(timer)
  }, [iosTip])

  if (isInstalled) {
    return (
      <span className="btn-gold-outline inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 text-xs font-semibold text-[#7A6126] sm:px-3.5">
        <CheckCircle2 size={14} strokeWidth={2.1} className="shrink-0 text-emerald-700" />
        <span>Application installée</span>
      </span>
    )
  }

  const handleInstallClick = async () => {
    setIosTip(false)

    if (isInstallable) {
      await install()
      return
    }

    if (isIOS) {
      setIosTip(true)
    }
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

      {iosTip &&
        typeof document !== 'undefined' &&
        createPortal(
          <button
            type="button"
            role="status"
            aria-live="polite"
            onClick={() => setIosTip(false)}
            className="fixed bottom-4 left-4 right-4 z-50 mx-auto flex max-w-xs items-center gap-2 rounded-[12px] border border-[#D4AF37] bg-white px-3.5 py-2.5 text-left text-xs font-medium text-[#1A1407] shadow-[0_12px_28px_-12px_rgba(28,25,23,0.22)] sm:left-auto sm:right-4"
          >
            <CheckCircle2 size={15} className="shrink-0 text-[#B8841E]" />
            <span>Appuyez sur Partager puis Sur l&apos;écran d&apos;accueil</span>
          </button>,
          document.body,
        )}
    </>
  )
}
