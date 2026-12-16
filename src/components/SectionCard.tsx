import { ArrowUpRight } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { StorefrontPage } from '../types/publicSpaces'

interface SectionCardProps {
  page: StorefrontPage
  title: string
  description: string
  eyebrow: string
  icon: LucideIcon
  onNavigate: (page: StorefrontPage) => void
}

export default function SectionCard({
  page,
  title,
  description,
  eyebrow,
  icon: Icon,
  onNavigate,
}: SectionCardProps) {
  return (
    <a
      href={`#${page}`}
      onClick={() => onNavigate(page)}
      className="group flex min-h-52 flex-col rounded-2xl border border-slate-200 bg-white p-5 transition duration-200 hover:-translate-y-1 hover:border-sky-300 hover:shadow-xl hover:shadow-sky-950/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 sm:p-6"
    >
      <span className="mb-5 flex size-11 items-center justify-center rounded-xl bg-sky-50 text-sky-600 transition group-hover:bg-sky-500 group-hover:text-white">
        <Icon size={21} strokeWidth={1.8} />
      </span>
      <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-sky-700">
        {eyebrow}
      </span>
      <span className="mt-1 flex items-center justify-between gap-3 text-lg font-semibold tracking-tight text-slate-950">
        {title}
        <ArrowUpRight
          size={18}
          className="shrink-0 text-slate-400 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-sky-600"
        />
      </span>
      <span className="mt-2 text-sm leading-6 text-slate-600">{description}</span>
    </a>
  )
}
