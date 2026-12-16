import {
  BookOpenCheck,
  Search,
  ShoppingBag,
  Store,
  TrendingUp,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { StorefrontPage } from '../types/publicSpaces'
import Logo from './Logo'

interface HeaderProps {
  currentPage: StorefrontPage
  onNavigate: (page: StorefrontPage) => void
  search: string
  searchResultCount: number
  cartCount: number
  onSearchChange: (search: string) => void
  onCartClick: () => void
}

const navigation: {
  page: StorefrontPage
  label: string
  icon: LucideIcon
  keywords: string
}[] = [
  {
    page: 'accueil',
    label: 'Catalogue',
    icon: ShoppingBag,
    keywords: 'produits matériel équipement référence',
  },
  {
    page: 'boutiques',
    label: 'Boutique',
    icon: Store,
    keywords: 'rayons univers catégories magasin',
  },
  {
    page: 'academique',
    label: 'Academy',
    icon: BookOpenCheck,
    keywords: 'formation apprentissage ressources cours guides',
  },
  {
    page: 'investissement',
    label: 'Investissement',
    icon: TrendingUp,
    keywords: 'projets partenaires développement',
  },
]

export default function Header({
  currentPage,
  onNavigate,
  search,
  searchResultCount,
  cartCount,
  onSearchChange,
  onCartClick,
}: HeaderProps) {
  const normalizedSearch = search.trim().toLocaleLowerCase('fr')
  const matchingSpaces = normalizedSearch
    ? navigation.filter(({ label, keywords }) =>
        `${label} ${keywords}`.toLocaleLowerCase('fr').includes(normalizedSearch),
      )
    : []

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:flex-nowrap lg:px-8">
        <a
          href="#accueil"
          onClick={() => onNavigate('accueil')}
          className="flex shrink-0 items-center"
          aria-label="ELECTRO-MEN, catalogue"
        >
          <Logo />
        </a>

        <div className="order-3 relative w-full lg:order-2 lg:ml-8 lg:flex-1">
          <label className="relative block">
            <Search
              size={18}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Rechercher un produit ou un espace"
              aria-label="Rechercher dans les produits et les espaces"
              className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm text-slate-950 outline-none transition placeholder:text-slate-500 focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-500/20"
            />
          </label>
          {normalizedSearch && (
            <div className="absolute left-0 right-0 top-full z-40 mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
              <button
                type="button"
                onClick={() => onNavigate('accueil')}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm transition hover:bg-slate-50"
              >
                <span className="font-medium text-slate-900">Catalogue</span>
                <span className="text-xs text-slate-500">
                  {searchResultCount} {searchResultCount === 1 ? 'produit' : 'produits'}
                </span>
              </button>
              {matchingSpaces
                .filter(({ page }) => page !== 'accueil')
                .map(({ page, label, icon: Icon }) => (
                  <button
                    key={page}
                    type="button"
                    onClick={() => {
                      onSearchChange('')
                      onNavigate(page)
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                  >
                    <Icon size={16} className="text-slate-400" />
                    {label}
                  </button>
                ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onCartClick}
          className="order-2 ml-auto inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700 transition hover:border-sky-300 hover:bg-sky-50 hover:text-slate-950 lg:order-3"
          aria-label={`Ouvrir le panier, ${cartCount} article${cartCount > 1 ? 's' : ''}`}
        >
          <ShoppingBag size={18} />
          <span className="hidden sm:inline">Panier</span>
          <span className="flex min-w-5 items-center justify-center rounded-full bg-sky-100 px-1.5 py-0.5 text-xs font-bold text-sky-800">
            {cartCount}
          </span>
        </button>
      </div>
      <nav className="border-t border-slate-100" aria-label="Navigation principale">
        <ul className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 py-2 sm:px-6 lg:px-8">
          {navigation.map(({ page, label }) => (
            <li key={page} className="shrink-0">
              <a
                href={`#${page}`}
                onClick={() => onNavigate(page)}
                aria-current={currentPage === page ? 'page' : undefined}
                className={`inline-flex h-9 items-center rounded-lg px-3 text-xs font-semibold transition sm:text-sm ${
                  currentPage === page
                    ? 'bg-slate-100 text-slate-950'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'
                }`}
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  )
}
