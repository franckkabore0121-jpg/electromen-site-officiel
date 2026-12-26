import type { StorefrontPage } from '../types/publicSpaces'

interface SiteFooterProps {
  onNavigate?: (page: StorefrontPage) => void
}

const footerLinks: { page: StorefrontPage; label: string }[] = [
  { page: 'accueil', label: 'Catalogue' },
  { page: 'boutiques', label: 'Boutiques' },
  { page: 'academique', label: 'Académie' },
]

export default function SiteFooter({ onNavigate }: SiteFooterProps) {
  return (
    <footer className="border-t border-[#EAE7DF] bg-white">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-5 sm:flex-row sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-center text-xs text-stone-500 sm:justify-start sm:text-left">
          <span className="font-semibold tracking-[0.06em] text-[#1C1917]">ELECTRO-MEN</span>
          <span aria-hidden="true">·</span>
          <span>Ouagadougou, Burkina Faso</span>
        </div>

        {onNavigate && (
          <nav aria-label="Liens rapides" className="flex flex-wrap items-center justify-center gap-2">
            {footerLinks.map(({ page, label }) => (
              <button
                key={page}
                type="button"
                onClick={() => onNavigate(page)}
                className="btn-social-pill inline-flex h-8 items-center px-3.5 text-xs font-medium"
              >
                {label}
              </button>
            ))}
          </nav>
        )}
      </div>
    </footer>
  )
}
