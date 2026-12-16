import type { StorefrontPage } from '../types/publicSpaces'
import Logo from './Logo'

interface SiteFooterProps {
  onNavigate: (page: StorefrontPage) => void
}

const links: { page: StorefrontPage; label: string }[] = [
  { page: 'boutiques', label: 'Les Boutiques' },
  { page: 'academique', label: 'Espace Académique' },
  { page: 'investissement', label: 'Espace Investissement' },
]

export default function SiteFooter({ onNavigate }: SiteFooterProps) {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-6 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="flex items-center gap-3">
          <Logo />
          <span className="text-xs text-slate-500">Matériel technique · Burkina Faso</span>
        </div>
        <nav className="flex flex-wrap gap-x-5 gap-y-2" aria-label="Liens de pied de page">
          {links.map(({ page, label }) => (
            <a
              key={page}
              href={`#${page}`}
              onClick={() => onNavigate(page)}
              className="text-xs font-medium text-slate-600 transition hover:text-sky-700"
            >
              {label}
            </a>
          ))}
        </nav>
        <span className="text-xs text-slate-500">Prix en FCFA · Disponibilité selon stock indiqué</span>
      </div>
    </footer>
  )
}
