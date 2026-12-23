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
import MobileAppButton from './MobileAppButton'

interface HeaderProps {
  currentPage: StorefrontPage
  onNavigate: (page: StorefrontPage) => void
  search: string
  searchResultCount: number
  cartCount: number
  investmentsOpen?: boolean
  investorUrl?: string
  onInvestorClick?: () => void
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
]

export default function Header({
  currentPage,
  onNavigate,
  search,
  searchResultCount,
  cartCount,
  investmentsOpen = false,
  investorUrl,
  onInvestorClick,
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
    <header className="sticky top-0 z-30 border-b border-[#E6DEC8] bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:flex-nowrap lg:gap-4 lg:px-8">
        <a
          href="#accueil"
          onClick={() => onNavigate('accueil')}
          className="order-1 flex shrink-0 items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53] focus-visible:ring-offset-2"
          aria-label="ELECTRO-MEN, catalogue"
        >
          <Logo />
        </a>

        <div className="order-2 ml-auto flex shrink-0 items-center gap-2 lg:order-4">
          <MobileAppButton />

          <button
            type="button"
            onClick={onCartClick}
            className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-[#E6DEC8] bg-white px-3.5 text-sm font-semibold text-[#1A1A1A] transition-[border-color,color,transform,background-color] duration-150 hover:border-[#F2CB57] hover:bg-[#FAF7EE] hover:text-[#8F6518] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53] focus-visible:ring-offset-2"
            aria-label={`Ouvrir le panier, ${cartCount} article${cartCount > 1 ? 's' : ''}`}
          >
            <ShoppingBag size={17} />
            <span className="hidden sm:inline">Panier</span>
            <span className="flex min-w-5 items-center justify-center rounded-md bg-gradient-to-br from-[#FFF3BF] to-[#F7D469] px-1.5 py-0.5 font-mono text-xs font-bold tabular-nums text-[#1A1407]">
              {cartCount}
            </span>
          </button>
        </div>

        {currentPage !== 'boutiques' && (
          <div className="order-3 relative w-full lg:order-2 lg:ml-4 lg:min-w-48 lg:flex-1">
            <label className="relative block">
              <Search
                size={17}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => onSearchChange(event.target.value)}
                placeholder="Rechercher une référence (SKU), marque ou produit"
                aria-label="Rechercher dans le catalogue"
                className="h-10 w-full rounded-lg border border-[#E6DEC8] bg-[#FAF7EE] pl-10 pr-3 text-sm text-[#1A1A1A] outline-none transition placeholder:text-stone-500 focus:border-[#E6BE53] focus:bg-white focus:ring-2 focus:ring-[#F2CB57]/25"
              />
            </label>
            {normalizedSearch && (
              <div className="absolute left-0 right-0 top-full z-40 mt-2 overflow-hidden rounded-xl border border-[#E6DEC8] bg-white p-2 shadow-lg">
                <button
                  type="button"
                  onClick={() => onNavigate('accueil')}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition hover:bg-[#FAF7EE]"
                >
                  <span className="font-medium text-[#1A1A1A]">Voir le catalogue</span>
                  <span className="font-mono text-xs tabular-nums text-stone-500">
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
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-stone-700 transition hover:bg-[#FAF7EE] hover:text-[#8F6518]"
                    >
                      <Icon size={16} className="text-[#C8962E]" />
                      {label}
                    </button>
                  ))}
              </div>
            )}
          </div>
        )}

        <nav
          className="order-4 -mx-4 w-[calc(100%+2rem)] overflow-x-auto border-t border-[#E6DEC8]/70 px-4 py-2 sm:-mx-6 sm:w-[calc(100%+3rem)] sm:px-6 lg:order-3 lg:mx-0 lg:w-auto lg:shrink-0 lg:border-0 lg:px-0 lg:py-0"
          aria-label="Navigation principale"
        >
          <ul className="flex min-w-max items-center gap-1">
            {navigation.map(({ page, label, icon: Icon }) => (
              <li key={page} className="shrink-0">
                <a
                  href={`#${page}`}
                  onClick={() => onNavigate(page)}
                  aria-current={currentPage === page ? 'page' : undefined}
                  className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition-colors sm:px-3 sm:text-sm ${
                    currentPage === page
                      ? 'border border-[#E6BE53]/70 bg-[#FFF6D6] text-[#1A1407]'
                      : 'text-stone-600 hover:bg-[#FAF7EE] hover:text-[#1A1A1A]'
                  }`}
                >
                  <Icon size={15} className="hidden md:inline-flex lg:hidden xl:inline-flex" />
                  {label}
                </a>
              </li>
            ))}
            {investmentsOpen && (investorUrl || onInvestorClick) && (
              <li className="shrink-0">
                {investorUrl ? (
                  <a
                    href={investorUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E6DEC8] bg-[#FAF7EE] px-2.5 text-xs font-semibold text-[#8F6518] transition-colors hover:border-[#D4BE83] hover:bg-[#FFF6D6] hover:text-[#1A1407] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53] sm:px-3 sm:text-sm"
                  >
                    <TrendingUp size={15} className="hidden md:inline-flex lg:hidden xl:inline-flex" />
                    Investir
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={onInvestorClick}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E6DEC8] bg-[#FAF7EE] px-2.5 text-xs font-semibold text-[#8F6518] transition-colors hover:border-[#D4BE83] hover:bg-[#FFF6D6] hover:text-[#1A1407] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53] sm:px-3 sm:text-sm"
                  >
                    <TrendingUp size={15} className="hidden md:inline-flex lg:hidden xl:inline-flex" />
                    Investir
                  </button>
                )}
              </li>
            )}
          </ul>
        </nav>
      </div>
    </header>
  )
}
