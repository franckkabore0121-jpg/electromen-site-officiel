import {
  ArrowLeft,
  ArrowUpRight,
  Cpu,
  LayoutGrid,
  Laptop,
  MessageCircle,
  Package,
  ShoppingBag,
  Zap,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { getProductImageUrl } from '../lib/media'
import type { Category, Product } from '../types/product'
import type { Store, StorefrontPage } from '../types/publicSpaces'

export interface MarketplaceBoutique {
  id: 'boutique_electronique' | 'boutique_electrotechnique' | 'boutique_informatique'
  categoryKey: string
  shortTitle: string
  title: string
  subtitle: string
  icon: 'memory' | 'bolt' | 'laptop_mac'
  whatsapp: string
}

export const MARKETPLACE_BOUTIQUES: MarketplaceBoutique[] = [
  {
    id: 'boutique_electronique',
    categoryKey: 'electronique',
    shortTitle: 'Électronique',
    title: 'Boutique Composants Électroniques',
    subtitle: 'Composants, IoT & Capteurs',
    icon: 'memory',
    whatsapp: '22665484738',
  },
  {
    id: 'boutique_electrotechnique',
    categoryKey: 'electrotechnique',
    shortTitle: 'Électrotechnique',
    title: 'Boutique Électrotechnique Industrielle',
    subtitle: 'Puissance, Protection & Variateurs 380V',
    icon: 'bolt',
    whatsapp: '22607315734',
  },
  {
    id: 'boutique_informatique',
    categoryKey: 'informatique',
    shortTitle: 'Informatique',
    title: 'Boutique Équipements Informatiques',
    subtitle: 'Postes, Composants PC & Réseaux',
    icon: 'laptop_mac',
    whatsapp: '22656283526',
  },
]

export const ELECTRONIQUE_GROUPS = [
  'Microcontrôleurs & IoT',
  'Capteurs & Modules',
  'Composants passifs',
  'Alimentations & Régulation',
  'Instrumentation',
]

export const ELECTROTECHNIQUE_GROUPS = [
  'Protection & Disjoncteurs',
  'Contacteurs & Relais',
  'Variateurs 380V & Moteurs',
  'Automates & Coffrets',
  'Câblage & Énergie',
]

export const INFORMATIQUE_GROUPS = [
  'Postes & Portables',
  'Composants PC',
  'Réseaux & Wi-Fi',
  'Stockage & Sauvegarde',
  'Périphériques & Maintenance',
]

function normalizeText(value: string): string {
  return value
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

function getOfficialGroups(id: MarketplaceBoutique['id']): string[] {
  if (id === 'boutique_electronique') return ELECTRONIQUE_GROUPS
  if (id === 'boutique_electrotechnique') return ELECTROTECHNIQUE_GROUPS
  return INFORMATIQUE_GROUPS
}

function BoutiqueIcon({ icon, size = 20 }: { icon: MarketplaceBoutique['icon']; size?: number }) {
  if (icon === 'bolt') return <Zap size={size} strokeWidth={1.8} />
  if (icon === 'laptop_mac') return <Laptop size={size} strokeWidth={1.8} />
  return <Cpu size={size} strokeWidth={1.8} />
}

function ProductImage({
  product,
  fallbackIcon,
}: {
  product: Product
  fallbackIcon: MarketplaceBoutique['icon']
}) {
  const [failed, setFailed] = useState(false)
  const src = getProductImageUrl(product)

  if (!src || failed) {
    return (
      <div className="flex size-full flex-col items-center justify-center gap-1.5 rounded-lg bg-[#0B0D10] p-2 text-center">
        <span className="flex size-9 items-center justify-center rounded-lg border border-[#D4AF37]/50 bg-[#14171D] text-[#E5C168]">
          <BoutiqueIcon icon={fallbackIcon} size={18} />
        </span>
        <span className="line-clamp-1 font-mono text-[9px] font-semibold uppercase tracking-wider text-[#E5C168]">
          {product.categoryLabel || 'ELECTRO-MEN'}
        </span>
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={product.name}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="size-full select-none object-contain transition-transform duration-300 ease-out group-hover:scale-105"
    />
  )
}

interface BoutiquesPageProps {
  stores: Store[]
  products: Product[]
  categories: Category[]
  isLoading: boolean
  onNavigate: (page: StorefrontPage) => void
  onSelectCategory: (category: string) => void
  onInspectProduct?: (product: Product) => void
  onAddToCart?: (product: Product) => void
}

export default function BoutiquesPage({
  products,
  isLoading,
  onNavigate,
  onSelectCategory,
  onInspectProduct,
  onAddToCart,
}: BoutiquesPageProps) {
  const [activeBoutiqueId, setActiveBoutiqueId] = useState<MarketplaceBoutique['id'] | null>(null)
  const [activeGroup, setActiveGroup] = useState<string>('Tout')

  const activeBoutique = useMemo(
    () => MARKETPLACE_BOUTIQUES.find((b) => b.id === activeBoutiqueId) ?? null,
    [activeBoutiqueId],
  )

  const getBoutiqueProducts = (boutique: MarketplaceBoutique) => {
    const key = normalizeText(boutique.categoryKey)
    return products.filter((product) => {
      const cat = normalizeText(product.category)
      const label = normalizeText(product.categoryLabel)
      const domain = normalizeText(product.domain)
      return cat.includes(key) || label.includes(key) || domain.includes(key)
    })
  }

  const boutiqueProducts = useMemo(
    () => (activeBoutique ? getBoutiqueProducts(activeBoutique) : []),
    [activeBoutique, products],
  )

  const filterGroups = useMemo(() => {
    if (!activeBoutique) return []
    const official = getOfficialGroups(activeBoutique.id)
    const dynamicSubGroups = boutiqueProducts
      .map((p) => (p.subGroupLabel || p.subGroup || '').trim())
      .filter(Boolean)
    const unique = new Set<string>([...official, ...dynamicSubGroups])
    return ['Tout', ...Array.from(unique)]
  }, [activeBoutique, boutiqueProducts])

  const displayedProducts = useMemo(() => {
    if (activeGroup === 'Tout') return boutiqueProducts
    const target = normalizeText(activeGroup)
    return boutiqueProducts.filter((product) => {
      const hay = normalizeText(
        `${product.subGroup ?? ''} ${product.subGroupLabel ?? ''} ${product.domain} ${product.name} ${product.description}`,
      )
      return hay.includes(target)
    })
  }, [activeGroup, boutiqueProducts])

  const getStockBadge = (product: Product) => {
    const isAvailable = product.inStock && product.stock > 0
    if (!isAvailable) {
      return {
        label: 'Rupture',
        className: 'border-rose-200 bg-rose-50 text-rose-700',
      }
    }
    if (product.stock <= 3) {
      return {
        label: `Stock faible (${product.stock})`,
        className: 'border-amber-200 bg-amber-50 text-amber-700',
      }
    }
    return {
      label: `En stock (${product.stock})`,
      className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-6 sm:pt-14 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            if (activeBoutique) {
              setActiveBoutiqueId(null)
              setActiveGroup('Tout')
            } else {
              onNavigate('accueil')
            }
          }}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition-colors hover:text-[#8F671E]"
        >
          <ArrowLeft size={16} />
          {activeBoutique ? 'Toutes les boutiques' : 'Retour au catalogue'}
        </button>

        {activeBoutique && (
          <a
            href={`https://wa.me/${activeBoutique.whatsapp}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
          >
            <MessageCircle size={15} />
            WhatsApp {activeBoutique.shortTitle}
          </a>
        )}
      </div>

      {!activeBoutique ? (
        <>
          <section className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6DEC8] pb-6">
            <div>
              <p className="mb-2 font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[#8F671E]">
                ELECTRO-MEN / Boutiques
              </p>
              <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                Boutiques officielles
              </h1>
            </div>
            <p className="font-mono text-xs tabular-nums text-slate-600">
              {products.length} produits · {MARKETPLACE_BOUTIQUES.length} boutiques
            </p>
          </section>

          <section className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Boutiques ELECTRO-MEN">
            {isLoading ? (
              Array.from({ length: 3 }, (_, index) => (
                <div key={index} aria-hidden="true" className="h-56 animate-pulse rounded-xl border border-[#ECE6D6] bg-[#ffffff]" />
              ))
            ) : (
              MARKETPLACE_BOUTIQUES.map((boutique, index) => {
                const count = getBoutiqueProducts(boutique).length
                return (
                  <article
                    key={boutique.id}
                    className="group flex min-h-60 flex-col rounded-xl border border-[#E6DEC8] bg-[#ffffff] p-5 transition-[border-color,box-shadow] duration-200 hover:border-[#D4AF37] hover:shadow-md hover:shadow-slate-900/[0.05] sm:p-6"
                  >
                    <div className="flex items-start justify-between">
                      <span className="flex size-11 items-center justify-center rounded-lg border border-[#D4AF37]/50 bg-[#0B0D10] text-[#E5C168]">
                        <BoutiqueIcon icon={boutique.icon} size={20} />
                      </span>
                      <span className="font-mono text-xs font-medium tabular-nums text-slate-500">
                        0{index + 1} · {count} réf.
                      </span>
                    </div>

                    <h2 className="mt-5 text-lg font-bold tracking-tight text-slate-900">
                      {boutique.shortTitle}
                    </h2>
                    <p className="mt-0.5 text-xs font-semibold text-[#8F671E]">{boutique.title}</p>
                    <p className="mt-2 flex-1 text-sm text-slate-600">{boutique.subtitle}</p>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#ECE6D6] pt-4">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveBoutiqueId(boutique.id)
                          setActiveGroup('Tout')
                        }}
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#8F671E] transition hover:text-[#0B0D10]"
                      >
                        Ouvrir la boutique
                        <ArrowUpRight size={16} />
                      </button>
                      <a
                        href={`https://wa.me/${boutique.whatsapp}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-[#ECE6D6] bg-[#FAF8F3] px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:border-emerald-300"
                      >
                        <MessageCircle size={13} />
                        WA
                      </a>
                    </div>
                  </article>
                )
              })
            )}
          </section>
        </>
      ) : (
        <section aria-label={activeBoutique.title}>
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6DEC8] pb-5">
            <div className="flex items-start gap-3">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-[#D4AF37]/50 bg-[#0B0D10] text-[#E5C168]">
                <BoutiqueIcon icon={activeBoutique.icon} size={22} />
              </span>
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8F671E]">
                  {activeBoutique.title}
                </p>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                  {activeBoutique.shortTitle}
                </h1>
                <p className="mt-0.5 text-xs text-slate-600">{activeBoutique.subtitle}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onSelectCategory(activeBoutique.categoryKey)
                onNavigate('accueil')
              }}
              className="text-xs font-semibold text-[#8F671E] underline decoration-[#D4AF37] underline-offset-4 hover:text-[#0B0D10]"
            >
              Voir dans le catalogue global
            </button>
          </div>

          {/* Group filter chips with Tout (apps) first */}
          <div className="my-5 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Groupes produits">
            {filterGroups.map((group) => {
              const selected = activeGroup === group
              return (
                <button
                  key={group}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveGroup(group)}
                  className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-semibold transition ${
                    selected
                      ? 'border-[#D4AF37] bg-[#0B0D10] text-[#E5C168]'
                      : 'border-[#E6DEC8] bg-[#ffffff] text-slate-700 hover:border-[#D4AF37]'
                  }`}
                >
                  {group === 'Tout' && <LayoutGrid size={13} />}
                  {group}
                </button>
              )
            })}
          </div>

          {displayedProducts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E6DEC8] bg-[#ffffff] px-6 py-14 text-center">
              <Package size={28} className="mx-auto text-[#8F671E]" />
              <p className="mt-2 text-sm font-semibold text-slate-900">
                Aucun produit dans ce groupe pour le moment.
              </p>
              <button
                type="button"
                onClick={() => setActiveGroup('Tout')}
                className="mt-3 text-xs font-semibold text-[#8F671E] underline underline-offset-4"
              >
                Afficher tout
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
              {displayedProducts.map((product) => {
                const stock = getStockBadge(product)
                const isAvailable = product.inStock && product.stock > 0
                return (
                  <article
                    key={product.id}
                    className="group flex flex-col overflow-hidden rounded-xl border border-[#E6DEC8] bg-[#ffffff] p-2 transition-colors hover:border-[#D4AF37] sm:p-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onInspectProduct?.(product)}
                      className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-lg border border-[#ECE6D6] bg-[#ffffff] p-1.5 text-left"
                    >
                      {product.isPromo && (
                        <span className="absolute left-1.5 top-1.5 z-10 rounded bg-rose-600 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                          PROMO
                        </span>
                      )}
                      <ProductImage product={product} fallbackIcon={activeBoutique.icon} />
                    </button>

                    <div className="mt-2 flex flex-1 flex-col">
                      <h3 className="line-clamp-2 text-[11px] font-semibold leading-snug text-slate-900 sm:text-xs">
                        {product.name}
                      </h3>
                      <p className="mt-1 font-mono text-[11px] font-bold tabular-nums text-slate-900 sm:text-sm">
                        {product.price > 0
                          ? `${product.price.toLocaleString('fr-FR')} FCFA`
                          : 'Sur devis'}
                      </p>
                      <span
                        className={`mt-1 inline-flex w-fit items-center rounded border px-1.5 py-0.5 text-[9px] font-semibold sm:text-[10px] ${stock.className}`}
                      >
                        {stock.label}
                      </span>

                      <div className="mt-auto flex items-center gap-1 pt-2">
                        <a
                          href={`https://wa.me/${activeBoutique.whatsapp}?text=${encodeURIComponent(
                            `Bonjour ${activeBoutique.title}, je souhaite commander : ${product.name}${product.ref ? ` (${product.ref})` : ''}`,
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-600 px-1.5 text-[10px] font-semibold text-white hover:bg-emerald-700 sm:text-xs"
                        >
                          <MessageCircle size={12} />
                          <span className="hidden sm:inline">WA</span>
                        </a>
                        {onAddToCart && (
                          <button
                            type="button"
                            disabled={!isAvailable}
                            onClick={() => onAddToCart(product)}
                            aria-label={`Ajouter ${product.name} au panier`}
                            className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#E6DEC8] bg-[#FAF8F3] text-slate-900 hover:border-[#D4AF37] disabled:opacity-40"
                          >
                            <ShoppingBag size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      )}
    </main>
  )
}
