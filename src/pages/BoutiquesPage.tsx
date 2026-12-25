import {
  ArrowLeft,
  ArrowUpRight,
  Cpu,
  LayoutGrid,
  Laptop,
  List,
  MapPin,
  MessageCircle,
  Package,
  Store as StoreIcon,
  SunMedium,
  Zap,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import CartPlusIcon from '../components/CartPlusIcon'
import ProductGridSkeleton from '../components/ProductCardSkeleton'
import { resolveCountryInfo, resolveRegionalInfo } from '../lib/countries'
import { getProductImageUrl } from '../lib/media'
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
  {
    id: 'boutique_energie',
    categoryKey: 'energie',
    shortTitle: 'Énergie & Services',
    title: 'Boutique Énergie, Solaire & Maintenance',
    location: 'Ouagadougou',
    subtitle: 'Onduleurs, Solaire, Outillage & SAV Pro',
    icon: 'energy',
    whatsapp: '22650656417',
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

const ENERGIE_GROUPS = [
  'Onduleurs & Batteries',
  'Panneaux & Régulateurs solaires',
  'Outillage de mesure',
  'Accessoires & Câbles',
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

function resolveIconKey(rawIcon?: string | null, categoryKey = ''): BoutiqueIconKey {
  const hay = normalizeText(`${rawIcon ?? ''} ${categoryKey}`)
  if (hay.includes('electrotech') || hay.includes('bolt') || hay.includes('zap')) return 'bolt'
  if (hay.includes('informat') || hay.includes('laptop') || hay.includes('pc')) return 'laptop_mac'
  if (hay.includes('energ') || hay.includes('solair') || hay.includes('solar') || hay.includes('sun')) {
    return 'energy'
  }
  if (hay.includes('electron') || hay.includes('memory') || hay.includes('cpu')) return 'memory'
  return 'store'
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
  if (norm.includes('energie') || norm.includes('solaire')) return ENERGIE_GROUPS
  if (norm.includes('electronique')) return ELECTRONIQUE_GROUPS
  return []
}

function buildDynamicBoutiques(stores: Store[]): MarketplaceBoutique[] {
  const resolved: MarketplaceBoutique[] = []
  const seenKeys = new Set<string>()

  const findPreset = (categoryKey: string, title: string) => {
    const key = normalizeText(`${categoryKey} ${title}`)
    return DEFAULT_BOUTIQUE_PRESETS.find((preset) => {
      const pKey = normalizeText(preset.categoryKey)
      return key.includes(pKey) || pKey.includes(normalizeText(categoryKey))
    })
  }

  for (const store of stores) {
    const categoryKey = store.product_category || store.slug || store.id
    const normKey = normalizeText(categoryKey)
    const preset = findPreset(categoryKey, store.title)
    const whatsapp = sanitizeWhatsappDigits(
      store.whatsapp || store.phone,
      preset?.whatsapp ?? DEFAULT_WHATSAPP,
    )
    const region = resolveRegionalInfo(
      store.country_code ?? preset?.countryCode ?? 'BF',
      whatsapp,
      store.dial_code,
    )
    const { isOpen, statusLabel } = resolveBoutiqueStatus(store)

    resolved.push({
      id: store.id,
      categoryKey,
      shortTitle: store.title,
      title: preset?.title ?? store.title,
      location: store.location || preset?.location || region.name,
      subtitle: store.subtitle || store.description || preset?.subtitle || 'Catalogue officiel ELECTRO-MEN',
      icon: resolveIconKey(store.icon, `${categoryKey} ${store.title}`),
      imageUrl: store.image_url ?? null,
      whatsapp,
      countryCode: region.code,
      dialCode: region.dialCode || '+226',
      countryName: region.name,
      flag: region.flag,
      isOpen,
      statusLabel,
    })
    seenKeys.add(normKey)
    if (preset) seenKeys.add(normalizeText(preset.categoryKey))
  }

  // Keep all 4 official boutiques visible if Admin hasn't populated all 4 rows in public.stores yet.
  for (const preset of DEFAULT_BOUTIQUE_PRESETS) {
    const pKey = normalizeText(preset.categoryKey)
    if (seenKeys.has(pKey) && stores.length >= 4) continue
    if (resolved.some((b) => normalizeText(b.categoryKey).includes(pKey) || normalizeText(b.shortTitle).includes(pKey))) {
      continue
    }
    const region = resolveRegionalInfo(preset.countryCode, preset.whatsapp)
    resolved.push({
      id: preset.id,
      categoryKey: preset.categoryKey,
      shortTitle: preset.shortTitle,
      title: preset.title,
      location: preset.location,
      subtitle: preset.subtitle,
      icon: preset.icon,
      imageUrl: null,
      whatsapp: preset.whatsapp,
      countryCode: region.code,
      dialCode: region.dialCode || '+226',
      countryName: region.name,
      flag: region.flag,
      isOpen: true,
      statusLabel: 'Ouverte',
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
    <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#EAE7DF] bg-white p-2 shadow-[0_10px_24px_-18px_rgba(28,25,23,0.18)] transition-transform duration-200 ease-out group-hover:scale-[1.03]">
      {src ? (
        <img
          src={src}
          alt={alt}
          width={56}
          height={56}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setLogoFailed(true)}
          className="size-full rounded-xl object-contain"
        />
      ) : (
        <span className="flex size-full items-center justify-center rounded-xl bg-[#FFFBF0] text-[#B8841E]">
          <BoutiqueIcon icon={icon} size={24} />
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
  fallbackIcon: BoutiqueIconKey
  isPriority: boolean
}) {
  const [failed, setFailed] = useState(false)
  const src = getProductImageUrl(product)

  if (!src || failed) {
    return (
      <span className="flex size-full flex-col items-center justify-center gap-1.5 bg-white p-2 text-center">
        <span className="flex size-10 items-center justify-center rounded-xl border border-[#DFBE68]/60 bg-[#FFF9E6] text-[#B8841E]">
          <BoutiqueIcon icon={fallbackIcon} size={18} />
        </span>
        {product.categoryLabel && (
          <span className="line-clamp-1 font-mono text-[9px] font-semibold uppercase tracking-wider text-[#7A6126]">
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
  isLoading: boolean
  onNavigate: (page: StorefrontPage) => void
  onSelectCategory: (category: string) => void
  onInspectProduct?: (product: Product) => void
  onAddToCart?: (product: Product) => void
}

export default function BoutiquesPage({
  stores,
  products,
  isLoading,
  onNavigate,
  onSelectCategory,
  onInspectProduct,
  onAddToCart,
}: BoutiquesPageProps) {
  const [activeBoutiqueId, setActiveBoutiqueId] = useState<string | null>(null)
  const [activeGroup, setActiveGroup] = useState<string>('Tout')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({})

  const boutiques = useMemo(() => buildDynamicBoutiques(stores), [stores])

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
        label: `Stock : ${product.stock}`,
        className: 'border-amber-200 bg-amber-50 text-amber-800',
      }
    }
    return {
      label: 'En stock',
      className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    }
  }

  const openBoutique = (boutiqueId: string) => {
    setActiveBoutiqueId(boutiqueId)
    setActiveGroup('Tout')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleQuickAdd = (product: Product) => {
    onAddToCart?.(product)
    setAddedIds((prev) => ({ ...prev, [product.id]: true }))
    window.setTimeout(() => {
      setAddedIds((prev) => {
        const next = { ...prev }
        delete next[product.id]
        return next
      })
    }, 1400)
  }

  return (
    <main className="mx-auto max-w-7xl px-4 pb-20 pt-8 sm:px-6 sm:pt-12 lg:px-8">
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
          className="inline-flex items-center gap-2 text-sm font-medium text-stone-600 transition-colors hover:text-[#7A6126]"
        >
          <ArrowLeft size={16} />
          {activeBoutique ? 'Toutes les boutiques' : 'Retour au catalogue'}
        </button>

        {activeBoutique && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#EAE7DF] bg-white px-3 text-xs font-medium text-stone-700">
              <span aria-hidden="true">{activeBoutique.flag}</span>
              <span className="font-mono text-[11px] font-semibold text-[#1C1917]">
                {activeBoutique.dialCode}
              </span>
              <span className="hidden text-stone-400 sm:inline">·</span>
              <span className="hidden text-stone-600 sm:inline">{activeBoutique.countryName}</span>
            </span>
            <a
              href={`https://wa.me/${activeBoutique.whatsapp}?text=${encodeURIComponent(
                `Bonjour ${activeBoutique.title}, je souhaite un renseignement.`,
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-wa-clean inline-flex h-9 items-center gap-2 rounded-[10px] px-3.5 text-xs font-semibold"
            >
              <MessageCircle size={15} />
              <span>WhatsApp {activeBoutique.shortTitle}</span>
            </a>
          </div>
        )}
      </div>

      {!activeBoutique ? (
        <>
          <section className="flex flex-wrap items-end justify-between gap-4 border-b border-[#EAE7DF] pb-6">
            <div>
              <p className="mb-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A6126]">
                ELECTRO-MEN / Boutiques officielles
              </p>
              <h1 className="text-3xl font-bold tracking-tight text-[#1C1917] sm:text-4xl">
                Nos {boutiques.length} boutiques
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-stone-600">
                Accédez directement aux catalogues spécialisés, aux disponibilités en temps réel et
                au contact WhatsApp dédié de chaque boutique.
              </p>
            </div>
            <p className="rounded-full border border-[#EAE7DF] bg-white px-3.5 py-1.5 font-mono text-xs font-medium tabular-nums text-stone-600">
              {products.length} produits · {boutiques.length} boutiques
            </p>
          </section>

          <section
            className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4"
            aria-label="Boutiques ELECTRO-MEN"
          >
            {boutiques.map((boutique) => {
              const count = productCountByBoutique.get(boutique.id) ?? 0
              const waUrl = `https://wa.me/${boutique.whatsapp}?text=${encodeURIComponent(
                `Bonjour ${boutique.title}, je souhaite échanger depuis le site ELECTRO-MEN.`,
              )}`

              return (
                <article
                  key={boutique.id}
                  className="em-card-shimmer group relative flex h-full flex-col overflow-hidden rounded-[18px] border border-[#EAE7DF] bg-white p-5 text-left shadow-[0_12px_32px_-24px_rgba(28,25,23,0.2)] transition-[border-color,box-shadow,transform] duration-200 ease-out hover:-translate-y-0.5 hover:border-[#D3A93C] hover:shadow-[0_18px_38px_-20px_rgba(186,140,38,0.3)]"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-[2px] origin-center scale-x-0 bg-gradient-to-r from-transparent via-[#D3A93C] to-transparent transition-transform duration-300 ease-out group-hover:scale-x-100"
                  />

                  {/* Top row: status badge + regional indicator (+226 / BF) cleanly separated from logo */}
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold ${
                        boutique.isOpen
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`size-1.5 rounded-full ${
                          boutique.isOpen ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      />
                      {boutique.statusLabel}
                    </span>

                    <span
                      title={`${boutique.countryName} (${boutique.dialCode})`}
                      className="inline-flex items-center gap-1 rounded-full border border-[#EAE7DF] bg-[#FCFCFB] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-stone-700"
                    >
                      <span aria-hidden="true" className="text-xs leading-none">
                        {boutique.flag}
                      </span>
                      <span>{boutique.dialCode}</span>
                    </span>
                  </div>

                  {/* Clean medallion + title hierarchy */}
                  <div className="mt-5 flex items-center gap-3.5">
                    <BoutiqueLogoMedallion
                      icon={boutique.icon}
                      imageUrl={boutique.imageUrl}
                      alt={boutique.shortTitle}
                    />
                    <div className="min-w-0">
                      <h2 className="line-clamp-2 text-[17px] font-bold leading-tight tracking-tight text-[#1C1917] transition-colors group-hover:text-[#7A6126]">
                        {boutique.shortTitle}
                      </h2>
                      <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-stone-500">
                        <MapPin size={13} className="shrink-0 text-[#B8841E]" />
                        <span className="truncate">{boutique.location}</span>
                      </p>
                    </div>
                  </div>

                  <p className="mt-4 line-clamp-2 text-[13px] leading-relaxed text-stone-600">
                    {boutique.subtitle}
                  </p>

                  <div className="mt-4 flex items-center justify-between border-t border-[#F0EDE6] pt-3 text-xs">
                    <span className="text-stone-500">Catalogue</span>
                    <span className="font-mono font-semibold tabular-nums text-[#1C1917]">
                      {count} article{count > 1 ? 's' : ''}
                    </span>
                  </div>

                  {/* Unified luminous primary CTA + dynamic Admin WhatsApp */}
                  <div className="mt-4 flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openBoutique(boutique.id)}
                      className="btn-gold-bright inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[10px] px-3 text-xs font-semibold"
                    >
                      <span>Explorer</span>
                      <ArrowUpRight size={14} />
                    </button>
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Contacter ${boutique.shortTitle} sur WhatsApp (${boutique.dialCode})`}
                      title={`WhatsApp ${boutique.shortTitle} (${boutique.dialCode})`}
                      className="btn-wa-clean inline-flex size-10 shrink-0 items-center justify-center rounded-[10px]"
                    >
                      <MessageCircle size={16} />
                    </a>
                  </div>
                </article>
              )
            })}
          </section>
        </>
      ) : (
        <section aria-label={activeBoutique.title} className="card-filter-enter">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#EAE7DF] pb-5">
            <div className="flex items-start gap-3.5">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-[#DFBE68] bg-gradient-to-br from-[#FFF8DE] via-[#F7DE8C] to-[#E8C04E] text-[#1A1407] shadow-[0_6px_16px_-8px_rgba(186,140,38,0.45)]">
                <BoutiqueIcon icon={activeBoutique.icon} size={22} />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7A6126]">
                    {activeBoutique.title}
                  </p>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                      activeBoutique.isOpen
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-amber-200 bg-amber-50 text-amber-800'
                    }`}
                  >
                    {activeBoutique.statusLabel}
                  </span>
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-[#1C1917] sm:text-3xl">
                  {activeBoutique.shortTitle}
                </h1>
                <p className="mt-0.5 text-xs text-stone-600">
                  {activeBoutique.subtitle} · {activeBoutique.location}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onSelectCategory(activeBoutique.categoryKey)
                onNavigate('accueil')
              }}
              className="text-xs font-semibold text-[#7A6126] underline decoration-[#D3A93C] underline-offset-4 hover:text-[#1A1407]"
            >
              Voir dans le catalogue global
            </button>
          </div>

          <div className="my-5 flex items-center justify-between gap-3">
            <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Groupes produits">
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
                    ? 'bg-[#FAF2DC] text-[#1A1407]'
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
                    ? 'bg-[#FAF2DC] text-[#1A1407]'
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
                Aucun composant ou produit dans ce groupe pour le moment.
              </p>
              <button
                type="button"
                onClick={() => setActiveGroup('Tout')}
                className="btn-gold-bright mt-4 inline-flex h-9 items-center rounded-[10px] px-4 text-xs font-semibold"
              >
                Afficher tout
              </button>
            </div>
          ) : (
            <div
              key={`${activeBoutique.id}-${activeGroup}-${viewMode}`}
              className={
                viewMode === 'list'
                  ? 'flex flex-col gap-3'
                  : 'grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4'
              }
            >
              {displayedProducts.map((product, index) => {
                const stock = getStockBadge(product)
                const isAvailable = product.inStock && product.stock > 0
                const isPriority = index < 4
                const country = resolveCountryInfo(product.countryCode)
                const isAdded = Boolean(addedIds[product.id])
                const whatsappHref = `https://wa.me/${activeBoutique.whatsapp}?text=${encodeURIComponent(
                  `Bonjour ${activeBoutique.title}, je souhaite commander : ${product.name}${product.ref ? ` (${product.ref})` : ''}`,
                )}`

                if (viewMode === 'list') {
                  return (
                    <article
                      key={product.id}
                      className={`em-card-shimmer group relative flex items-center gap-3 overflow-hidden rounded-[16px] border border-[var(--em-border-pearl)] bg-white p-2.5 shadow-[0_8px_22px_-18px_rgba(26,20,7,0.16)] transition-[border-color,box-shadow] duration-200 hover:border-[var(--em-gold-bright)] sm:gap-5 sm:p-3.5 ${
                        isPriority ? '' : 'em-cv-card'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onInspectProduct?.(product)}
                        className="relative flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-[#F0EDE6] bg-white p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D3A93C] sm:size-28"
                      >
                        {country && (
                          <span
                            title={country.name}
                            aria-label={`Origine : ${country.name}`}
                            className="absolute left-1 top-1 z-10 inline-flex h-5 min-w-5 items-center justify-center rounded border border-[var(--em-border-pearl)] bg-white/95 px-1 text-[11px] leading-none"
                          >
                            {country.flag}
                          </span>
                        )}
                        <BoutiqueProductImage
                          product={product}
                          fallbackIcon={activeBoutique.icon}
                          isPriority={isPriority}
                        />
                      </button>

                      <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold ${stock.className}`}
                            >
                              {stock.label}
                            </span>
                            <span className="truncate text-[11px] font-medium text-[#7A6126]">
                              {product.brand || activeBoutique.shortTitle}
                            </span>
                          </div>
                          <h3 className="mt-1 line-clamp-2 text-[13.5px] font-semibold leading-snug text-[#1C1917] sm:text-[15px]">
                            {product.name}
                          </h3>
                          <p className="mt-1 font-mono text-[14px] font-bold tabular-nums text-[#1A1407] sm:text-[15.5px]">
                            {product.price > 0
                              ? `${product.price.toLocaleString('fr-FR')} FCFA`
                              : 'Sur devis'}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {onAddToCart && (
                            <button
                              type="button"
                              disabled={!isAvailable}
                              onClick={() => handleQuickAdd(product)}
                              aria-label={`Ajouter ${product.name} au panier`}
                              className={`inline-flex h-9 items-center justify-center gap-2 rounded-[10px] px-3.5 text-xs font-semibold disabled:opacity-40 ${
                                isAvailable ? 'btn-gold-bright' : 'btn-gold-outline'
                              }`}
                            >
                              <CartPlusIcon added={isAdded} size={15} />
                              <span className="hidden sm:inline">{isAdded ? 'Ajouté' : 'Ajouter'}</span>
                            </button>
                          )}
                          <a
                            href={whatsappHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Commander ${product.name} sur WhatsApp`}
                            className="btn-wa-clean inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] px-3 text-xs font-semibold"
                          >
                            <MessageCircle size={14} className="shrink-0" />
                            <span className="hidden md:inline">WhatsApp</span>
                          </a>
                        </div>
                      </div>
                    </article>
                  )
                }

                return (
                  <article
                    key={product.id}
                    className={`em-card-shimmer group relative flex h-full flex-col overflow-hidden rounded-[16px] border border-[var(--em-border-pearl)] bg-white p-2.5 shadow-[0_8px_22px_-16px_rgba(26,20,7,0.16)] transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-[var(--em-gold-bright)] hover:shadow-[0_14px_28px_-16px_rgba(186,140,38,0.3)] sm:p-3.5 ${
                      isPriority ? '' : 'em-cv-card'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] origin-center scale-x-0 bg-gradient-to-r from-transparent via-[#D3A93C] to-transparent transition-transform duration-300 ease-out group-hover:scale-x-100"
                    />
                    <button
                      type="button"
                      onClick={() => onInspectProduct?.(product)}
                      className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-[12px] bg-white p-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D3A93C]"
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
                        <span className="truncate text-[10px] font-medium text-[#7A6126]">
                          {product.brand || activeBoutique.shortTitle}
                        </span>
                        <span
                          className={`inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 text-[9px] font-semibold sm:text-[10px] ${stock.className}`}
                        >
                          {stock.label}
                        </span>
                      </div>
                      <h3 className="mt-1 line-clamp-2 min-h-[2.2rem] text-[12px] font-semibold leading-snug text-[#1C1917] transition-colors group-hover:text-[#7A6126] sm:min-h-[2.4rem] sm:text-[13.5px]">
                        {product.name}
                      </h3>
                      <p className="mt-auto border-t border-[#F0EDE6] pt-2 font-mono text-[13px] font-bold tabular-nums text-[#1A1407] sm:text-[15px]">
                        {product.price > 0
                          ? `${product.price.toLocaleString('fr-FR')} FCFA`
                          : 'Sur devis'}
                      </p>

                      <div className="mt-2 flex items-center gap-1.5">
                        {onAddToCart && (
                          <button
                            type="button"
                            disabled={!isAvailable}
                            onClick={() => handleQuickAdd(product)}
                            aria-label={`Ajouter ${product.name} au panier`}
                            className={`inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[10px] px-2.5 text-[11px] font-semibold disabled:opacity-40 sm:text-[12px] ${
                              isAvailable ? 'btn-gold-bright' : 'btn-gold-outline'
                            }`}
                          >
                            <CartPlusIcon added={isAdded} size={15} />
                            <span className="truncate">{isAdded ? 'Ajouté' : 'Ajouter'}</span>
                          </button>
                        )}
                        <a
                          href={whatsappHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Commander ${product.name} sur WhatsApp`}
                          title="Commander sur WhatsApp"
                          className={`btn-wa-clean inline-flex h-9 shrink-0 items-center justify-center rounded-[10px] ${
                            onAddToCart ? 'size-9' : 'flex-1 gap-1.5 px-3 text-xs font-semibold'
                          }`}
                        >
                          <MessageCircle size={15} className="shrink-0" />
                          {!onAddToCart && <span>WhatsApp</span>}
                        </a>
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
