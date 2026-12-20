import type { StorefrontPage } from '../types/publicSpaces'

interface SiteFooterProps {
  onNavigate: (page: StorefrontPage) => void
}

const links: { page: StorefrontPage; label: string }[] = [
  { page: 'accueil', label: 'Catalogue' },
  { page: 'boutiques', label: 'Boutique' },
  { page: 'academique', label: 'Academy' },
  { page: 'investissement', label: 'Investissement' },
]

export default function SiteFooter({ onNavigate }: SiteFooterProps) {
  return (
    <footer className="border-t border-[#E6DEC8] bg-[#FFFFFF]">
      <div className="mx-auto flex max-w-7xl items-center justify-center px-4 py-6 sm:px-6 lg:px-8">
        <nav className="flex flex-wrap justify-center gap-x-6 gap-y-2" aria-label="Navigation de pied de page">
          {links.map(({ page, label }) => (
            <a
              key={page}
              href={`#${page}`}
              onClick={() => onNavigate(page)}
              className="rounded-sm text-xs font-medium text-stone-600 transition-colors hover:text-[#8F6518] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53] focus-visible:ring-offset-2"
            >
              {label}
            </a>
          ))}
        </nav>
      </div>
    </footer>
  )
}
