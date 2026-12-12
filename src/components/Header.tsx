import { Search, ShoppingBag } from 'lucide-react'
import type { Category } from '../types/product'
import Logo from './Logo'

interface HeaderProps {
  categories: Category[]
  activeCategory: string
  search: string
  cartCount: number
  onCategoryChange: (category: string) => void
  onSearchChange: (search: string) => void
  onCartClick: () => void
}

export default function Header({
  categories,
  activeCategory,
  search,
  cartCount,
  onCategoryChange,
  onSearchChange,
  onCartClick,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white/95 backdrop-blur">
      <div className="bg-neutral-950 text-white">
        <p className="mx-auto max-w-7xl px-4 py-2 text-center text-[11px] font-medium tracking-wide sm:px-6 sm:text-xs lg:px-8">
          <span className="text-gold">Devis rapide</span>
          <span className="px-2 text-neutral-500">•</span>
          Stock temps réel
          <span className="px-2 text-neutral-500">•</span>
          <span className="text-gold">Commande directe WhatsApp</span>
        </p>
      </div>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:flex-nowrap lg:px-8">
        <a href="#accueil" className="flex shrink-0 items-center" aria-label="ELECTRO-MEN, accueil">
          <Logo />
        </a>

        <div className="order-3 flex w-full gap-2 lg:order-2 lg:ml-8 lg:w-auto lg:flex-1">
          <label className="relative min-w-0 flex-1">
            <Search
              size={18}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Nom, référence ou marque"
              aria-label="Rechercher un produit"
              className="h-11 w-full rounded-lg border border-neutral-200 bg-slate-50 pl-10 pr-3 text-sm text-neutral-950 outline-none transition placeholder:text-neutral-400 focus:border-gold focus:bg-white focus:ring-2 focus:ring-gold/20"
            />
          </label>
          <label className="relative w-[min(42%,190px)] shrink-0">
            <span className="sr-only">Filtrer par catégorie</span>
            <select
              value={activeCategory}
              onChange={(event) => onCategoryChange(event.target.value)}
              className="h-11 w-full appearance-none rounded-lg border border-neutral-200 bg-white px-3 pr-7 text-sm text-neutral-800 outline-none focus:border-gold focus:ring-2 focus:ring-gold/20"
            >
              <option value="Toutes">Toutes catégories</option>
              {categories.map((category) => (
                <option key={category.slug} value={category.name}>
                  {category.name}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
              ▾
            </span>
          </label>
        </div>

        <button
          type="button"
          onClick={onCartClick}
          className="order-2 ml-auto inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-neutral-200 px-3 text-sm font-semibold text-neutral-800 transition hover:border-gold hover:bg-gold/10 hover:text-neutral-950 lg:order-3"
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
