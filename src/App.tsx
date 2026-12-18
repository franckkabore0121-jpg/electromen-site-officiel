import { useEffect, useMemo, useRef, useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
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
type PriceSort = 'featured' | 'price-ascending' | 'price-descending'
type ProductFlag = 'all' | 'promo' | 'premium' | 'new' | 'flash-sale'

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
  const [isLoading, setIsLoading] = useState(Boolean(supabase))
  const [catalogError, setCatalogError] = useState<string | null>(null)
  const [catalogRetryKey, setCatalogRetryKey] = useState(0)
  const [search, setSearch] = useState('')
  const [activeCategory, setActiveCategory] = useState('Toutes')
  const [activeDomain, setActiveDomain] = useState('Tous')
  const [activeFlag, setActiveFlag] = useState<ProductFlag>('all')
  const [activeBrand, setActiveBrand] = useState('Toutes')
  const [onlyInStock, setOnlyInStock] = useState(false)
  const [priceSort, setPriceSort] = useState<PriceSort>('featured')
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
    return () => {
      isMounted = false
    }
  }, [])

  useEffect(() => {
    const client = supabase
    let isMounted = true
    if (!client) {
      setIsLoading(false)
      setCatalogError('Le catalogue est indisponible : Supabase n’est pas configuré.')
      return () => {
        isMounted = false
      }
    }

    let latestRequest = 0
    let refreshTimer: number | undefined
    setIsLoading(true)
    setCatalogError(null)

    const loadCatalog = async () => {
      const requestId = ++latestRequest

      try {
        const remoteProducts = await fetchProducts()

        if (!isMounted || requestId !== latestRequest) return

        setCatalog({
          products: remoteProducts,
          categories: [
            ...new Map(
              remoteProducts
                .filter((product) => product.category && product.categoryLabel)
                .map((product) => [
                  product.category,
                  { name: product.categoryLabel, slug: product.category },
                ]),
            ).values(),
          ],
        })
        setCatalogError(null)
      } catch (error) {
        if (!isMounted || requestId !== latestRequest) return
        console.error('Impossible de charger le catalogue Supabase.', error)
        setCatalog({ categories: [], products: [] })
        setCatalogError('Le catalogue n’a pas pu être actualisé. Réessayez dans un instant.')
      } finally {
        if (isMounted && requestId === latestRequest) setIsLoading(false)
      }
    }

    const channel = client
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

    void loadCatalog()

    return () => {
      isMounted = false
      if (refreshTimer !== undefined) window.clearTimeout(refreshTimer)
      void client.removeChannel(channel).catch((error: unknown) => {
        console.error('Impossible de fermer l’abonnement au catalogue.', error)
      })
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
    const filtered = catalog.products.filter((product) => {
      const matchesCategory =
        activeCategory === 'Toutes' || product.category === activeCategory
      const matchesDomain = activeDomain === 'Tous' || product.domain === activeDomain
      const matchesFlag =
        activeFlag === 'all' ||
        (activeFlag === 'promo' && product.isPromo) ||
        (activeFlag === 'premium' && product.isPremium) ||
        (activeFlag === 'new' && (product.isNew || product.isNewArrival)) ||
        (activeFlag === 'flash-sale' && product.isFlashSale)
      const matchesBrand = activeBrand === 'Toutes' || product.brand === activeBrand
      const matchesAvailability =
        !onlyInStock || (product.inStock && product.stock > 0)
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
      return (
        matchesCategory &&
        matchesDomain &&
        matchesFlag &&
        matchesBrand &&
        matchesAvailability &&
        matchesSearch
      )
    })
    if (priceSort === 'price-ascending') {
      return filtered.sort((left, right) => left.price - right.price)
    }
    if (priceSort === 'price-descending') {
      return filtered.sort((left, right) => right.price - left.price)
    }
    return filtered
  }, [
    activeBrand,
    activeCategory,
    activeDomain,
    activeFlag,
    catalog.products,
    onlyInStock,
    priceSort,
    search,
  ])

  const featuredProduct = useMemo(
    () => pickFeaturedProduct(catalog.products),
    [catalog.products],
  )
  const catalogHeaderReveal = useScrollReveal<HTMLDivElement>()
  const catalogSectionRef = useRef<HTMLElement | null>(null)

  const brands = useMemo(
    () =>
      [...new Set(catalog.products.flatMap((product) => (product.brand ? [product.brand] : [])))].sort(
        (a, b) => a.localeCompare(b, 'fr'),
      ),
    [catalog.products],
  )
  const domains = useMemo(
    () =>
      [
        ...new Set(
          catalog.products.flatMap((product) => (product.domain ? [product.domain] : [])),
        ),
      ].sort((a, b) => a.localeCompare(b, 'fr')),
    [catalog.products],
  )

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
    <div className="min-h-screen bg-ivory text-obsidian">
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
          onSelectCategory={(category) => {
            const matchingCategory = catalog.products.find(
              (product) =>
                product.categoryLabel === category || product.category === category,
            )?.category
            setActiveCategory(matchingCategory ?? category)
            setActiveDomain('Tous')
            setActiveFlag('all')
            setActiveBrand('Toutes')
            setOnlyInStock(false)
            setPriceSort('featured')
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
          onNavigate={navigateTo}
        />
      ) : (
      <>
      <main id="accueil" className="catalog-page mx-auto max-w-7xl px-4 pb-20 pt-9 sm:px-6 sm:pb-24 sm:pt-12 lg:px-8">
        <HeroShowcase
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
            className={`lusion-reveal ${catalogHeaderReveal.isVisible ? 'lusion-reveal-visible' : ''} mb-8 flex flex-wrap items-end justify-between gap-5 border-b border-gold-200 pb-6 sm:mb-9 sm:pb-8`}
          >
            <div className="flex items-start gap-4">
              <span aria-hidden="true" className="mt-1 h-12 w-1 rounded-full bg-gradient-to-b from-gold-bright to-gold-700 sm:h-14" />
              <h1 className="text-4xl font-semibold tracking-[-0.045em] text-obsidian sm:text-5xl">
                Catalogue
              </h1>
            </div>
            <span className="inline-flex items-center gap-2 rounded-full border border-gold-200 bg-white/80 px-4 py-2 text-sm font-medium text-slate-700 shadow-sm">
              <span className="size-1.5 rounded-full bg-gold-bright" />
              {filteredProducts.length} {filteredProducts.length === 1 ? 'résultat' : 'résultats'}
            </span>
          </div>

          <div className="catalog-toolbar mb-7 flex flex-wrap items-center gap-2.5 rounded-2xl border border-gold-200/80 bg-white/85 p-3 shadow-sm backdrop-blur-sm sm:mb-8 sm:gap-3 sm:p-4">
            <label>
              <span className="sr-only">Filtrer par catégorie</span>
              <select
                value={activeCategory}
                onChange={(event) => setActiveCategory(event.target.value)}
                className="h-11 min-w-36 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition focus:border-gold-bright focus:ring-4 focus:ring-gold-100/70"
              >
                <option value="Toutes">Toutes catégories</option>
                {catalog.categories.map((category) => (
                  <option key={category.slug} value={category.slug}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Filtrer par domaine</span>
              <select
                value={activeDomain}
                onChange={(event) => setActiveDomain(event.target.value)}
                className="h-11 min-w-36 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition focus:border-gold-bright focus:ring-4 focus:ring-gold-100/70"
              >
                <option value="Tous">Tous les domaines</option>
                {domains.map((domain) => (
                  <option key={domain} value={domain}>
                    {domain}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Filtrer par marque</span>
              <select
                value={activeBrand}
                onChange={(event) => setActiveBrand(event.target.value)}
                className="h-11 min-w-36 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition focus:border-gold-bright focus:ring-4 focus:ring-gold-100/70"
              >
                <option value="Toutes">Toutes les marques</option>
                {brands.map((brand) => (
                  <option key={brand} value={brand}>
                    {brand}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Filtrer par promotion ou mise en avant</span>
              <select
                value={activeFlag}
                onChange={(event) => setActiveFlag(event.target.value as ProductFlag)}
                className="h-11 min-w-36 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition focus:border-gold-bright focus:ring-4 focus:ring-gold-100/70"
              >
                <option value="all">Tous les produits</option>
                <option value="promo">Promotions</option>
                <option value="premium">Premium</option>
                <option value="new">Nouveautés</option>
                <option value="flash-sale">Ventes flash</option>
              </select>
            </label>
            <label>
              <span className="sr-only">Trier les produits</span>
              <select
                value={priceSort}
                onChange={(event) => setPriceSort(event.target.value as PriceSort)}
                className="h-11 min-w-36 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition focus:border-gold-bright focus:ring-4 focus:ring-gold-100/70"
              >
                <option value="featured">Tri par défaut</option>
                <option value="price-ascending">Prix croissant</option>
                <option value="price-descending">Prix décroissant</option>
              </select>
            </label>
            <label className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 px-3.5 text-sm text-slate-700 transition hover:border-gold-300">
              <input
                type="checkbox"
                checked={onlyInStock}
                onChange={(event) => setOnlyInStock(event.target.checked)}
                className="accent-gold-600"
              />
              En stock
            </label>
            <span className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-slate-500">
              <SlidersHorizontal size={14} />
              Prix en FCFA
            </span>
          </div>

          {catalogError && !isLoading && (
            <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-white px-4 py-3 text-sm text-slate-700">
              <p>{catalogError}</p>
              {supabase && (
                <button
                  type="button"
                  onClick={() => setCatalogRetryKey((current) => current + 1)}
                  className="rounded-lg border border-gold-300 px-3 py-2 text-xs font-semibold text-gold-800 transition hover:border-gold-bright hover:bg-gold-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-bright focus-visible:ring-offset-2"
                >
                  Réessayer
                </button>
              )}
            </div>
          )}

          {isLoading ? (
            <div className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-xl border border-neutral-800/15 bg-white px-6 py-10 text-center">
              <span className="size-8 animate-spin rounded-full border-2 border-neutral-800/15 border-t-gold-500" />
              <p className="text-sm font-semibold text-neutral-800">Chargement du catalogue…</p>
            </div>
          ) : filteredProducts.length > 0 ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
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
            <div className="rounded-2xl border border-dashed border-gold-300 bg-white/80 px-6 py-16 text-center shadow-sm">
              <p className="font-semibold text-obsidian">
                {catalog.products.length === 0
                  ? 'Aucun produit publié pour le moment.'
                  : 'Aucun produit ne correspond à ces critères.'}
              </p>
              {catalog.products.length > 0 && (
                <>
                  <p className="mt-1 text-sm text-slate-500">Ajustez vos filtres ou votre recherche.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('')
                      setActiveCategory('Toutes')
                      setActiveDomain('Tous')
                      setActiveFlag('all')
                      setActiveBrand('Toutes')
                      setOnlyInStock(false)
                      setPriceSort('featured')
                    }}
                    className="mt-4 text-sm font-semibold text-gold-700 underline decoration-gold-500 decoration-2 underline-offset-4 hover:text-gold-800"
                  >
                    Réinitialiser les filtres
                  </button>
                </>
              )}
            </div>
          )}
        </section>
      </main>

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
      </>
      )}
      <SiteFooter onNavigate={navigateTo} />
    </div>
  )
}
