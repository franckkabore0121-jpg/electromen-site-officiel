import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import CartDrawer from './components/CartDrawer'
import Header from './components/Header'
import HeroShowcase from './components/HeroShowcase'
import ProductCard from './components/ProductCard'
import ProductModal from './components/ProductModal'
import SiteFooter from './components/SiteFooter'
import {
  fallbackAcademicResources,
  fallbackInvestmentAxes,
  fallbackStores,
} from './data/publicSpaces'
import {
  fetchCatalogProducts,
  fetchOperations,
  type InvestorSession,
  type OperationsState,
} from './lib/investorApi'
import { pickFeaturedProduct } from './lib/media'
import { useScrollReveal } from './lib/useScrollReveal'
import AcademicPage from './pages/AcademicPage'
import BoutiquesPage from './pages/BoutiquesPage'
import InvestmentPage from './pages/InvestmentPage'
import {
  fetchAcademicResources,
  fetchInvestmentAxes,
  fetchPublicStores,
} from './lib/publicSpaces'
import { createOrder, fetchProducts, supabase } from './lib/supabase'
import type { CartItem, Category, Product } from './types/product'
import type {
  AcademicResource,
  InvestmentAxis,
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

function getPageFromHash(): StorefrontPage {
  const hash = window.location.hash.slice(1)
  if (hash === 'boutiques' || hash === 'academique' || hash === 'investissement') return hash
  return 'accueil'
}

export default function App() {
  const [catalog, setCatalog] = useState<{ categories: Category[]; products: Product[] }>({
    categories: [],
    products: [],
  })
  const [isLoading, setIsLoading] = useState(true)
  const [catalogError, setCatalogError] = useState<string | null>(null)
  const [catalogRetryKey, setCatalogRetryKey] = useState(0)
  const [search, setSearch] = useState('')
  const [activeCategory, setActiveCategory] = useState('Toutes')
  const [activeFlag, setActiveFlag] = useState<ProductFlag>('all')
  const [cartItems, setCartItems] = useState<CartItem[]>(readSavedCart)
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [isCartOpen, setIsCartOpen] = useState(false)
  const [currentPage, setCurrentPage] = useState<StorefrontPage>(getPageFromHash)
  const [stores, setStores] = useState<StoreSection[]>(fallbackStores)
  const [academicResources, setAcademicResources] = useState<AcademicResource[]>(
    fallbackAcademicResources,
  )
  const [investmentAxes, setInvestmentAxes] = useState<InvestmentAxis[]>(fallbackInvestmentAxes)
  const [isPublicContentLoading, setIsPublicContentLoading] = useState(Boolean(supabase))
  const [operations, setOperations] = useState<OperationsState | null>(null)
  const [isOperationsLoading, setIsOperationsLoading] = useState(false)
  const [investorSession, setInvestorSession] = useState<InvestorSession | null>(null)

  const refreshOperations = useCallback(async () => {
    setIsOperationsLoading(true)
    try {
      const next = await fetchOperations()
      setOperations(next)
    } catch {
      // Keep UI responsive if remote operations API is unreachable.
    } finally {
      setIsOperationsLoading(false)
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
    if (window.location.hash !== `#${page}`) window.location.hash = page
    setCurrentPage(page)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  useEffect(() => {
    if (!supabase) return

    let isMounted = true
    const loadPublicContent = async () => {
      const [storeResult, academicResult, investmentResult] = await Promise.allSettled([
        fetchPublicStores(),
        fetchAcademicResources(),
        fetchInvestmentAxes(),
      ])

      if (!isMounted) return

      if (storeResult.status === 'fulfilled') {
        setStores(storeResult.value)
      } else {
        console.error('Impossible de charger les boutiques publiques.', storeResult.reason)
      }

      if (academicResult.status === 'fulfilled') {
        setAcademicResources(academicResult.value)
      } else {
        console.error('Impossible de charger les ressources académiques.', academicResult.reason)
      }

      if (investmentResult.status === 'fulfilled') {
        setInvestmentAxes(investmentResult.value)
      } else {
        console.error('Impossible de charger les axes d’investissement.', investmentResult.reason)
      }

      setIsPublicContentLoading(false)
    }

    void loadPublicContent()

    const client = supabase
    const spacesTimer = { current: undefined as number | undefined }
    const scheduleSpacesRefresh = () => {
      if (spacesTimer.current !== undefined) window.clearTimeout(spacesTimer.current)
      spacesTimer.current = window.setTimeout(() => {
        spacesTimer.current = undefined
        void loadPublicContent()
      }, 200)
    }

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
            { event: '*', schema: 'public', table: 'investment_axes' },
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
    }
  }, [])

  useEffect(() => {
    const client = supabase
    let isMounted = true
    let latestRequest = 0
    let refreshTimer: number | undefined
    const controller = new AbortController()
    setIsLoading(true)
    setCatalogError(null)

    const applyProducts = (remoteProducts: Product[]) => {
      const activeProducts = remoteProducts.filter(
        (product) => !product.isDeleted && !product.deletedAt,
      )
      setCatalog({
        products: activeProducts,
        categories: [
          ...new Map(
            activeProducts
              .filter((product) => product.category && product.categoryLabel)
              .map((product) => [
                product.category,
                { name: product.categoryLabel, slug: product.category },
              ]),
          ).values(),
        ],
      })
    }

    const loadCatalog = async () => {
      const requestId = ++latestRequest

      try {
        let remoteProducts = await fetchCatalogProducts(controller.signal)

        if (remoteProducts.length === 0 && client) {
          remoteProducts = await fetchProducts()
        }

        if (!isMounted || requestId !== latestRequest) return

        applyProducts(remoteProducts)
        setCatalogError(null)
      } catch (error) {
        if (!isMounted || requestId !== latestRequest || controller.signal.aborted) return
        console.error('Impossible de charger le catalogue.', error)
        applyProducts([])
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
    try {
      localStorage.setItem(cartStorageKey, JSON.stringify(cartItems))
    } catch (error) {
      console.error('Impossible d’enregistrer le panier sur cet appareil.', error)
    }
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
  const catalogHeaderReveal = useScrollReveal<HTMLDivElement>()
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

      if (existingItem) {
        return currentItems.map((item) =>
          item.product.id === product.id ? { ...item, quantity: nextQuantity } : item,
        )
      }

      return [...currentItems, { product, quantity: nextQuantity }]
    })
  }

  const quickOrder = (product: Product, quantity: number) => {
    addToCart(product, quantity)
    setSelectedProduct(null)
    setIsCartOpen(true)
  }

  const updateCartQuantity = (productId: string, quantity: number) => {
    const product = catalog.products.find((item) => item.id === productId)
    if (!product) return

    if (quantity <= 0) {
      setCartItems((items) => items.filter((item) => item.product.id !== productId))
      return
    }

    setCartItems((items) =>
      items.map((item) =>
        item.product.id === productId
          ? { ...item, quantity: Math.min(quantity, product.stock) }
          : item,
      ),
    )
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
    setCartItems([])
    return order.order_code
  }

  return (
    <div className="min-h-screen bg-[#FAF7EE] text-[#1A1A1A]">
      <Header
        currentPage={currentPage}
        onNavigate={navigateTo}
        search={search}
        searchResultCount={filteredProducts.length}
        cartCount={cartCount}
        onSearchChange={setSearch}
        onCartClick={() => setIsCartOpen(true)}
      />

      {currentPage === 'boutiques' ? (
        <BoutiquesPage
          stores={stores}
          products={catalog.products}
          categories={catalog.categories}
          isLoading={isPublicContentLoading || isLoading}
          onNavigate={navigateTo}
          onInspectProduct={setSelectedProduct}
          onAddToCart={addToCart}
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
          isLoading={isPublicContentLoading}
          onNavigate={navigateTo}
        />
      ) : currentPage === 'investissement' ? (
        <InvestmentPage
          axes={investmentAxes}
          isLoading={isPublicContentLoading}
          operations={operations}
          isOperationsLoading={isOperationsLoading}
          session={investorSession}
          onSessionChange={setInvestorSession}
          onRefreshOperations={() => void refreshOperations()}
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
          <div
            ref={catalogHeaderReveal.ref}
            className={`catalog-reveal ${catalogHeaderReveal.isVisible ? 'catalog-reveal-visible' : ''} mb-4 flex flex-col gap-3 rounded-2xl border border-[#E6DEC8] bg-[#ffffff] p-3.5 sm:flex-row sm:items-center sm:justify-between`}
          >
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
                placeholder="Rechercher un produit, une boutique..."
                className="h-10 w-full rounded-xl border border-[#E6DEC8] bg-[#FAF8F3] pl-9 pr-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-500 focus:border-[#D4AF37] focus:bg-white"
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
                    className={`inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-lg px-3.5 text-xs font-bold ${
                      selected ? 'btn-gold-bright' : 'btn-gold-outline'
                    }`}
                  >
                    {filter.label}
                  </button>
                )
              })}
            </div>
          </div>

          {catalogError && !isLoading && (
            <div role="alert" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-white px-4 py-3 text-sm text-slate-700">
              <p>{catalogError}</p>
              <button
                type="button"
                onClick={() => setCatalogRetryKey((current) => current + 1)}
                className="btn-gold-bright rounded-lg px-3.5 py-2 text-xs font-bold"
              >
                Réessayer
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-xl border border-[#E6DEC8] bg-white px-6 py-12 text-center">
              <span className="size-8 animate-spin rounded-full border-2 border-[#E6DEC8] border-t-[#D4AF37]" />
              <p className="text-sm font-semibold text-slate-800">Chargement du catalogue…</p>
            </div>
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
                  onDetails={setSelectedProduct}
                  onAdd={addToCart}
                />
              ))}
            </div>
          ) : catalogError && catalog.products.length === 0 ? null : (
            <div className="rounded-xl border border-dashed border-[#E6DEC8] bg-white px-6 py-16 text-center">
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
          onRemove={(productId) => setCartItems((items) => items.filter((item) => item.product.id !== productId))}
        />
      )}
      <SiteFooter onNavigate={navigateTo} />
    </div>
  )
}
