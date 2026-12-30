import { Check, ShoppingCart } from 'lucide-react'

interface CartPlusIconProps {
  added?: boolean
  count?: number
  size?: number
}

export default function CartPlusIcon({
  added = false,
  count,
  size = 14,
}: CartPlusIconProps) {
  if (added) {
    return <Check size={size + 1} strokeWidth={2.4} className="shrink-0" aria-hidden="true" />
  }

  const showCount = typeof count === 'number' && count > 0
  const badgeText = showCount ? (count > 99 ? '99+' : String(count)) : '+'

  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" aria-hidden="true">
      <ShoppingCart size={size} strokeWidth={1.95} />
      <span className="absolute -right-1.5 -top-1.5 flex h-[13px] min-w-[13px] items-center justify-center rounded-full bg-[#1A1407] px-0.5 font-mono text-[8.5px] font-bold leading-none tabular-nums text-[#F3D06B] ring-1 ring-white">
        {badgeText}
      </span>
    </span>
  )
}
