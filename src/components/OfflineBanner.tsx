import { WifiOff } from 'lucide-react'
import { useOnlineStatus } from '../hooks/usePWAInstall'

export default function OfflineBanner() {
  const isOnline = useOnlineStatus()

  if (isOnline) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-full border border-[#DFBE68] bg-white px-3.5 py-2 text-xs font-medium text-[#7A5915] shadow-[0_8px_24px_-10px_rgba(28,25,23,0.18)]"
    >
      <WifiOff size={14} className="shrink-0 text-[#B8841E]" />
      <span>Hors connexion — données en cache</span>
    </div>
  )
}
