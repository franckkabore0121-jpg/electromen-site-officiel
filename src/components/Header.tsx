import { Search, ShoppingBag } from 'lucide-react'
import type { Category } from '../types/product'
import Logo from './Logo'

interface HeaderProps {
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
  return (
    <header className="sticky top-0 z-30 border-b border-neutral-800/15 bg-white/95 backdrop-blur">
      <div className="bg-neutral-950 text-white">
        <p className="mx-auto max-w-7xl px-4 py-2 text-center text-[11px] font-medium tracking-wide sm:px-6 sm:text-xs lg:px-8">
          <span className="text-gold">Devis rapide</span>
          <span className="px-2 text-white/60">•</span>
          Stock temps réel
          <span className="px-2 text-white/60">•</span>
          <span className="text-gold">Commande directe WhatsApp</span>
        </p>
      </div>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:flex-nowrap lg:px-8">
        <a href="#accueil" className="flex shrink-0 items-center" aria-label="ELECTRO-MEN, accueil">
          <Logo />
        </a>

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
              className="h-11 w-full rounded-lg border border-neutral-800/15 bg-off-white pl-10 pr-3 text-sm text-neutral-950 outline-none transition placeholder:text-neutral-800/60 focus:border-gold focus:bg-white focus:ring-2 focus:ring-gold/20"
            />
          </label>
          <label className="relative w-[calc(50%-0.25rem)] shrink-0 sm:w-auto sm:min-w-36">
            <span className="sr-only">Filtrer par catégorie</span>
            <select
              value={activeCategory}
              onChange={(event) => onCategoryChange(event.target.value)}
              className="h-11 w-full appearance-none rounded-lg border border-neutral-800/15 bg-white px-3 pr-7 text-sm text-neutral-800 outline-none focus:border-gold focus:ring-2 focus:ring-gold/20"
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
              className="h-11 w-full rounded-lg border border-neutral-800/15 bg-white px-3 text-sm text-neutral-800 outline-none focus:border-gold focus:ring-2 focus:ring-gold/20"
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
              className="h-11 w-full rounded-lg border border-neutral-800/15 bg-white px-3 text-sm text-neutral-800 outline-none focus:border-gold focus:ring-2 focus:ring-gold/20"
            >
              <option value="featured">Tri par défaut</option>
              <option value="price-ascending">Prix croissant</option>
              <option value="price-descending">Prix décroissant</option>
            </select>
          </label>
          <label className="inline-flex h-11 items-center gap-2 rounded-lg border border-neutral-800/15 px-3 text-sm text-neutral-800">
            <input
              type="checkbox"
              checked={onlyInStock}
              onChange={(event) => onAvailabilityChange(event.target.checked)}
              className="accent-gold"
            />
            En stock uniquement
          </label>
        </div>

        <button
          type="button"
          onClick={onCartClick}
          className="order-2 ml-auto inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-neutral-800/15 px-3 text-sm font-semibold text-neutral-800 transition hover:border-gold hover:bg-gold/10 hover:text-neutral-950 lg:order-4"
          aria-label={`Ouvrir le panier, ${cartCount} article${cartCount > 1 ? 's' : ''}`}
        >
          <ShoppingBag size={18} />
          <span className="hidden sm:inline">Panier</span>
          <span className="flex min-w-5 items-center justify-center rounded-full bg-gold px-1.5 py-0.5 text-xs font-bold text-neutral-950">
            {cartCount}
          </span>
        </button>
      </div>
    </header>
  )
}
