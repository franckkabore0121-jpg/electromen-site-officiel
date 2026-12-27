import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import CartDrawer from './components/CartDrawer'
import FloatingCatalogBar from './components/FloatingCatalogBar'
import Header from './components/Header'
import HeroShowcase from './components/HeroShowcase'
import InfoSection from './components/InfoSection'
import OfflineBanner from './components/OfflineBanner'
import ProductCard from './components/ProductCard'
import ProductCarousel from './components/ProductCarousel'
import ProductGridSkeleton from './components/ProductCardSkeleton'
import ProductModal from './components/ProductModal'
import SiteFooter from './components/SiteFooter'
import {
  fallbackAcademicResources,
  fallbackStores,
} from './data/publicSpaces'
import { APP_INVEST_URL } from './lib/appConfig'
import {
  buildCategoriesFromProducts,
  readCachedCatalog,
  readCachedPublicSpaces,
  writeCachedCatalog,
  writeCachedPublicSpaces,
} from './lib/catalogCache'
import {
  areInvestmentsAvailable,
  fetchCatalogProducts,
  fetchOperations,
  type OperationsState,
} from './lib/investorApi'
import { pickFeaturedProduct } from './lib/media'
import AcademicPage from './pages/AcademicPage'
import BoutiquesPage from './pages/BoutiquesPage'
import {
  fetchAcademicResources,
  fetchAcademySettings,
  fetchActiveInvestmentOperation,
  fetchPublicStores,
  fetchSiteSettings,
} from './lib/publicSpaces'
import { createOrder, fetchProducts, supabase } from './lib/supabase'
import type { CartItem, Category, Product } from './types/product'
import type {
  AcademicResource,
  AcademySettings,
  SiteSettings,
  Store as StoreSection,
  StorefrontPage,
} from './types/publicSpaces'

const cartStorageKey = 'electromen-cart-v1'
const recentlyViewedStorageKey = 'electromen-recently-viewed-v1'
type ProductFlag = 'all' | 'new' | 'models' | 'promo' | 'premium' | 'instock'

function readRecentlyViewedIds(): string[] {
  try {
    const raw = localStorage.getItem(recentlyViewedStorageKey)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string').slice(0, 12)
      : []
  } catch {
    return []
  }
}

function persistRecentlyViewedIds(ids: string[]) {
  try {
    localStorage.setItem(recentlyViewedStorageKey, JSON.stringify(ids.slice(0, 12)))
  } catch {
    // Ignore private-browsing storage errors.
  }
}

function isCartItem(value: unknown): value is CartItem {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<CartItem>
  const product = candidate.product
  return (
    Number.isInteger(candidate.quantity) &&
    (candidate.quantity ?? 0) > 0 &&
    Boolean(product) &&
    typeof product?.id === 'string' &&
    typeof product?.ref === 'string' &&
    typeof product.name === 'string' &&
    (product.brand === null || typeof product.brand === 'string') &&
    typeof product.category === 'string' &&
    typeof product.categoryLabel === 'string' &&
    typeof product.domain === 'string' &&
    typeof product.description === 'string' &&
    typeof product.price === 'number' &&
    product.price >= 0 &&
    typeof product.stock === 'number' &&
    product.stock >= 0 &&
    typeof product.image === 'string' &&
    Array.isArray(product.specs) &&
    product.specs.every(
      (spec) =>
        spec &&
        typeof spec.key === 'string' &&
        typeof spec.value === 'string',
    )
  )
}

function readSavedCart(): CartItem[] {
  try {
    const stored = localStorage.getItem(cartStorageKey)
    if (!stored) return []
    const parsed: unknown = JSON.parse(stored)
    return Array.isArray(parsed) ? parsed.filter(isCartItem) : []
  } catch (error) {
    console.error('Impossible de restaurer le panier enregistré.', error)
    return []
  }
}

function persistCart(items: CartItem[]) {
  try {
    localStorage.setItem(cartStorageKey, JSON.stringify(items))
  } catch (error) {
    console.error('Impossible d’enregistrer le panier sur cet appareil.', error)
  }
}

function getPageFromHash(): StorefrontPage {
  const hash = window.location.hash.slice(1)
  if (hash === 'boutiques' || hash === 'academique') return hash
  if (hash === 'investissement') {
    // No investment page on the website: rewrite hash back to accueil cleanly.
    window.history.replaceState(window.history.state, '', '#accueil')
    return 'accueil'
  }
  return 'accueil'
}

export default function App() {
  const initialCatalogRef = useRef(readCachedCatalog())
  const initialSpacesRef = useRef(readCachedPublicSpaces())

  const [catalog, setCatalog] = useState<{ categories: Category[]; products: Product[] }>(() =>
    initialCatalogRef.current
      ? {
          categories: initialCatalogRef.current.categories,
          products: initialCatalogRef.current.products,
        }
      : { categories: [], products: [] },
  )
  const [isLoading, setIsLoading] = useState(() => !initialCatalogRef.current)
  const [catalogError, setCatalogError] = useState<string | null>(null)
  const [catalogRetryKey, setCatalogRetryKey] = useState(0)
  const [publicRetryKey, setPublicRetryKey] = useState(0)
  const [search, setSearch] = useState('')
  const [activeCategory, setActiveCategory] = useState('Toutes')
  const [activeFlag, setActiveFlag] = useState<ProductFlag>('all')
  const [cartItems, setCartItems] = useState<CartItem[]>(readSavedCart)
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(readRecentlyViewedIds)
  const [isCartOpen, setIsCartOpen] = useState(false)
  const [currentPage, setCurrentPage] = useState<StorefrontPage>(getPageFromHash)
  const [pendingBoutiqueKey, setPendingBoutiqueKey] = useState<string | null>(null)
  const [stores, setStores] = useState<StoreSection[]>(() =>
    initialSpacesRef.current?.stores.length ? initialSpacesRef.current.stores : fallbackStores,
  )
  const [academicResources, setAcademicResources] = useState<AcademicResource[]>(() =>
    initialSpacesRef.current?.academicResources.length
      ? initialSpacesRef.current.academicResources
      : fallbackAcademicResources,
  )
  const [isPublicContentLoading, setIsPublicContentLoading] = useState(
    () => Boolean(supabase) && !initialSpacesRef.current,
  )
  const [operations, setOperations] = useState<OperationsState | null>(null)
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(
    () => initialSpacesRef.current?.siteSettings ?? null,
  )
  const [academySettings, setAcademySettings] = useState<AcademySettings | null>(null)
  const [isAcademySettingsLoading, setIsAcademySettingsLoading] = useState(Boolean(supabase))
  const [hasActiveSupabaseOperation, setHasActiveSupabaseOperation] = useState(false)

  // Afficher le bouton « Investir » dès qu’une opération active est présente (Supabase, API ou site_settings).
  const investmentsOpen = Boolean(
    hasActiveSupabaseOperation ||
      areInvestmentsAvailable(operations) ||
      siteSettings?.investmentsOpen === true,
  )

  const handleInvestorClick = useCallback(() => {
    if (!investmentsOpen) return
    window.location.assign(APP_INVEST_URL)
  }, [investmentsOpen])

  const refreshOperations = useCallback(async () => {
    try {
      const next = await fetchOperations()
      setOperations(next)
    } catch {
      // Keep UI responsive if remote operations API is unreachable.
    }
  }, [])

  useEffect(() => {
    void refreshOperations()
  }, [refreshOperations])

  useEffect(() => {
    const updatePage = () => setCurrentPage(getPageFromHash())
    window.addEventListener('hashchange', updatePage)
    return () => window.removeEventListener('hashchange', updatePage)
  }, [])

  useEffect(() => {
    if (isLoading) return
    const sharedRef = new URLSearchParams(window.location.search).get('product')
    if (!sharedRef) return

    const product = catalog.products.find((item) => item.ref === sharedRef || item.id === sharedRef)
    if (!product) return

    setCurrentPage('accueil')
    setSelectedProduct(product)
    const url = new URL(window.location.href)
    url.searchParams.delete('product')
    url.hash = 'accueil'
    window.history.replaceState(window.history.state, '', url)
  }, [catalog.products, isLoading])

  const navigateTo = (page: StorefrontPage) => {
    if (page === 'investissement') {
      handleInvestorClick()
      return
    }
    if (window.location.hash !== `#${page}`) window.location.hash = page
    setCurrentPage(page)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const refreshAcademySettingsLive = useCallback(async () => {
    if (!supabase) return
    try {
      const next = await fetchAcademySettings()
      setAcademySettings(next)
    } catch {
      // Keep UI responsive.
    } finally {
      setIsAcademySettingsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (currentPage === 'academique') {
      void refreshAcademySettingsLive()
    }
  }, [currentPage, refreshAcademySettingsLive])

  useEffect(() => {
    if (!supabase) return

    let isMounted = true
    const loadPublicContent = async () => {
      const [storeResult, academicResult, academySettingsResult, settingsResult, operationsResult] =
        await Promise.allSettled([
          fetchPublicStores(),
          fetchAcademicResources(),
          fetchAcademySettings(),
          fetchSiteSettings(),
          fetchActiveInvestmentOperation(),
        ])

      if (!isMounted) return

      if (storeResult.status === 'fulfilled') {
        setStores(storeResult.value)
        writeCachedPublicSpaces({ stores: storeResult.value })
      } else {
        console.error('Impossible de charger les boutiques publiques.', storeResult.reason)
      }

      if (academicResult.status === 'fulfilled') {
        setAcademicResources(academicResult.value)
        writeCachedPublicSpaces({ academicResources: academicResult.value })
      } else {
        console.error('Impossible de charger les ressources académiques.', academicResult.reason)
      }

      if (academySettingsResult.status === 'fulfilled') {
        setAcademySettings(academySettingsResult.value)
      }
      setIsAcademySettingsLoading(false)

      if (settingsResult.status === 'fulfilled') {
        setSiteSettings(settingsResult.value)
        writeCachedPublicSpaces({ siteSettings: settingsResult.value })
      }

      if (operationsResult.status === 'fulfilled') {
        setHasActiveSupabaseOperation(operationsResult.value.hasActiveOperation)
        return operationsResult.value.availableTables
      }

      setIsPublicContentLoading(false)
      return [] as string[]
    }

    let investmentChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null
    const client = supabase
    const spacesTimer = { current: undefined as number | undefined }
    const scheduleSpacesRefresh = () => {
      if (spacesTimer.current !== undefined) window.clearTimeout(spacesTimer.current)
      spacesTimer.current = window.setTimeout(() => {
        spacesTimer.current = undefined
        void loadPublicContent().then(() => {
          if (isMounted) setIsPublicContentLoading(false)
        })
      }, 200)
    }

    void loadPublicContent().then((availableInvestmentTables) => {
      if (!isMounted) return
      setIsPublicContentLoading(false)
      if (!client || !availableInvestmentTables || availableInvestmentTables.length === 0) return

      let channel = client.channel('investment-operations-realtime')
      for (const table of availableInvestmentTables) {
        channel = channel.on(
          'postgres_changes',
          { event: '*', schema: 'public', table },
          scheduleSpacesRefresh,
        )
      }
      investmentChannel = channel.subscribe()
    })

    const spacesChannel = client
      ? client
          .channel('public-spaces-realtime')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'stores' },
            scheduleSpacesRefresh,
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'academic_resources' },
            scheduleSpacesRefresh,
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'academy_settings' },
            scheduleSpacesRefresh,
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'app_contents' },
            scheduleSpacesRefresh,
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'site_settings' },
            scheduleSpacesRefresh,
          )
          .subscribe((status, error) => {
            if (isMounted && (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT')) {
              console.error('La mise à jour en temps réel des espaces publics a échoué.', error)
            }
          })
      : null

    return () => {
      isMounted = false
      if (spacesTimer.current !== undefined) window.clearTimeout(spacesTimer.current)
      if (client && spacesChannel) {
        void client.removeChannel(spacesChannel).catch((error: unknown) => {
          console.error('Impossible de fermer l’abonnement aux espaces publics.', error)
        })
      }
      if (client && investmentChannel) {
        void client.removeChannel(investmentChannel).catch((error: unknown) => {
          console.error('Impossible de fermer l’abonnement aux opérations d’investissement.', error)
        })
      }
    }
  }, [publicRetryKey])

  useEffect(() => {
    const client = supabase
    let isMounted = true
    let latestRequest = 0
    let refreshTimer: number | undefined
    const controller = new AbortController()
    const hasWarmCache = catalogRetryKey === 0 && Boolean(initialCatalogRef.current?.products.length)
    if (!hasWarmCache) {
      setIsLoading(true)
    }
    setCatalogError(null)

    const applyProducts = (remoteProducts: Product[]) => {
      const activeProducts = remoteProducts.filter(
        (product) => !product.isDeleted && !product.deletedAt,
      )
      const categories = buildCategoriesFromProducts(activeProducts)
      setCatalog({ products: activeProducts, categories })
      writeCachedCatalog(activeProducts, categories)
      if (activeProducts.length > 0) {
        const activeIds = new Set(activeProducts.map((product) => product.id))
        setCartItems((currentItems) => {
          const nextItems = currentItems.filter((item) => activeIds.has(item.product.id))
          if (nextItems.length === currentItems.length) return currentItems
          persistCart(nextItems)
          return nextItems
        })
      }
    }

    const loadCatalog = async () => {
      const requestId = ++latestRequest

      try {
        let remoteProducts: Product[] = []

        if (client) {
          try {
            remoteProducts = await fetchProducts()
          } catch (supaError) {
            console.warn('[siteSupabase] Lecture directe products échouée, repli API.', supaError)
          }
        }

        if (remoteProducts.length === 0) {
          remoteProducts = await fetchCatalogProducts(controller.signal)
        }

        if (!isMounted || requestId !== latestRequest) return

        applyProducts(remoteProducts)
        setCatalogError(null)
      } catch (error) {
        if (!isMounted || requestId !== latestRequest || controller.signal.aborted) return
        console.error('Impossible de charger le catalogue.', error)
        if (!initialCatalogRef.current?.products.length) {
          applyProducts([])
        }
        setCatalogError(null)
      } finally {
        if (isMounted && requestId === latestRequest) setIsLoading(false)
      }
    }

    const channel = client
      ? client
          .channel('catalog-products')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'products' },
            () => {
              if (refreshTimer !== undefined) window.clearTimeout(refreshTimer)
              refreshTimer = window.setTimeout(() => {
                refreshTimer = undefined
                void loadCatalog()
              }, 200)
            },
          )
          .subscribe((status, error) => {
            if (isMounted && (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT')) {
              console.error('La mise à jour en temps réel du catalogue a échoué.', error)
            }
          })
      : null

    void loadCatalog()

    return () => {
      isMounted = false
      controller.abort()
      if (refreshTimer !== undefined) window.clearTimeout(refreshTimer)
      if (client && channel) {
        void client.removeChannel(channel).catch((error: unknown) => {
          console.error('Impossible de fermer l’abonnement au catalogue.', error)
        })
      }
    }
  }, [catalogRetryKey])

  useEffect(() => {
    persistCart(cartItems)
  }, [cartItems])

  const filteredProducts = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('fr')
    const base = catalog.products.filter((product) => {
      const matchesCategory =
        activeCategory === 'Toutes' || product.category === activeCategory
      const matchesFlag =
        activeFlag === 'all' ||
        (activeFlag === 'promo' &&
          (product.isPromo ||
            product.isFlashSale ||
            (product.oldPrice !== null && product.oldPrice > product.price))) ||
        (activeFlag === 'premium' && product.isPremium) ||
        (activeFlag === 'new' && (product.isNew || product.isNewArrival)) ||
        (activeFlag === 'models' &&
          (Boolean(product.ref) || product.specs.length > 0 || product.isFeaturedOnHome)) ||
        (activeFlag === 'instock' && product.inStock && product.stock > 0)
      const matchesSearch =
        !normalizedSearch ||
        [
          product.name,
          product.ref,
          product.brand ?? '',
          product.category,
          product.categoryLabel,
          product.domain,
          product.description,
          ...product.specs.flatMap((spec) => [spec.key, spec.value]),
        ].some((value) =>
          value.toLocaleLowerCase('fr').includes(normalizedSearch),
        )
      return matchesCategory && matchesFlag && matchesSearch
    })

    return base
  }, [activeCategory, activeFlag, catalog.products, search])

  const featuredProduct = useMemo(
    () => pickFeaturedProduct(catalog.products),
    [catalog.products],
  )
  const catalogSectionRef = useRef<HTMLElement | null>(null)

  const handleInspectProduct = useCallback((product: Product) => {
    setSelectedProduct(product)
    setRecentlyViewedIds((current) => {
      const next = [product.id, ...current.filter((id) => id !== product.id)].slice(0, 12)
      persistRecentlyViewedIds(next)
      return next
    })
  }, [])

  const scrollToCatalog = useCallback(() => {
    window.setTimeout(() => {
      catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 60)
  }, [])

  const showcaseSections = useMemo(() => {
    const all = catalog.products
    if (all.length === 0) {
      return {
        newProducts: [] as Product[],
        flagshipModels: [] as Product[],
        discoverToday: [] as Product[],
        bestDeals: [] as Product[],
        proSelection: [] as Product[],
        recentlyViewed: [] as Product[],
        moreChoices: [] as Product[],
      }
    }

    const byDateDesc = [...all].sort((a, b) => {
      const timeA = Date.parse(b.updatedAt || b.createdAt || '') || 0
      const timeB = Date.parse(a.updatedAt || a.createdAt || '') || 0
      return timeA - timeB
    })

    const flaggedNew = all.filter((p) => p.isNew || p.isNewArrival)
    const newProducts = (flaggedNew.length >= 4 ? flaggedNew : byDateDesc).slice(0, 16)

    const flaggedModels = all.filter(
      (p) => p.isPremium || p.isFeaturedOnHome || p.specs.length > 0,
    )
    const flagshipModels = (flaggedModels.length >= 4 ? flaggedModels : all).slice(0, 16)

    const flaggedDiscover = all.filter((p) => p.inStock && p.stock > 0)
    const discoverToday = (flaggedDiscover.length >= 4 ? flaggedDiscover : all)
      .slice()
      .reverse()
      .slice(0, 16)

    const flaggedDeals = all.filter(
      (p) =>
        p.isFlashSale ||
        p.isPromo ||
        (p.oldPrice !== null && p.oldPrice > p.price) ||
        Boolean(p.flashSaleDiscountPercent && p.flashSaleDiscountPercent > 0),
    )
    const bestDeals = (
      flaggedDeals.length >= 3
        ? flaggedDeals
        : [...all].filter((p) => p.price > 0).sort((a, b) => a.price - b.price)
    ).slice(0, 16)

    const proSelection = [...all]
      .filter((p) => p.price > 0)
      .sort((a, b) => b.price - a.price)
      .slice(0, 16)

    const productMap = new Map(all.map((p) => [p.id, p]))
    const viewed = recentlyViewedIds
      .map((id) => productMap.get(id))
      .filter((item): item is Product => Boolean(item))
    const viewedIds = new Set(viewed.map((p) => p.id))
    const filler = all.filter((p) => !viewedIds.has(p.id))
    const recentlyViewed = [...viewed, ...filler].slice(0, 16)

    const usedIds = new Set([...newProducts, ...flagshipModels].slice(0, 10).map((p) => p.id))
    const remaining = all.filter((p) => !usedIds.has(p.id))
    const moreChoices = (remaining.length >= 4 ? remaining : all).slice(0, 20)

    return {
      newProducts,
      flagshipModels,
      discoverToday,
      bestDeals,
      proSelection,
      recentlyViewed,
      moreChoices,
    }
  }, [catalog.products, recentlyViewedIds])

  const showHomeCarousels =
    currentPage === 'accueil' &&
    search.trim().length === 0 &&
    activeFlag === 'all' &&
    activeCategory === 'Toutes'

  const resetFilters = () => {
    setSearch('')
    setActiveCategory('Toutes')
    setActiveFlag('all')
  }

  const addToCart = (product: Product, quantity = 1) => {
    if (!product.inStock || product.stock <= 0 || quantity <= 0) return
    setCartItems((currentItems) => {
      const existingItem = currentItems.find((item) => item.product.id === product.id)
      const currentQuantity = existingItem?.quantity ?? 0
      const nextQuantity = Math.min(product.stock, currentQuantity + quantity)

      const nextItems = existingItem
        ? currentItems.map((item) =>
            item.product.id === product.id ? { ...item, product, quantity: nextQuantity } : item,
          )
        : [...currentItems, { product, quantity: nextQuantity }]
      persistCart(nextItems)
      return nextItems
    })
  }

  const quickOrder = (product: Product, quantity: number) => {
    addToCart(product, quantity)
    setSelectedProduct(null)
    setIsCartOpen(true)
  }

  const removeFromCart = (productId: string) => {
    setCartItems((currentItems) => {
      const nextItems = currentItems.filter((item) => item.product.id !== productId)
      persistCart(nextItems)
      return nextItems
    })
  }

  const updateCartQuantity = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(productId)
      return
    }

    setCartItems((items) => {
      const catalogProduct = catalog.products.find((item) => item.id === productId)
      const nextItems = items.map((item) => {
        if (item.product.id !== productId) return item
        const source = catalogProduct ?? item.product
        const maxStock = source.stock > 0 ? source.stock : quantity
        return { ...item, product: source, quantity: Math.min(quantity, maxStock) }
      })
      persistCart(nextItems)
      return nextItems
    })
  }

  const cartCount = cartItems.reduce((count, item) => count + item.quantity, 0)

  const submitOrder = async (customer: {
    customer_name: string
    customer_phone: string
    city: string
    delivery_mode: 'pickup' | 'delivery'
  }) => {
    if (cartItems.length === 0) throw new Error('Le panier est vide.')
    if (cartItems.some(({ product }) => product.price <= 0)) {
      throw new Error('Un prix doit être renseigné pour chaque produit avant de valider la commande.')
    }
    const order = await createOrder({
      ...customer,
      customer_name: customer.customer_name.trim(),
      customer_phone: customer.customer_phone.trim(),
      city: customer.city.trim(),
      items: cartItems.map(({ product, quantity }) => ({
        sku: product.ref || product.id,
        quantity,
        price_fcfa: product.price,
      })),
      total_fcfa: cartItems.reduce((total, item) => total + item.product.price * item.quantity, 0),
    })
    persistCart([])
    setCartItems([])
    return order.order_code
  }

  return (
    <div className="min-h-screen bg-[#FCFCFB] text-[#1C1917]">
      <Header
        currentPage={currentPage}
        onNavigate={navigateTo}
        cartCount={cartCount}
        investmentsOpen={investmentsOpen}
        investorUrl={APP_INVEST_URL}
        mobileApkUrl={siteSettings?.latestApkUrl}
        onInvestorClick={handleInvestorClick}
        onCartClick={() => setIsCartOpen(true)}
      />

      {currentPage === 'boutiques' ? (
        <BoutiquesPage
          stores={stores}
          products={catalog.products}
          isLoading={isPublicContentLoading || isLoading}
          initialBoutiqueKey={pendingBoutiqueKey}
          onInitialBoutiqueConsumed={() => setPendingBoutiqueKey(null)}
          onNavigate={navigateTo}
          onInspectProduct={handleInspectProduct}
          onAddToCart={addToCart}
          onRefresh={() => {
            setCatalogRetryKey((current) => current + 1)
            setPublicRetryKey((current) => current + 1)
            void refreshOperations()
          }}
          onSelectCategory={(category) => {
            const matchingCategory = catalog.products.find(
              (product) =>
                product.categoryLabel === category || product.category === category,
            )?.category
            setActiveCategory(matchingCategory ?? category)
            setActiveFlag('all')
            setSearch('')
          }}
        />
      ) : currentPage === 'academique' ? (
        <AcademicPage
          resources={academicResources}
          academySettings={academySettings}
          isSettingsLoading={isAcademySettingsLoading}
          isLoading={isPublicContentLoading}
          onNavigate={navigateTo}
        />
      ) : (
      <>
      <main id="accueil" className="mx-auto max-w-7xl px-4 pb-14 pt-5 sm:px-6 sm:pb-16 sm:pt-7 lg:px-8">
        <HeroShowcase
          products={catalog.products}
          featuredProduct={featuredProduct}
          isLoading={isLoading}
          productCount={catalog.products.length}
          onInspectProduct={handleInspectProduct}
          onExploreCatalog={() => {
            catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
          }}
        />

        {showHomeCarousels && catalog.products.length > 0 && (
          <div aria-label="Sélections ELECTRO-MEN">
            <ProductCarousel
              id="section-nouveautes"
              title="Nouveautés"
              subtitle="Les dernières références publiées dans nos trois boutiques"
              products={showcaseSections.newProducts}
              onAction={() => {
                setActiveFlag('new')
                setActiveCategory('Toutes')
                scrollToCatalog()
              }}
              onDetails={handleInspectProduct}
              onAdd={addToCart}
            />

            <ProductCarousel
              id="section-modeles-phares"
              title="Modèles phares"
              subtitle="Modèles demandés et fiches détaillées"
              products={showcaseSections.flagshipModels}
              onAction={() => {
                setActiveFlag('models')
                setActiveCategory('Toutes')
                scrollToCatalog()
              }}
              onDetails={handleInspectProduct}
              onAdd={addToCart}
            />

            <ProductCarousel
              id="section-decouvrir"
              title="À découvrir aujourd’hui"
              subtitle="Sélection du jour disponible immédiatement à Ouagadougou"
              products={showcaseSections.discoverToday}
              onAction={() => {
                setActiveFlag('instock')
                setActiveCategory('Toutes')
                scrollToCatalog()
              }}
              onDetails={handleInspectProduct}
              onAdd={addToCart}
            />

            <ProductCarousel
              id="section-bonnes-affaires"
              title="Les bonnes affaires"
              subtitle="Tarifs avantageux, promotions et composants accessibles"
              products={showcaseSections.bestDeals}
              onAction={() => {
                setActiveFlag('promo')
                setActiveCategory('Toutes')
                scrollToCatalog()
              }}
              onDetails={handleInspectProduct}
              onAdd={addToCart}
            />

            <ProductCarousel
              id="section-selection-pro"
              title="Sélection pro"
              subtitle="Matériel technique et équipements à forte valeur ajoutée"
              products={showcaseSections.proSelection}
              onAction={() => {
                setActiveFlag('all')
                setActiveCategory('Toutes')
                scrollToCatalog()
              }}
              onDetails={handleInspectProduct}
              onAdd={addToCart}
            />

            <ProductCarousel
              id="section-vus"
              title="Tu as vu ça ?"
              subtitle={
                recentlyViewedIds.length > 0
                  ? 'Reprenez vos dernières consultations et découvrez d’autres modèles'
                  : 'Suggestions en continu à parcourir dès maintenant'
              }
              products={showcaseSections.recentlyViewed}
              autoScroll
              onAction={scrollToCatalog}
              onDetails={handleInspectProduct}
              onAdd={addToCart}
            />

            <ProductCarousel
              id="section-encore-plus"
              title="Encore plus de choix"
              subtitle="Informatique, électronique et électrotechnique en stock"
              products={showcaseSections.moreChoices}
              onAction={scrollToCatalog}
              onDetails={handleInspectProduct}
              onAdd={addToCart}
            />
          </div>
        )}

        <section ref={catalogSectionRef} aria-label="Catalogue complet" className="scroll-mt-24">
          <div className="mb-4 flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-4 w-[3px] shrink-0 rounded-full bg-gradient-to-b from-[#F3D06B] to-[#D4AF37]"
            />
            <h2 className="text-lg font-bold tracking-tight text-[#1C1917] sm:text-xl">
              Catalogue complet
            </h2>
          </div>

          {catalogError && !isLoading && (
            <div role="alert" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-white px-4 py-3 text-sm text-slate-700">
              <p>{catalogError}</p>
              <button
                type="button"
                onClick={() => setCatalogRetryKey((current) => current + 1)}
                className="btn-gold-bright rounded-[10px] px-3.5 py-2 text-xs font-semibold"
              >
                Réessayer
              </button>
            </div>
          )}

          {isLoading && catalog.products.length === 0 ? (
            <ProductGridSkeleton count={8} />
          ) : filteredProducts.length > 0 ? (
            <div
              key={`${activeFlag}-${activeCategory}`}
              className="grid grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-4 md:grid-cols-3 lg:grid-cols-4"
            >
              {filteredProducts.map((product, index) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  index={index}
                  onDetails={handleInspectProduct}
                  onAdd={addToCart}
                />
              ))}
            </div>
          ) : catalogError && catalog.products.length === 0 ? null : (
            <div className="rounded-xl border border-dashed border-[#EAE7DF] bg-white px-6 py-16 text-center">
              <p className="font-semibold text-slate-900">
                {catalog.products.length === 0
                  ? 'Aucun produit publié pour le moment.'
                  : 'Aucun produit ne correspond à ces critères.'}
              </p>
              {catalog.products.length > 0 && (
                <>
                  <p className="mt-1 text-sm text-slate-500">Ajustez votre filtre ou votre recherche.</p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="mt-4 text-sm font-semibold text-[#8F6518] underline decoration-[#E6BE53] decoration-2 underline-offset-4 hover:text-[#1A1407]"
                  >
                    Réinitialiser les filtres
                  </button>
                </>
              )}
            </div>
          )}
        </section>
      </main>
      <InfoSection siteSettings={siteSettings} stores={stores} />
      </>
      )}
      {selectedProduct && (
        <ProductModal
          key={selectedProduct.id}
          product={selectedProduct}
          onClose={() => setSelectedProduct(null)}
          onAdd={addToCart}
          onQuickOrder={quickOrder}
        />
      )}
      {isCartOpen && (
        <CartDrawer
          items={cartItems}
          onClose={() => setIsCartOpen(false)}
          onCheckout={submitOrder}
          onQuantityChange={updateCartQuantity}
          onRemove={removeFromCart}
        />
      )}
      <FloatingCatalogBar
        currentPage={currentPage}
        categories={catalog.categories}
        products={catalog.products}
        activeCategory={activeCategory}
        onSelectProducts={() => {
          navigateTo('accueil')
          scrollToCatalog()
        }}
        onSelectCategory={(slug) => {
          setActiveCategory(slug)
          setActiveFlag('all')
          setSearch('')
          navigateTo('accueil')
          scrollToCatalog()
        }}
        onInspectProduct={handleInspectProduct}
        onOpenBoutique={(domain) => {
          setPendingBoutiqueKey(domain)
          navigateTo('boutiques')
        }}
      />
      <OfflineBanner />
      <SiteFooter onNavigate={navigateTo} />
    </div>
  )
}
