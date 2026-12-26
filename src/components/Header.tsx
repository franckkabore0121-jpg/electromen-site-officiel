import {
  BookOpenCheck,
  Search,
  ShoppingBag,
  Store,
  TrendingUp,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { StorefrontPage } from '../types/publicSpaces'
import CartPlusIcon from './CartPlusIcon'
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
  latestApkUrl?: string | null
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
    label: 'Boutiques',
    icon: Store,
    keywords: 'rayons univers catégories magasin',
  },
  {
    page: 'academique',
    label: 'Académie',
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
  latestApkUrl,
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
    <header className="sticky top-0 z-30 border-b border-[#EAE7DF] bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2.5 px-4 py-2.5 sm:px-6 lg:flex-nowrap lg:gap-5 lg:px-8">
        <a
          href="#accueil"
          onClick={() => onNavigate('accueil')}
          className="order-1 flex shrink-0 items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] focus-visible:ring-offset-2"
          aria-label="ELECTRO-MEN, catalogue"
        >
          <Logo />
        </a>

        {/* Compact right actions: Direct App Download + identical compact Cart button */}
        <div className="order-2 ml-auto flex shrink-0 items-center gap-1.5 lg:order-4">
          <MobileAppButton latestApkUrl={latestApkUrl} />

          <button
            type="button"
            onClick={onCartClick}
            className="btn-gold-compact inline-flex size-9 shrink-0 items-center justify-center rounded-[10px]"
            aria-label={`Ouvrir le panier, ${cartCount} article${cartCount > 1 ? 's' : ''}`}
            title="Panier"
          >
            <CartPlusIcon count={cartCount} size={14} />
          </button>
        </div>

        {currentPage !== 'boutiques' && (
          <div className="order-3 relative w-full lg:order-2 lg:ml-2 lg:min-w-44 lg:flex-1">
            <label className="relative block">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => onSearchChange(event.target.value)}
                placeholder="Rechercher un produit, SKU ou marque…"
                aria-label="Rechercher dans le catalogue"
                className="h-9 w-full rounded-[10px] border border-[#EAE7DF] bg-[#FCFCFB] pl-9 pr-3 text-[13px] text-[#1C1917] outline-none transition placeholder:text-stone-400 focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#F3D06B]/30"
              />
            </label>
            {normalizedSearch && (
              <div className="absolute left-0 right-0 top-full z-40 mt-2 overflow-hidden rounded-[12px] border border-[#EAE7DF] bg-white p-1.5 shadow-[0_14px_34px_-16px_rgba(28,25,23,0.18)]">
                <button
                  type="button"
                  onClick={() => onNavigate('accueil')}
                  className="flex w-full items-center justify-between rounded-[8px] px-3 py-2 text-left text-xs transition hover:bg-[#FCF9F0]"
                >
                  <span className="font-semibold text-[#1C1917]">Voir dans le catalogue</span>
                  <span className="font-mono text-[11px] tabular-nums text-stone-500">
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
                      className="flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-left text-xs font-medium text-stone-700 transition hover:bg-[#FCF9F0] hover:text-[#7A6126]"
                    >
                      <Icon size={14} className="text-[#C8962E]" />
                      {label}
                    </button>
                  ))}
              </div>
            )}
          </div>
        )}

        <nav
          className="order-4 -mx-4 w-[calc(100%+2rem)] overflow-x-auto border-t border-[#F0EDE6] px-4 py-1.5 sm:-mx-6 sm:w-[calc(100%+3rem)] sm:px-6 lg:order-3 lg:mx-0 lg:w-auto lg:shrink-0 lg:border-0 lg:px-0 lg:py-0"
          aria-label="Navigation principale"
        >
          <ul className="flex min-w-max items-center gap-1">
            {navigation.map(({ page, label }) => {
              const active = currentPage === page
              return (
                <li key={page} className="shrink-0">
                  <a
                    href={`#${page}`}
                    onClick={() => onNavigate(page)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-[9px] px-2.5 text-[13px] font-medium transition-colors sm:px-3 ${
                      active
                        ? 'font-semibold text-[#1C1917]'
                        : 'text-stone-600 hover:bg-[#FCF9F0] hover:text-[#1C1917]'
                    }`}
                  >
                    {label}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-2.5 bottom-1 h-[2px] rounded-full bg-gradient-to-r from-[#F3D06B] to-[#D4AF37]"
                      />
                    )}
                  </a>
                </li>
              )
            })}
            {investmentsOpen && (investorUrl || onInvestorClick) && (
              <li className="ml-1 shrink-0">
                {investorUrl ? (
                  <a
                    href={investorUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-gold-bright inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 text-xs font-semibold sm:px-3.5"
                  >
                    <TrendingUp size={14} className="hidden xl:inline-flex" />
                    Investir
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={onInvestorClick}
                    className="btn-gold-bright inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 text-xs font-semibold sm:px-3.5"
                  >
                    <TrendingUp size={14} className="hidden xl:inline-flex" />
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
