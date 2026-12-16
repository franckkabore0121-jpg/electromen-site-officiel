import { BookOpenCheck, Search, ShoppingBag, Store, TrendingUp } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { Category } from '../types/product'
import type { StorefrontPage } from '../types/publicSpaces'
import Logo from './Logo'

interface HeaderProps {
  currentPage: StorefrontPage
  onNavigate: (page: StorefrontPage) => void
  categories: Category[]
  brands: string[]
  activeCategory: string
  activeBrand: string
  onlyInStock: boolean
  priceSort: 'featured' | 'price-ascending' | 'price-descending'
  search: string
  cartCount: number
  onCategoryChange: (category: string) => void
  onBrandChange: (brand: string) => void
  onAvailabilityChange: (onlyInStock: boolean) => void
  onPriceSortChange: (sort: HeaderProps['priceSort']) => void
  onSearchChange: (search: string) => void
  onCartClick: () => void
}

export default function Header({
  currentPage,
  onNavigate,
  categories,
  brands,
  activeCategory,
  activeBrand,
  onlyInStock,
  priceSort,
  search,
  cartCount,
  onCategoryChange,
  onBrandChange,
  onAvailabilityChange,
  onPriceSortChange,
  onSearchChange,
  onCartClick,
}: HeaderProps) {
  const navigation: { page: StorefrontPage; label: string; icon: LucideIcon }[] = [
    { page: 'accueil', label: 'Catalogue', icon: ShoppingBag },
    { page: 'boutiques', label: 'Les Boutiques', icon: Store },
    { page: 'academique', label: 'Espace Académique', icon: BookOpenCheck },
    { page: 'investissement', label: 'Espace Investissement', icon: TrendingUp },
  ]

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="border-b border-slate-100 bg-slate-50">
        <p className="mx-auto max-w-7xl px-4 py-2 text-center text-[11px] font-medium tracking-wide text-slate-600 sm:px-6 sm:text-xs lg:px-8">
          <span className="font-semibold text-sky-700">Devis rapide</span>
          <span className="px-2 text-slate-300">·</span>
          Stock temps réel
          <span className="px-2 text-slate-300">·</span>
          <span className="font-semibold text-sky-700">Commande directe WhatsApp</span>
        </p>
      </div>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:flex-nowrap lg:px-8">
        <a
          href="#accueil"
          onClick={() => onNavigate('accueil')}
          className="flex shrink-0 items-center"
          aria-label="ELECTRO-MEN, accueil"
        >
          <Logo />
        </a>

        {currentPage === 'accueil' && (
        <div className="order-3 flex w-full flex-wrap gap-2 lg:order-2 lg:ml-8 lg:w-auto lg:flex-1">
          <label className="relative min-w-0 flex-1">
            <Search
              size={18}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-800/60"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Nom, référence ou marque"
              aria-label="Rechercher un produit"
              className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm text-slate-950 outline-none transition placeholder:text-slate-500 focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-500/20"
            />
          </label>
          <label className="relative w-[calc(50%-0.25rem)] shrink-0 sm:w-auto sm:min-w-36">
            <span className="sr-only">Filtrer par catégorie</span>
            <select
              value={activeCategory}
              onChange={(event) => onCategoryChange(event.target.value)}
              className="h-11 w-full appearance-none rounded-lg border border-slate-200 bg-white px-3 pr-7 text-sm text-slate-700 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
            >
              <option value="Toutes">Toutes catégories</option>
              {categories.map((category) => (
                <option key={category.slug} value={category.name}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          <label className="w-[calc(50%-0.25rem)] shrink-0 sm:w-auto sm:min-w-32">
            <span className="sr-only">Filtrer par marque</span>
            <select
              value={activeBrand}
              onChange={(event) => onBrandChange(event.target.value)}
              className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
            >
              <option value="Toutes">Toutes les marques</option>
              {brands.map((brand) => (
                <option key={brand} value={brand}>
                  {brand}
                </option>
              ))}
            </select>
          </label>
          <label className="w-[calc(50%-0.25rem)] shrink-0 sm:w-auto sm:min-w-36">
            <span className="sr-only">Trier les produits</span>
            <select
              value={priceSort}
              onChange={(event) => onPriceSortChange(event.target.value as HeaderProps['priceSort'])}
              className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
            >
              <option value="featured">Tri par défaut</option>
              <option value="price-ascending">Prix croissant</option>
              <option value="price-descending">Prix décroissant</option>
            </select>
          </label>
          <label className="inline-flex h-11 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={onlyInStock}
              onChange={(event) => onAvailabilityChange(event.target.checked)}
              className="accent-sky-600"
            />
            En stock uniquement
          </label>
        </div>
        )}

        <button
          type="button"
          onClick={onCartClick}
          className="order-2 ml-auto inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700 transition hover:border-sky-300 hover:bg-sky-50 hover:text-slate-950 lg:order-4"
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
          {navigation.map(({ page, label, icon: Icon }) => (
            <li key={page} className="shrink-0">
              <a
                href={`#${page}`}
                onClick={() => onNavigate(page)}
                aria-current={currentPage === page ? 'page' : undefined}
                className={`inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-semibold transition sm:text-sm ${
                  currentPage === page
                    ? 'bg-sky-50 text-sky-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'
                }`}
              >
                <Icon size={15} />
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  )
}
