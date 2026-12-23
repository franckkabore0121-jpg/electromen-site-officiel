import { Check, ShoppingCart } from 'lucide-react'

interface CartPlusIconProps {
  added?: boolean
  size?: number
}

export default function CartPlusIcon({ added = false, size = 15 }: CartPlusIconProps) {
  if (added) {
    return <Check size={size} strokeWidth={2.4} className="shrink-0" aria-hidden="true" />
  }

  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" aria-hidden="true">
      <ShoppingCart size={size} strokeWidth={1.95} />
      <span className="absolute -right-1.5 -top-1.5 flex size-3.5 items-center justify-center rounded-full bg-[#1A1407] text-[9px] font-bold leading-none text-[#FFF6D6] ring-1 ring-[#F7DE8C]">
        +
      </span>
    </span>
  )
}
