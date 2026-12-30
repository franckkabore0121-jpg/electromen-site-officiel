import {
  BookOpenCheck,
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
  cartCount: number
  investmentsOpen?: boolean
  investorUrl?: string
  mobileApkUrl?: string | null
  onInvestorClick?: () => void
  onCartClick: () => void
}

const navigation: {
  page: StorefrontPage
  label: string
  icon: LucideIcon
}[] = [
  {
    page: 'accueil',
    label: 'Catalogue',
    icon: ShoppingBag,
  },
  {
    page: 'boutiques',
    label: 'Boutiques',
    icon: Store,
  },
  {
    page: 'academique',
    label: 'Académie',
    icon: BookOpenCheck,
  },
]

export default function Header({
  currentPage,
  onNavigate,
  cartCount,
  investmentsOpen = false,
  investorUrl,
  mobileApkUrl,
  onInvestorClick,
  onCartClick,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#EAE7DF] bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-3.5 py-2 sm:gap-2.5 sm:px-6 sm:py-2.5 lg:flex-nowrap lg:gap-5 lg:px-8">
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
          <MobileAppButton apkUrl={mobileApkUrl} />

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
