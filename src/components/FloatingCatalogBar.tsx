import {
  ChevronRight,
  Cpu,
  Laptop,
  LayoutGrid,
  Package,
  Search,
  ShoppingBag,
  X,
  Zap,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { getProductImageCandidates } from '../lib/media'
import type { Category, Product } from '../types/product'
import type { StorefrontPage } from '../types/publicSpaces'

interface FloatingCatalogBarProps {
  currentPage: StorefrontPage
  categories: Category[]
  products: Product[]
  activeCategory: string
  onSelectProducts: () => void
  onSelectCategory: (categorySlug: string) => void
  onOpenBoutique?: (domain: string) => void
  onInspectProduct?: (product: Product) => void
}

type BoutiqueDomainKey = 'electronique' | 'electrotechnique' | 'informatique'

const BOUTIQUE_SECTIONS: Array<{
  key: BoutiqueDomainKey
  label: string
  icon: typeof Cpu
}> = [
  { key: 'electronique', label: 'Électronique', icon: Cpu },
  { key: 'electrotechnique', label: 'Électrotechnique', icon: Zap },
  { key: 'informatique', label: 'Informatique', icon: Laptop },
]

const PREVIEW_LIMIT = 6

function normalize(value: string): string {
  return value
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

function getBoutiqueIcon(key: string) {
  if (key === 'electrotechnique') return Zap
  if (key === 'informatique') return Laptop
  if (key === 'electronique') return Cpu
  return Package
}

function MiniProductItem({
  product,
  fallbackKey,
  onSelect,
}: {
  product: Product
  fallbackKey: string
  onSelect: () => void
}) {
  const [candidateIdx, setCandidateIdx] = useState(0)
  const candidates = getProductImageCandidates(product)
  const imgUrl = candidates[candidateIdx] ?? ''
  const Icon = getBoutiqueIcon(fallbackKey)

  return (
    <button
      type="button"
      onClick={onSelect}
      className="em-mini-product group flex min-w-0 items-center gap-2 rounded-[11px] border border-[#EAE7DF] bg-white p-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
    >
      <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-[#FAF9F6] p-1">
        {imgUrl ? (
          <img
            src={imgUrl}
            alt={product.name}
            width={40}
            height={40}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setCandidateIdx((prev) => prev + 1)}
            className="size-full select-none object-contain transition-transform duration-200 group-hover:scale-105"
          />
        ) : (
          <Icon size={16} strokeWidth={1.7} className="text-[#B8923A]" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[11.5px] font-semibold leading-tight text-[#1C1917] group-hover:text-[#7A6126]">
          {product.name}
        </span>
        <span className="mt-0.5 block truncate font-mono text-[10.5px] font-semibold tabular-nums text-[#7A6126]">
          {product.price > 0 ? `${product.price.toLocaleString('fr-FR')} F` : 'Sur devis'}
        </span>
      </span>
    </button>
  )
}

export default function FloatingCatalogBar({
  currentPage,
  products,
  activeCategory,
  onSelectProducts,
  onSelectCategory,
  onOpenBoutique,
  onInspectProduct,
}: FloatingCatalogBarProps) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [searchByBoutique, setSearchByBoutique] = useState<Record<string, string>>({})
  const [expandedBoutiques, setExpandedBoutiques] = useState<Record<string, boolean>>({})

  useEffect(() => {
    if (!drawerOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false)
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [drawerOpen])

  const groupedBoutiques = useMemo(() => {
    const sections = BOUTIQUE_SECTIONS.map((boutique) => {
      const items = products
        .filter((product) => {
          const hay = normalize(`${product.domain} ${product.category} ${product.categoryLabel}`)
          return hay.includes(boutique.key)
        })
        .sort((a, b) => {
          const gA = (a.subGroupLabel || a.subGroup || a.categoryLabel || '').trim()
          const gB = (b.subGroupLabel || b.subGroup || b.categoryLabel || '').trim()
          const cmp = gA.localeCompare(gB, 'fr')
          return cmp !== 0 ? cmp : a.name.localeCompare(b.name, 'fr')
        })
      return { ...boutique, items }
    })

    const assignedIds = new Set(sections.flatMap((section) => section.items.map((p) => p.id)))
    const unassigned = products.filter((p) => !assignedIds.has(p.id))

    if (unassigned.length > 0) {
      return [
        ...sections,
        {
          key: 'autres' as const,
          label: 'Autres articles',
          icon: Package,
          items: [...unassigned].sort((a, b) => a.name.localeCompare(b.name, 'fr')),
        },
      ]
    }
    return sections
  }, [products])

  const handleProductsClick = () => {
    setDrawerOpen(false)
    onSelectProducts()
  }

  const handleBoutiqueSearchChange = (key: string, value: string) => {
    setSearchByBoutique((prev) => ({ ...prev, [key]: value }))
  }

  const handleInspect = (product: Product) => {
    setDrawerOpen(false)
    if (onInspectProduct) {
      onInspectProduct(product)
    } else {
      onSelectCategory(product.category)
    }
  }

  const isCategoriesActive = drawerOpen || (currentPage === 'accueil' && activeCategory !== 'Toutes')

  return (
    <>
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#1C1917]/25 backdrop-blur-[2px] sm:flex sm:items-stretch sm:justify-start"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDrawerOpen(false)
          }}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Catégories et boutiques"
            className="absolute inset-x-0 bottom-0 flex max-h-[84vh] flex-col rounded-t-[24px] border-t border-[#EAE7DF] bg-white/95 p-4 pb-24 shadow-[0_-18px_48px_-18px_rgba(28,25,23,0.22)] backdrop-blur-xl sm:static sm:h-full sm:max-h-none sm:w-full sm:max-w-[460px] sm:rounded-none sm:border-r sm:border-t-0 sm:p-5 sm:pb-24 sm:shadow-[18px_0_48px_-22px_rgba(28,25,23,0.18)]"
          >
            <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-[#E5DFD2] sm:hidden" aria-hidden="true" />

            <div className="flex items-center justify-between gap-3 border-b border-[#F0EDE6] pb-3">
              <div className="flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-[10px] border border-[#E6D5A3] bg-[#FCF9F0] text-[#9A741B]">
                  <LayoutGrid size={16} strokeWidth={2} />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[#1C1917]">Catégories</h2>
                  <p className="font-mono text-[10.5px] tabular-nums text-stone-500">
                    {groupedBoutiques.filter((b) => b.items.length > 0).length} boutiques · {products.length} article{products.length > 1 ? 's' : ''}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Fermer les catégories"
                className="flex size-8 items-center justify-center rounded-[9px] border border-[#EAE7DF] text-stone-500 transition hover:bg-[#FCF9F0] hover:text-[#1C1917]"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mt-3 flex-1 space-y-4 overflow-y-auto pr-0.5">
              {groupedBoutiques.map((boutique) => {
                if (boutique.items.length === 0) return null
                const Icon = boutique.icon
                const query = searchByBoutique[boutique.key] ?? ''
                const normQuery = normalize(query)
                const filtered = normQuery
                  ? boutique.items.filter((product) => {
                      const hay = normalize(
                        `${product.name} ${product.brand ?? ''} ${product.ref} ${product.categoryLabel} ${product.subGroupLabel ?? ''} ${product.subGroup ?? ''}`,
                      )
                      return hay.includes(normQuery)
                    })
                  : boutique.items

                const isExpanded = Boolean(expandedBoutiques[boutique.key]) || Boolean(normQuery)
                const visibleItems = isExpanded ? filtered : filtered.slice(0, PREVIEW_LIMIT)
                const remainingCount = filtered.length - visibleItems.length

                // Group visible items by subGroupLabel/categoryLabel for clean classification
                const subGroups = new Map<string, Product[]>()
                for (const product of visibleItems) {
                  const groupName = (
                    product.subGroupLabel ||
                    product.subGroup ||
                    product.categoryLabel ||
                    ''
                  ).trim()
                  const key = groupName || 'Produits'
                  const list = subGroups.get(key)
                  if (list) list.push(product)
                  else subGroups.set(key, [product])
                }
                const showSubGroupHeaders = subGroups.size > 1

                return (
                  <section
                    key={boutique.key}
                    aria-label={boutique.label}
                    className="rounded-[16px] border border-[#EAE7DF] bg-[#FCFCFB] p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (boutique.key !== 'autres' && onOpenBoutique) {
                            setDrawerOpen(false)
                            onOpenBoutique(boutique.key)
                          }
                        }}
                        className="group flex min-w-0 items-center gap-2 text-left"
                      >
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-[8px] border border-[#E6D5A3] bg-white text-[#9A741B]">
                          <Icon size={14} strokeWidth={1.9} />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-bold leading-tight text-[#1C1917] group-hover:text-[#7A6126]">
                            {boutique.label}
                          </span>
                          <span className="block font-mono text-[10px] tabular-nums text-stone-500">
                            {filtered.length} article{filtered.length > 1 ? 's' : ''}
                          </span>
                        </span>
                      </button>

                      {boutique.key !== 'autres' && onOpenBoutique && (
                        <button
                          type="button"
                          onClick={() => {
                            setDrawerOpen(false)
                            onOpenBoutique(boutique.key)
                          }}
                          className="inline-flex h-7 shrink-0 items-center gap-0.5 rounded-full border border-[#E6D5A3] bg-white px-2.5 text-[11px] font-semibold text-[#7A6126] transition hover:border-[#D4AF37] hover:bg-[#FCF9F0]"
                        >
                          <span>Ouvrir</span>
                          <ChevronRight size={12} />
                        </button>
                      )}
                    </div>

                    <label className="relative mt-2 block">
                      <span className="sr-only">Rechercher dans {boutique.label}</span>
                      <Search
                        size={13}
                        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#9A741B]"
                      />
                      <input
                        type="search"
                        value={query}
                        onChange={(event) =>
                          handleBoutiqueSearchChange(boutique.key, event.target.value)
                        }
                        placeholder={`Rechercher dans ${boutique.label}…`}
                        className="h-8 w-full rounded-[9px] border border-[#EAE7DF] bg-white pl-8 pr-7 text-[12px] text-[#1C1917] outline-none transition placeholder:text-stone-400 focus:border-[#D4AF37] focus:ring-2 focus:ring-[#F3D06B]/30"
                      />
                      {query && (
                        <button
                          type="button"
                          onClick={() => handleBoutiqueSearchChange(boutique.key, '')}
                          aria-label={`Effacer la recherche dans ${boutique.label}`}
                          className="absolute right-1.5 top-1/2 flex size-5 -translate-y-1/2 items-center justify-center rounded-full text-stone-400 hover:bg-[#FCF9F0] hover:text-[#1C1917]"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </label>

                    {filtered.length === 0 ? (
                      <p className="py-3 text-center text-[11.5px] text-stone-500">
                        Aucun produit trouvé dans {boutique.label}.
                      </p>
                    ) : (
                      <div className="mt-2 space-y-2">
                        {Array.from(subGroups.entries()).map(([groupName, groupItems]) => (
                          <div key={groupName}>
                            {showSubGroupHeaders && (
                              <p className="mb-1 px-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#7A6126]">
                                {groupName}
                              </p>
                            )}
                            <div className="grid grid-cols-2 gap-1.5">
                              {groupItems.map((product) => (
                                <MiniProductItem
                                  key={product.id}
                                  product={product}
                                  fallbackKey={boutique.key}
                                  onSelect={() => handleInspect(product)}
                                />
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {!normQuery && filtered.length > PREVIEW_LIMIT && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedBoutiques((prev) => ({
                            ...prev,
                            [boutique.key]: !prev[boutique.key],
                          }))
                        }
                        className="mt-2 flex h-7 w-full items-center justify-center rounded-[9px] border border-[#EAE7DF] bg-white text-[11px] font-semibold text-[#7A6126] transition hover:border-[#D4AF37] hover:bg-[#FCF9F0]"
                      >
                        {isExpanded
                          ? 'Réduire'
                          : `Voir les ${remainingCount} autre${remainingCount > 1 ? 's' : ''}`}
                      </button>
                    )}
                  </section>
                )
              })}
            </div>
          </aside>
        </div>
      )}

      <nav
        aria-label="Navigation rapide catalogue"
        className="em-glass-bar fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full p-1.5"
        style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
      >
        <button
          type="button"
          onClick={handleProductsClick}
          aria-pressed={!isCategoriesActive}
          className={`relative z-[1] inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full px-5 text-[13px] font-semibold transition ${
            !isCategoriesActive
              ? 'btn-gold-bright'
              : 'text-[#221B0E] hover:bg-white/45 hover:text-[#1A1407]'
          }`}
        >
          <ShoppingBag size={15} strokeWidth={2} />
          <span>Produits</span>
        </button>

        <button
          type="button"
          onClick={() => setDrawerOpen((prev) => !prev)}
          aria-expanded={drawerOpen}
          aria-pressed={isCategoriesActive}
          className={`relative z-[1] inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full px-5 text-[13px] font-semibold transition ${
            isCategoriesActive
              ? 'btn-gold-bright'
              : 'text-[#221B0E] hover:bg-white/45 hover:text-[#1A1407]'
          }`}
        >
          <LayoutGrid size={15} strokeWidth={2} />
          <span>Catégories</span>
        </button>
      </nav>
    </>
  )
}
