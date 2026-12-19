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
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl justify-center px-4 py-6 sm:px-6 lg:px-8">
        <nav className="flex flex-wrap justify-center gap-x-6 gap-y-2" aria-label="Navigation de pied de page">
          {links.map(({ page, label }) => (
            <a
              key={page}
              href={`#${page}`}
              onClick={() => onNavigate(page)}
              className="rounded-sm text-xs font-medium text-slate-600 transition-colors hover:text-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
            >
              {label}
            </a>
          ))}
        </nav>
      </div>
    </footer>
  )
}
