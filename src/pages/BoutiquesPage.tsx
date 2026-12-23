import {
  ArrowLeft,
  Cpu,
  LayoutGrid,
  Laptop,
  MapPin,
  MessageCircle,
  Package,
  ShoppingBag,
  Zap,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import ProductGridSkeleton from '../components/ProductCardSkeleton'
import { resolveCountryInfo } from '../lib/countries'
import { getProductImageUrl } from '../lib/media'
import type { Category, Product } from '../types/product'
import type { Store, StorefrontPage } from '../types/publicSpaces'

export interface MarketplaceBoutique {
  id: 'boutique_electronique' | 'boutique_electrotechnique' | 'boutique_informatique'
  categoryKey: string
  shortTitle: string
  title: string
  location: string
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
    location: 'Ouagadougou',
    subtitle: 'Composants, IoT, Prototypage & Capteurs',
    icon: 'memory',
    whatsapp: '22665484738',
  },
  {
    id: 'boutique_electrotechnique',
    categoryKey: 'electrotechnique',
    shortTitle: 'Électrotechnique',
    title: 'Boutique Électrotechnique Industrielle',
    location: 'Ouagadougou',
    subtitle: 'Appareillage Industriel, Puissance & Variateurs',
    icon: 'bolt',
    whatsapp: '22607315734',
  },
  {
    id: 'boutique_informatique',
    categoryKey: 'informatique',
    shortTitle: 'Informatique',
    title: 'Boutique Équipements Informatiques',
    location: 'Ouagadougou',
    subtitle: 'Matériels & Réseaux, Serveurs & Périphériques',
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

function BoutiqueLogoMedallion({ icon }: { icon: MarketplaceBoutique['icon'] }) {
  const [logoFailed, setLogoFailed] = useState(false)

  return (
    <span className="flex size-[4.75rem] items-center justify-center rounded-2xl border border-[#F0E9D6] bg-white p-2 shadow-[0_10px_26px_-18px_rgba(143,101,24,0.3)] transition-transform duration-200 ease-out group-hover:scale-105">
      {!logoFailed ? (
        <img
          src="/electromen.jpeg"
          alt=""
          width={64}
          height={64}
          decoding="async"
          fetchPriority="high"
          aria-hidden="true"
          onError={() => setLogoFailed(true)}
          className="size-full rounded-xl object-contain"
        />
      ) : (
        <span className="flex size-full items-center justify-center rounded-xl bg-[#FFFBF0] text-[#B8841E]">
          <BoutiqueIcon icon={icon} size={26} />
        </span>
      )}
    </span>
  )
}

function BoutiqueProductImage({
  product,
  fallbackIcon,
  isPriority,
}: {
  product: Product
  fallbackIcon: MarketplaceBoutique['icon']
  isPriority: boolean
}) {
  const [failed, setFailed] = useState(false)
  const src = getProductImageUrl(product)

  if (!src || failed) {
    return (
      <span className="flex size-full flex-col items-center justify-center gap-1.5 bg-white p-2 text-center">
        <span className="flex size-10 items-center justify-center rounded-xl border border-[#F0C75E]/65 bg-[#FFF9E6] text-[#C8962E]">
          <BoutiqueIcon icon={fallbackIcon} size={18} />
        </span>
        {product.categoryLabel && (
          <span className="line-clamp-1 font-mono text-[9px] font-semibold uppercase tracking-wider text-[#8F6518]">
            {product.categoryLabel}
          </span>
        )}
      </span>
    )
  }

  return (
    <span className="relative flex size-full flex-col items-center justify-center">
      <img
        src={src}
        alt={product.name}
        width={320}
        height={320}
        loading={isPriority ? 'eager' : 'lazy'}
        decoding={isPriority ? 'sync' : 'async'}
        fetchPriority={isPriority ? 'high' : 'auto'}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="relative z-[1] h-[84%] w-full select-none object-contain transition-transform duration-300 ease-out group-hover:scale-[1.04]"
      />
      <span aria-hidden="true" className="em-mirror-slice relative h-[16%] w-full overflow-hidden">
        <img
          src={src}
          alt=""
          width={320}
          height={320}
          loading={isPriority ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          className="em-mirror-img h-[525%] w-full select-none object-contain object-bottom"
        />
      </span>
    </span>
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
        className: 'border-amber-200 bg-amber-50 text-amber-800',
      }
    }
    return {
      label: `En stock (${product.stock})`,
      className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    }
  }

  const openBoutique = (boutiqueId: MarketplaceBoutique['id']) => {
    setActiveBoutiqueId(boutiqueId)
    setActiveGroup('Tout')
    window.scrollTo({ top: 0, behavior: 'smooth' })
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
          className="inline-flex items-center gap-2 text-sm font-medium text-stone-600 transition-colors hover:text-[#8F6518]"
        >
          <ArrowLeft size={16} />
          {activeBoutique ? 'Toutes les boutiques' : 'Retour au catalogue'}
        </button>

        {activeBoutique && (
          <a
            href={`https://wa.me/${activeBoutique.whatsapp}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white transition hover:border-[#F7D469] hover:bg-emerald-700"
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
              <p className="mb-2 font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[#8F6518]">
                ELECTRO-MEN / Boutiques
              </p>
              <h1 className="text-3xl font-bold tracking-tight text-[#1A1A1A] sm:text-4xl">
                Boutiques officielles
              </h1>
            </div>
            <p className="font-mono text-xs tabular-nums text-stone-600">
              {products.length} produits · {MARKETPLACE_BOUTIQUES.length} boutiques
            </p>
          </section>

          <section className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Boutiques ELECTRO-MEN">
            {MARKETPLACE_BOUTIQUES.map((boutique) => (
              <article
                key={boutique.id}
                role="button"
                tabIndex={0}
                onClick={() => openBoutique(boutique.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    openBoutique(boutique.id)
                  }
                }}
                className="em-card-shimmer group relative flex min-h-60 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[16px] border border-[var(--em-border-pearl)] bg-white px-6 py-8 text-center shadow-[0_10px_28px_-22px_rgba(26,20,7,0.2)] transition-[border-color,box-shadow,transform] duration-200 ease-out hover:-translate-y-0.5 hover:border-[var(--em-gold-bright)] hover:shadow-[0_16px_34px_-18px_rgba(217,167,58,0.34)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53]"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-[2px] origin-center scale-x-0 bg-gradient-to-r from-transparent via-[#F2CB57] to-transparent transition-transform duration-300 ease-out group-hover:scale-x-100"
                />

                <BoutiqueLogoMedallion icon={boutique.icon} />

                <h2 className="mt-4 text-lg font-extrabold tracking-tight text-[#1A1A1A] transition-colors duration-150 group-hover:text-[#8F6518]">
                  {boutique.shortTitle}
                </h2>

                <p className="mt-1.5 inline-flex items-center justify-center gap-1.5 text-sm font-medium text-stone-600">
                  <MapPin size={15} strokeWidth={1.8} className="shrink-0 text-stone-400" />
                  <span>{boutique.location}</span>
                </p>

                <p className="mt-3 max-w-[16rem] text-[13px] leading-snug text-stone-600">
                  {boutique.subtitle}
                </p>
              </article>
            ))}
          </section>
        </>
      ) : (
        <section aria-label={activeBoutique.title} className="card-filter-enter">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6DEC8] pb-5">
            <div className="flex items-start gap-3">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-[#FCE694] bg-gradient-to-br from-[#FFF6D6] via-[#F9DA74] to-[#E5B842] text-[#1A1407] shadow-[0_6px_16px_-6px_rgba(217,167,58,0.45)]">
                <BoutiqueIcon icon={activeBoutique.icon} size={22} />
              </span>
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8F6518]">
                  {activeBoutique.title}
                </p>
                <h1 className="text-2xl font-bold tracking-tight text-[#1A1A1A] sm:text-3xl">
                  {activeBoutique.shortTitle}
                </h1>
                <p className="mt-0.5 text-xs text-stone-600">{activeBoutique.subtitle}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onSelectCategory(activeBoutique.categoryKey)
                onNavigate('accueil')
              }}
              className="text-xs font-semibold text-[#8F6518] underline decoration-[#E6BE53] underline-offset-4 hover:text-[#1A1407]"
            >
              Voir dans le catalogue global
            </button>
          </div>

          {/* Smooth bright-gold filter chips with Tout first */}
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
                  className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-bold ${
                    selected ? 'btn-gold-bright' : 'btn-gold-outline'
                  }`}
                >
                  {group === 'Tout' && <LayoutGrid size={13} />}
                  {group}
                </button>
              )
            })}
          </div>

          {isLoading && displayedProducts.length === 0 ? (
            <ProductGridSkeleton count={8} />
          ) : displayedProducts.length === 0 ? (
            <div className="rounded-[16px] border border-dashed border-[var(--em-border-pearl)] bg-white px-6 py-14 text-center">
              <Package size={28} className="mx-auto text-[#C8962E]" />
              <p className="mt-2 text-sm font-semibold text-[#1A1A1A]">
                Aucun composant ou produit dans ce groupe pour le moment.
              </p>
              <button
                type="button"
                onClick={() => setActiveGroup('Tout')}
                className="btn-gold-bright mt-4 inline-flex h-9 items-center rounded-lg px-4 text-xs font-bold"
              >
                Afficher tout
              </button>
            </div>
          ) : (
            <div
              key={`${activeBoutique.id}-${activeGroup}`}
              className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4"
            >
              {displayedProducts.map((product, index) => {
                const stock = getStockBadge(product)
                const isAvailable = product.inStock && product.stock > 0
                const isPriority = index < 4
                const country = resolveCountryInfo(product.countryCode)
                return (
                  <article
                    key={product.id}
                    className={`em-card-shimmer group relative flex h-full flex-col overflow-hidden rounded-[16px] border border-[var(--em-border-pearl)] bg-white p-2.5 shadow-[0_8px_22px_-16px_rgba(26,20,7,0.18)] transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-[var(--em-gold-bright)] hover:shadow-[0_14px_28px_-16px_rgba(217,167,58,0.34)] sm:p-3.5 ${
                      isPriority ? '' : 'em-cv-card'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] origin-center scale-x-0 bg-gradient-to-r from-transparent via-[#F2CB57] to-transparent transition-transform duration-300 ease-out group-hover:scale-x-100"
                    />
                    <button
                      type="button"
                      onClick={() => onInspectProduct?.(product)}
                      className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-[12px] bg-white p-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53]"
                    >
                      {country && (
                        <span
                          title={country.name}
                          aria-label={`Origine : ${country.name}`}
                          className="absolute left-1 top-1 z-10 inline-flex h-5 min-w-5 items-center justify-center rounded border border-[var(--em-border-pearl)] bg-white/95 px-1 text-xs leading-none shadow-xs"
                        >
                          {country.flag}
                        </span>
                      )}
                      {product.isPromo && (
                        <span className="absolute right-1 top-1 z-10 rounded bg-rose-600 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                          PROMO
                        </span>
                      )}
                      <BoutiqueProductImage
                        product={product}
                        fallbackIcon={activeBoutique.icon}
                        isPriority={isPriority}
                      />
                    </button>

                    <div className="mt-2 flex flex-1 flex-col">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="truncate text-[10px] font-medium text-[#8F6518]">
                          {product.brand || activeBoutique.shortTitle}
                        </span>
                        <span
                          className={`inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 text-[9px] font-semibold sm:text-[10px] ${stock.className}`}
                        >
                          {stock.label}
                        </span>
                      </div>
                      <h3 className="mt-1 line-clamp-2 min-h-[2.2rem] text-[12px] font-semibold leading-snug text-[#1A1A1A] transition-colors group-hover:text-[#8F6518] sm:min-h-[2.4rem] sm:text-[13.5px]">
                        {product.name}
                      </h3>
                      <p className="mt-auto border-t border-[#F0ECE2] pt-2 font-mono text-[13px] font-bold tabular-nums text-[#1A1A1A] sm:text-[15px]">
                        {product.price > 0
                          ? `${product.price.toLocaleString('fr-FR')} FCFA`
                          : 'Sur devis'}
                      </p>

                      <div className="mt-2 flex items-center gap-1.5">
                        <a
                          href={`https://wa.me/${activeBoutique.whatsapp}?text=${encodeURIComponent(
                            `Bonjour ${activeBoutique.title}, je souhaite commander : ${product.name}${product.ref ? ` (${product.ref})` : ''}`,
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-lg border border-emerald-600/80 bg-emerald-600 px-2 text-[10.5px] font-bold text-white transition-colors hover:border-[#F2CB57] hover:bg-emerald-700 sm:gap-1.5 sm:text-[11.5px]"
                        >
                          <MessageCircle size={13} className="shrink-0" />
                          <span className="truncate">
                            <span className="sm:hidden">WhatsApp</span>
                            <span className="hidden sm:inline">Commander WhatsApp</span>
                          </span>
                        </a>
                        {onAddToCart && (
                          <button
                            type="button"
                            disabled={!isAvailable}
                            onClick={() => onAddToCart(product)}
                            aria-label={`Ajouter ${product.name} au panier`}
                            className={`inline-flex size-9 shrink-0 items-center justify-center rounded-lg disabled:opacity-40 ${
                              isAvailable ? 'btn-gold-bright' : 'btn-gold-outline'
                            }`}
                          >
                            <ShoppingBag size={14} />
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
