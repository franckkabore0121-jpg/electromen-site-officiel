import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LayoutGrid, List, Search, Store } from 'lucide-react'
import CartDrawer from './components/CartDrawer'
import Header from './components/Header'
import HeroShowcase from './components/HeroShowcase'
import OfflineBanner from './components/OfflineBanner'
import ProductCard from './components/ProductCard'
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
type ProductFlag = 'all' | 'premium' | 'promo' | 'new'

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
  const [isCartOpen, setIsCartOpen] = useState(false)
  const [currentPage, setCurrentPage] = useState<StorefrontPage>(getPageFromHash)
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
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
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
    return catalog.products.filter((product) => {
      const matchesCategory =
        activeCategory === 'Toutes' || product.category === activeCategory
      const matchesFlag =
        activeFlag === 'all' ||
        (activeFlag === 'promo' && (product.isPromo || product.isFlashSale)) ||
        (activeFlag === 'premium' && product.isPremium) ||
        (activeFlag === 'new' && (product.isNew || product.isNewArrival))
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
  }, [activeCategory, activeFlag, catalog.products, search])

  const featuredProduct = useMemo(
    () => pickFeaturedProduct(catalog.products),
    [catalog.products],
  )
  const catalogSectionRef = useRef<HTMLElement | null>(null)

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
        search={search}
        searchResultCount={filteredProducts.length}
        cartCount={cartCount}
        investmentsOpen={investmentsOpen}
        investorUrl={APP_INVEST_URL}
        latestApkUrl={siteSettings?.latestApkUrl ?? null}
        onInvestorClick={handleInvestorClick}
        onSearchChange={setSearch}
        onCartClick={() => setIsCartOpen(true)}
      />

      {currentPage === 'boutiques' ? (
        <BoutiquesPage
          stores={stores}
          products={catalog.products}
          isLoading={isPublicContentLoading || isLoading}
          onNavigate={navigateTo}
          onInspectProduct={setSelectedProduct}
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
          onInspectProduct={setSelectedProduct}
          onExploreCatalog={() => {
            catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
          }}
        />

        <section ref={catalogSectionRef} aria-label="Catalogue produits">
          <div className="mb-4 flex flex-col gap-3 rounded-[16px] border border-[var(--em-border-pearl)] bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <label className="relative flex-1">
              <span className="sr-only">Rechercher un produit ou une boutique</span>
              <Search
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8F671E]"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Rechercher un produit, une boutique…"
                className="h-10 w-full rounded-[10px] border border-[#EAE7DF] bg-[#FCFCFB] pl-9 pr-3 text-[13px] text-[#1C1917] outline-none transition placeholder:text-stone-400 focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#F3D06B]/30"
              />
            </label>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0" role="tablist" aria-label="Filtres rapides">
              {(
                [
                  { id: 'all', label: 'Tous' },
                  { id: 'premium', label: 'Premium' },
                  { id: 'promo', label: 'Promos' },
                  { id: 'new', label: 'Nouveautés' },
                ] as const
              ).map((filter) => {
                const selected = activeFlag === filter.id
                return (
                  <button
                    key={filter.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => {
                      setActiveFlag(filter.id)
                      if (filter.id === 'all') setActiveCategory('Toutes')
                    }}
                    className={`inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-[10px] px-3.5 text-xs font-semibold ${
                      selected ? 'btn-gold-bright' : 'btn-gold-outline'
                    }`}
                  >
                    {filter.label}
                  </button>
                )
              })}

              <button
                type="button"
                onClick={() => navigateTo('boutiques')}
                className="btn-gold-outline hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 text-xs font-semibold sm:inline-flex"
              >
                <Store size={14} className="text-[#B8841E]" />
                <span>Boutiques</span>
              </button>

              <div
                className="ml-0.5 inline-flex shrink-0 items-center rounded-[10px] border border-[#EAE7DF] bg-[#FCFCFB] p-0.5"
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
              key={`${activeFlag}-${activeCategory}-${viewMode}`}
              className={
                viewMode === 'list'
                  ? 'flex flex-col gap-3'
                  : 'grid grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-4 md:grid-cols-3 lg:grid-cols-4'
              }
            >
              {filteredProducts.map((product, index) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  index={index}
                  viewMode={viewMode}
                  onDetails={setSelectedProduct}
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
      <OfflineBanner />
      <SiteFooter onNavigate={navigateTo} />
    </div>
  )
}
