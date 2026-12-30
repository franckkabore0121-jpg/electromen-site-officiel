import { RefreshCw, WifiOff } from 'lucide-react'
import { useOnlineStatus } from '../hooks/usePWAInstall'

interface OfflineBannerProps {
  isOnline?: boolean
  isSyncing?: boolean
}

export default function OfflineBanner({
  isOnline: isOnlineProp,
  isSyncing = false,
}: OfflineBannerProps) {
  const detectedOnline = useOnlineStatus()
  const isOnline = isOnlineProp ?? detectedOnline

  if (isOnline && !isSyncing) return null

  if (!isOnline) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-20 left-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full border border-[#DFBE68] bg-white px-3.5 py-2 text-xs font-medium text-[#7A5915] shadow-[0_8px_24px_-10px_rgba(28,25,23,0.22)] sm:bottom-5"
      >
        <WifiOff size={14} className="shrink-0 text-[#B8841E]" aria-hidden="true" />
        <span>Hors connexion — synchronisation automatique au retour du réseau</span>
      </div>
    )
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full border border-[#1E7A46]/30 bg-white px-3.5 py-2 text-xs font-medium text-[#145A32] shadow-[0_8px_24px_-10px_rgba(20,90,50,0.22)] sm:bottom-5"
    >
      <RefreshCw size={14} className="shrink-0 animate-spin text-[#1E7A46]" aria-hidden="true" />
      <span>Synchronisation en cours…</span>
    </div>
  )
}
