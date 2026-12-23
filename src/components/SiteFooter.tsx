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
    <footer className="border-t border-[#EAE7DF] bg-[#FFFFFF]">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-5 sm:flex-row sm:px-6 lg:px-8">
        <p className="text-xs font-semibold tracking-wider text-[#1C1917]">
          ELECTRO-MEN
        </p>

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
