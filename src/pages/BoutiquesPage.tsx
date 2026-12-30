import {
  ArrowLeft,
  Cpu,
  LayoutGrid,
  Laptop,
  List,
  MapPin,
  MessageCircle,
  Package,
  RefreshCw,
  Search,
  Store as StoreIcon,
  SunMedium,
  X,
  Zap,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import ProductCard from '../components/ProductCard'
import ProductGridSkeleton from '../components/ProductCardSkeleton'
import { resolveRegionalInfo } from '../lib/countries'
import type { Product } from '../types/product'
import type { Store, StorefrontPage } from '../types/publicSpaces'

type BoutiqueIconKey = 'memory' | 'bolt' | 'laptop_mac' | 'energy' | 'store'

export interface MarketplaceBoutique {
  id: string
  categoryKey: string
  shortTitle: string
  title: string
  location: string
  subtitle: string
  icon: BoutiqueIconKey
  imageUrl?: string | null
  whatsapp: string
  countryCode: string
  dialCode: string
  countryName: string
  flag: string
  isOpen: boolean
  statusLabel: string
}

const DEFAULT_WHATSAPP = '22650656417'

const DEFAULT_BOUTIQUE_PRESETS: Array<{
  id: string
  categoryKey: string
  shortTitle: string
  title: string
  location: string
  subtitle: string
  icon: BoutiqueIconKey
  whatsapp: string
  countryCode: string
}> = [
  {
    id: 'boutique_electronique',
    categoryKey: 'electronique',
    shortTitle: 'Électronique',
    title: 'Boutique Composants Électroniques',
    location: 'Ouagadougou',
    subtitle: 'Composants, IoT, Prototypage & Capteurs',
    icon: 'memory',
    whatsapp: '22665484738',
    countryCode: 'BF',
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
    countryCode: 'BF',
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
    countryCode: 'BF',
  },
]

const ELECTRONIQUE_GROUPS = [
  'Microcontrôleurs & IoT',
  'Capteurs & Modules',
  'Composants passifs',
  'Alimentations & Régulation',
  'Instrumentation',
]

const ELECTROTECHNIQUE_GROUPS = [
  'Protection & Disjoncteurs',
  'Contacteurs & Relais',
  'Variateurs 380V & Moteurs',
  'Automates & Coffrets',
  'Câblage & Énergie',
]

const INFORMATIQUE_GROUPS = [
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

function sanitizeWhatsappDigits(raw?: string | null, fallback = DEFAULT_WHATSAPP): string {
  const digits = (raw ?? '').replace(/\D/g, '')
  if (digits.length >= 8 && digits.length <= 15) return digits
  return fallback.replace(/\D/g, '')
}

function resolveBoutiqueStatus(store?: Partial<Store>): { isOpen: boolean; statusLabel: string } {
  const raw = normalizeText(store?.status ?? '')
  if (
    store?.is_open === false ||
    raw.includes('ferm') ||
    raw.includes('clos') ||
    raw.includes('pause') ||
    raw.includes('maint')
  ) {
    return { isOpen: false, statusLabel: 'Fermée' }
  }
  if (raw.includes('commande') || raw.includes('rdv')) {
    return { isOpen: true, statusLabel: 'Sur commande' }
  }
  return { isOpen: true, statusLabel: 'Ouverte' }
}

function getOfficialGroups(categoryKey: string): string[] {
  const norm = normalizeText(categoryKey)
  if (norm.includes('electrotechnique')) return ELECTROTECHNIQUE_GROUPS
  if (norm.includes('informatique')) return INFORMATIQUE_GROUPS
  if (norm.includes('electronique')) return ELECTRONIQUE_GROUPS
  return []
}

function buildDynamicBoutiques(stores: Store[]): MarketplaceBoutique[] {
  const resolved: MarketplaceBoutique[] = []

  const findPreset = (categoryKey: string, title: string) => {
    const key = normalizeText(`${categoryKey} ${title}`)
    return DEFAULT_BOUTIQUE_PRESETS.find((preset) => {
      const pKey = normalizeText(preset.categoryKey)
      return key.includes(pKey) || pKey.includes(normalizeText(categoryKey))
    })
  }

  for (const preset of DEFAULT_BOUTIQUE_PRESETS) {
    const matchingStore = stores.find((store) => {
      const categoryKey = store.product_category || store.slug || store.id
      return findPreset(categoryKey, store.title)?.id === preset.id
    })

    const whatsapp = sanitizeWhatsappDigits(
      matchingStore?.whatsapp || matchingStore?.phone,
      preset.whatsapp,
    )
    const region = resolveRegionalInfo(
      matchingStore?.country_code ?? preset.countryCode,
      whatsapp,
      matchingStore?.dial_code,
    )
    const { isOpen, statusLabel } = resolveBoutiqueStatus(matchingStore)

    resolved.push({
      id: matchingStore?.id ?? preset.id,
      categoryKey: matchingStore?.product_category || preset.categoryKey,
      shortTitle: preset.shortTitle,
      title: preset.title,
      location: matchingStore?.location || preset.location,
      subtitle:
        matchingStore?.subtitle || matchingStore?.description || preset.subtitle,
      icon: preset.icon,
      imageUrl: matchingStore?.image_url ?? null,
      whatsapp,
      countryCode: region.code,
      dialCode: region.dialCode || '+226',
      countryName: region.name,
      flag: region.flag,
      isOpen,
      statusLabel,
    })
  }

  return resolved
}

function BoutiqueIcon({ icon, size = 20 }: { icon: BoutiqueIconKey; size?: number }) {
  if (icon === 'bolt') return <Zap size={size} strokeWidth={1.8} />
  if (icon === 'laptop_mac') return <Laptop size={size} strokeWidth={1.8} />
  if (icon === 'energy') return <SunMedium size={size} strokeWidth={1.8} />
  if (icon === 'store') return <StoreIcon size={size} strokeWidth={1.8} />
  return <Cpu size={size} strokeWidth={1.8} />
}

function BoutiqueLogoMedallion({
  icon,
  imageUrl,
  alt,
}: {
  icon: BoutiqueIconKey
  imageUrl?: string | null
  alt: string
}) {
  const [logoFailed, setLogoFailed] = useState(false)
  const src = !logoFailed ? imageUrl || '/electromen.jpeg' : null

  return (
    <span className="flex size-[72px] shrink-0 items-center justify-center overflow-hidden rounded-[18px] border border-[#F0EDE6] bg-white p-2 shadow-[0_10px_24px_-14px_rgba(28,25,23,0.22)] transition-transform duration-200 ease-out group-hover:scale-[1.04] sm:size-[80px]">
      {src ? (
        <img
          src={src}
          alt={alt}
          width={64}
          height={64}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setLogoFailed(true)}
          className="size-full rounded-[12px] object-contain"
        />
      ) : (
        <span className="flex size-full items-center justify-center rounded-[12px] bg-[#FFFBF0] text-[#B8841E]">
          <BoutiqueIcon icon={icon} size={26} />
        </span>
      )}
    </span>
  )
}

interface BoutiquesPageProps {
  stores: Store[]
  products: Product[]
  isLoading: boolean
  initialBoutiqueKey?: string | null
  onInitialBoutiqueConsumed?: () => void
  onNavigate: (page: StorefrontPage) => void
  onSelectCategory: (category: string) => void
  onInspectProduct: (product: Product) => void
  onAddToCart: (product: Product, quantity?: number) => void
  onRefresh?: () => void
}

export default function BoutiquesPage({
  stores,
  products,
  isLoading,
  initialBoutiqueKey,
  onInitialBoutiqueConsumed,
  onNavigate,
  onSelectCategory,
  onInspectProduct,
  onAddToCart,
  onRefresh,
}: BoutiquesPageProps) {
  const [activeBoutiqueId, setActiveBoutiqueId] = useState<string | null>(null)
  const [activeGroup, setActiveGroup] = useState<string>('Tout')
  const [boutiqueSearch, setBoutiqueSearch] = useState('')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')

  const boutiques = useMemo(() => buildDynamicBoutiques(stores), [stores])

  useEffect(() => {
    if (!initialBoutiqueKey) return
    const key = normalizeText(initialBoutiqueKey)
    const match = boutiques.find((b) =>
      normalizeText(`${b.categoryKey} ${b.shortTitle} ${b.id}`).includes(key),
    )
    if (match) {
      setActiveBoutiqueId(match.id)
      setActiveGroup('Tout')
      setBoutiqueSearch('')
    }
    onInitialBoutiqueConsumed?.()
  }, [boutiques, initialBoutiqueKey, onInitialBoutiqueConsumed])

  const activeBoutique = useMemo(
    () => boutiques.find((b) => b.id === activeBoutiqueId) ?? null,
    [boutiques, activeBoutiqueId],
  )

  const getBoutiqueProducts = (boutique: MarketplaceBoutique) => {
    const key = normalizeText(boutique.categoryKey)
    const isEnergieFallback = key.includes('energie')
    return products.filter((product) => {
      const cat = normalizeText(product.category)
      const label = normalizeText(product.categoryLabel)
      const domain = normalizeText(product.domain)
      if (cat.includes(key) || label.includes(key) || domain.includes(key)) return true
      if (isEnergieFallback) {
        const hay = normalizeText(`${product.name} ${product.description} ${label}`)
        return (
          hay.includes('solaire') ||
          hay.includes('onduleur') ||
          hay.includes('batterie') ||
          hay.includes('energie') ||
          hay.includes('maintenance') ||
          hay.includes('outillage')
        )
      }
      return false
    })
  }

  const productCountByBoutique = useMemo(() => {
    const counts = new Map<string, number>()
    for (const b of boutiques) {
      counts.set(b.id, getBoutiqueProducts(b).length)
    }
    return counts
  }, [boutiques, products])

  const boutiqueProducts = useMemo(
    () => (activeBoutique ? getBoutiqueProducts(activeBoutique) : []),
    [activeBoutique, products],
  )

  const filterGroups = useMemo(() => {
    if (!activeBoutique) return []
    const official = getOfficialGroups(activeBoutique.categoryKey)
    const dynamicSubGroups = boutiqueProducts
      .map((p) => (p.subGroupLabel || p.subGroup || '').trim())
      .filter(Boolean)
    const unique = new Set<string>([...official, ...dynamicSubGroups])
    return ['Tout', ...Array.from(unique)]
  }, [activeBoutique, boutiqueProducts])

  const displayedProducts = useMemo(() => {
    const groupTarget = activeGroup === 'Tout' ? '' : normalizeText(activeGroup)
    const searchTarget = normalizeText(boutiqueSearch)
    return boutiqueProducts.filter((product) => {
      const hay = normalizeText(
        `${product.name} ${product.brand ?? ''} ${product.ref} ${product.category} ${product.categoryLabel} ${product.subGroup ?? ''} ${product.subGroupLabel ?? ''} ${product.domain} ${product.description} ${product.specs.map((spec) => `${spec.key} ${spec.value}`).join(' ')}`,
      )
      if (groupTarget && !hay.includes(groupTarget)) return false
      if (searchTarget && !hay.includes(searchTarget)) return false
      return true
    })
  }, [activeGroup, boutiqueProducts, boutiqueSearch])

  const openBoutique = (boutiqueId: string) => {
    setActiveBoutiqueId(boutiqueId)
    setActiveGroup('Tout')
    setBoutiqueSearch('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <main className="mx-auto max-w-7xl px-4 pb-28 pt-6 sm:px-6 sm:pt-10 lg:px-8">
      {!activeBoutique ? (
        <>
          {/* Reference header mirroring screenshot: Store icon + LES BOUTIQUES + Actualiser + count */}
          <section className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE7DF] pb-4">
            <div className="flex min-w-0 items-center gap-3">
              <StoreIcon size={22} strokeWidth={1.9} className="shrink-0 text-[#D4AF37]" />
              <h1 className="text-lg font-bold tracking-tight text-[#1C1917] sm:text-2xl">
                Les Boutiques
              </h1>
              {onRefresh && (
                <button
                  type="button"
                  onClick={onRefresh}
                  className="btn-gold-outline inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold text-[#1C1917]"
                >
                  <RefreshCw
                    size={13}
                    strokeWidth={2.2}
                    className={`text-[#C8962E] ${isLoading ? 'animate-spin' : ''}`}
                  />
                  <span>Actualiser</span>
                </button>
              )}
            </div>

            <p className="font-mono text-xs tabular-nums text-stone-500">
              {boutiques.length} boutiques officielles
              <span aria-hidden="true" className="mx-1.5 text-stone-300">
                ·
              </span>
              {products.length} articles
            </p>
          </section>

          {/* Reference 3-boutique grid: faithful 2-col mobile & 3-col desktop centered cards without WhatsApp button */}
          <section
            className="mt-6 grid grid-cols-2 gap-3 sm:mt-8 sm:grid-cols-3 sm:gap-5"
            aria-label="Boutiques ELECTRO-MEN"
          >
            {boutiques.map((boutique) => {
              const count = productCountByBoutique.get(boutique.id) ?? 0

              return (
                <article
                  key={boutique.id}
                  className="em-card-shimmer group relative flex h-full flex-col overflow-hidden rounded-[20px] border border-[#EAE7DF] bg-white px-3.5 pb-4 pt-3.5 text-center shadow-[0_10px_28px_-22px_rgba(28,25,23,0.18)] transition-[border-color,box-shadow,transform] duration-200 ease-out hover:-translate-y-0.5 hover:border-[#D4AF37] hover:shadow-[0_16px_34px_-18px_rgba(176,134,34,0.28)] sm:px-5 sm:pb-5 sm:pt-4"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-[2px] origin-center scale-x-0 bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent transition-transform duration-300 ease-out group-hover:scale-x-100"
                  />

                  {/* Top row matching reference screenshot: flag badge top-left + discreet status text */}
                  <div className="flex w-full items-center justify-between gap-2">
                    <span
                      title={`${boutique.countryName} (${boutique.dialCode})`}
                      className="inline-flex h-6 items-center gap-1 rounded-[7px] border border-[#EAE7DF] bg-[#FCFCFB] px-2 text-xs font-medium text-stone-700"
                    >
                      <span aria-hidden="true" className="leading-none">
                        {boutique.flag}
                      </span>
                      <span className="hidden font-mono text-[10px] font-semibold text-stone-600 sm:inline">
                        {boutique.dialCode}
                      </span>
                    </span>

                    <span
                      className={`text-[10.5px] font-semibold ${
                        boutique.isOpen ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {boutique.statusLabel}
                    </span>
                  </div>

                  {/* Clickable centered brand showcase matching screenshot */}
                  <button
                    type="button"
                    onClick={() => openBoutique(boutique.id)}
                    className="mt-4 flex flex-1 flex-col items-center rounded-[12px] text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] sm:mt-5"
                  >
                    <BoutiqueLogoMedallion
                      icon={boutique.icon}
                      imageUrl={boutique.imageUrl}
                      alt={boutique.shortTitle}
                    />

                    <h2 className="mt-3.5 text-[15px] font-bold leading-tight tracking-tight text-[#1C1917] transition-colors group-hover:text-[#7A6126] sm:mt-4 sm:text-[17px]">
                      {boutique.shortTitle}
                    </h2>

                    <p className="mt-1.5 inline-flex items-center justify-center gap-1 text-[11.5px] font-medium text-stone-500 sm:text-xs">
                      <MapPin size={13} className="shrink-0 text-stone-400" />
                      <span>{boutique.location}</span>
                    </p>

                    <p className="mt-2 line-clamp-2 max-w-[24ch] text-[11.5px] leading-relaxed text-stone-500 sm:text-[12.5px]">
                      {boutique.subtitle}
                    </p>
                  </button>

                  <p className="mt-3 border-t border-[#F0EDE6] pt-2.5 font-mono text-[11px] tabular-nums text-stone-500">
                    {count} article{count > 1 ? 's' : ''}
                  </p>
                </article>
              )
            })}
          </section>
        </>
      ) : (
        <section aria-label={activeBoutique.title} className="card-filter-enter">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setActiveBoutiqueId(null)
                setActiveGroup('Tout')
                setBoutiqueSearch('')
              }}
              className="inline-flex items-center gap-2 text-sm font-medium text-stone-600 transition-colors hover:text-[#7A6126]"
            >
              <ArrowLeft size={16} />
              Toutes les boutiques
            </button>

            <a
              href={`https://wa.me/${activeBoutique.whatsapp}?text=${encodeURIComponent(
                `Bonjour ${activeBoutique.title}, je souhaite un renseignement.`,
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-wa-priority inline-flex h-9 items-center gap-2 rounded-[10px] px-4 text-xs font-semibold"
            >
              <MessageCircle size={15} />
              <span>Acheter</span>
            </a>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#EAE7DF] pb-5">
            <div className="flex items-start gap-3.5">
              <BoutiqueLogoMedallion
                icon={activeBoutique.icon}
                imageUrl={activeBoutique.imageUrl}
                alt={activeBoutique.shortTitle}
              />
              <div>
                <p className="text-[11px] font-medium text-[#7A6126]">
                  {activeBoutique.title}
                  <span aria-hidden="true" className="mx-1.5 text-stone-300">
                    ·
                  </span>
                  <span className={activeBoutique.isOpen ? 'text-emerald-700' : 'text-amber-700'}>
                    {activeBoutique.statusLabel}
                  </span>
                </p>
                <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-[#1C1917] sm:text-3xl">
                  {activeBoutique.shortTitle}
                </h1>
                <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-stone-500">
                  <span aria-hidden="true">{activeBoutique.flag}</span>
                  <span>{activeBoutique.location}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{activeBoutique.dialCode}</span>
                  <span aria-hidden="true" className="hidden sm:inline">
                    ·
                  </span>
                  <span className="hidden sm:inline">{activeBoutique.subtitle}</span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onSelectCategory(activeBoutique.categoryKey)
                onNavigate('accueil')
              }}
              className="text-xs font-semibold text-[#7A6126] underline decoration-[#D4AF37] underline-offset-4 hover:text-[#1A1407]"
            >
              Voir dans le catalogue global
            </button>
          </div>

          <div className="my-5 flex flex-col gap-3 rounded-[16px] border border-[var(--em-border-pearl)] bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
            <label className="relative flex-1">
              <span className="sr-only">Rechercher dans {activeBoutique.shortTitle}</span>
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8F671E]"
              />
              <input
                type="search"
                value={boutiqueSearch}
                onChange={(event) => setBoutiqueSearch(event.target.value)}
                placeholder={`Rechercher dans ${activeBoutique.shortTitle} (nom, mot-clé, catégorie)…`}
                className="h-10 w-full rounded-[10px] border border-[#EAE7DF] bg-[#FCFCFB] pl-9 pr-9 text-[13px] text-[#1C1917] outline-none transition placeholder:text-stone-400 focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#F3D06B]/30"
              />
              {boutiqueSearch && (
                <button
                  type="button"
                  onClick={() => setBoutiqueSearch('')}
                  aria-label="Effacer la recherche de la boutique"
                  className="absolute right-2 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-stone-400 transition hover:bg-[#FCF9F0] hover:text-[#1C1917]"
                >
                  <X size={13} />
                </button>
              )}
            </label>

            <span className="shrink-0 font-mono text-xs tabular-nums text-stone-500">
              {displayedProducts.length} article{displayedProducts.length > 1 ? 's' : ''}
            </span>
          </div>

          <div className="mb-5 flex items-center justify-between gap-3">
            <div
              className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1"
              role="tablist"
              aria-label="Groupes produits"
            >
              {filterGroups.map((group) => {
                const selected = activeGroup === group
                return (
                  <button
                    key={group}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveGroup(group)}
                    className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] px-3.5 text-xs font-semibold ${
                      selected ? 'btn-gold-bright' : 'btn-gold-outline'
                    }`}
                  >
                    {group === 'Tout' && <LayoutGrid size={13} />}
                    {group}
                  </button>
                )
              })}
            </div>

            <div
              className="inline-flex shrink-0 items-center rounded-[10px] border border-[#EAE7DF] bg-white p-0.5"
              role="group"
              aria-label="Mode d’affichage"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'grid'}
                aria-label="Affichage en grille"
                onClick={() => setViewMode('grid')}
                className={`inline-flex size-8 items-center justify-center rounded-[8px] transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-[#FCF4DB] text-[#1A1407]'
                    : 'text-stone-400 hover:text-stone-700'
                }`}
              >
                <LayoutGrid size={15} />
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'list'}
                aria-label="Affichage en liste"
                onClick={() => setViewMode('list')}
                className={`inline-flex size-8 items-center justify-center rounded-[8px] transition-colors ${
                  viewMode === 'list'
                    ? 'bg-[#FCF4DB] text-[#1A1407]'
                    : 'text-stone-400 hover:text-stone-700'
                }`}
              >
                <List size={15} />
              </button>
            </div>
          </div>

          {isLoading && displayedProducts.length === 0 ? (
            <ProductGridSkeleton count={8} />
          ) : displayedProducts.length === 0 ? (
            <div className="rounded-[16px] border border-dashed border-[#EAE7DF] bg-white px-6 py-14 text-center">
              <Package size={28} className="mx-auto text-[#C8962E]" />
              <p className="mt-2 text-sm font-semibold text-[#1C1917]">
                {boutiqueSearch.trim()
                  ? `Aucun produit trouvé pour « ${boutiqueSearch.trim()} » dans ${activeBoutique.shortTitle}.`
                  : 'Aucun composant ou produit dans ce groupe pour le moment.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveGroup('Tout')
                  setBoutiqueSearch('')
                }}
                className="btn-gold-bright mt-4 inline-flex h-9 items-center rounded-[10px] px-4 text-xs font-semibold"
              >
                Afficher tout
              </button>
            </div>
          ) : (
            <div
              key={`${activeBoutique.id}-${activeGroup}-${boutiqueSearch}-${viewMode}`}
              className={
                viewMode === 'list'
                  ? 'flex flex-col gap-3'
                  : 'grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4'
              }
            >
              {displayedProducts.map((product, index) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  index={index}
                  viewMode={viewMode}
                  whatsappNumber={activeBoutique.whatsapp}
                  onDetails={onInspectProduct}
                  onAdd={onAddToCart}
                />
              ))}
            </div>
          )}
        </section>
      )}
    </main>
  )
}
