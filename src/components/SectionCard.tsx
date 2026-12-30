import { ArrowUpRight } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { StorefrontPage } from '../types/publicSpaces'

interface SectionCardProps {
  page: StorefrontPage
  title: string
  description: string
  icon: LucideIcon
  onNavigate: (page: StorefrontPage) => void
}

export default function SectionCard({
  page,
  title,
  description,
  icon: Icon,
  onNavigate,
}: SectionCardProps) {
  return (
    <a
      href={`#${page}`}
      onClick={() => onNavigate(page)}
      className="group flex min-h-36 flex-col rounded-xl border border-[#E6DEC8] bg-white p-5 transition hover:border-[#F2CB57] hover:bg-[#FAF7EE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53] focus-visible:ring-offset-2"
    >
      <span className="flex items-center justify-between">
        <Icon size={19} strokeWidth={1.8} className="text-stone-500" />
        <ArrowUpRight
          size={17}
          className="text-stone-400 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#8F6518]"
        />
      </span>
      <span className="mt-5 text-base font-semibold tracking-tight text-slate-900">
        {title}
      </span>
      <span className="mt-1 text-sm text-slate-600">{description}</span>
    </a>
  )
}
