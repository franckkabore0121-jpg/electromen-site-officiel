import { useEffect, useMemo, useState } from 'react'
import {
  BookOpenCheck,
  Boxes,
  ShoppingBag,
  SlidersHorizontal,
  Store,
  TrendingUp,
} from 'lucide-react'
import CartDrawer from './components/CartDrawer'
import Header from './components/Header'
import ProductCard from './components/ProductCard'
import ProductModal from './components/ProductModal'
import SectionCard from './components/SectionCard'
import SiteFooter from './components/SiteFooter'
import { categories, products } from './data/products'
import {
  fallbackAcademicResources,
  fallbackInvestmentAxes,
  fallbackStores,
} from './data/publicSpaces'
import AcademicPage from './pages/AcademicPage'
import BoutiquesPage from './pages/BoutiquesPage'
import InvestmentPage from './pages/InvestmentPage'
import {
  fetchAcademicResources,
  fetchInvestmentAxes,
  fetchPublicStores,
} from './lib/publicSpaces'
import { createOrder, fetchCategories, fetchProducts, supabase } from './lib/supabase'
import type { CartItem, Product } from './types/product'
import type {
  AcademicResource,
  InvestmentAxis,
  Store as StoreSection,
  StorefrontPage,
} from './types/publicSpaces'

const cartStorageKey = 'electromen-cart-v1'
type PriceSort = 'featured' | 'price-ascending' | 'price-descending'

function isCartItem(value: unknown): value is CartItem {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<CartItem>
  const product = candidate.product
  return (
    Number.isInteger(candidate.quantity) &&
    (candidate.quantity ?? 0) > 0 &&
    Boolean(product) &&
    typeof product?.sku === 'string' &&
    typeof product.name === 'string' &&
    typeof product.brand === 'string' &&
    typeof product.category === 'string' &&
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
  const [catalog, setCatalog] = useState({ categories, products })
  const [isLoading, setIsLoading] = useState(Boolean(supabase))
  const [search, setSearch] = useState('')
  const [activeCategory, setActiveCategory] = useState('Toutes')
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
    if (!client) return

    let isMounted = true

    const loadCatalog = async () => {
      try {
        const [remoteCategories, remoteProducts] = await Promise.all([
          fetchCategories(),
          fetchProducts(),
        ])

        if (isMounted) {
          setCatalog({
            categories: remoteCategories,
            products: remoteProducts,
          })
        }
      } catch (error) {
        console.error(
          'Impossible de charger le catalogue Supabase ; utilisation du catalogue local.',
          error,
        )
        if (isMounted) setCatalog({ categories, products })
      } finally {
        if (isMounted) setIsLoading(false)
      }
    }

    void loadCatalog()
    return () => {
      isMounted = false
    }
  }, [])

  useEffect(() => {
    const client = supabase
    if (!client) return

    let isMounted = true
    const channel = client
      .channel('catalog-product-stock')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'products' },
        (payload) => {
          if (!isMounted) return
          const sku = payload.new.sku
          const stock = payload.new.stock
          if (
            typeof sku !== 'string' ||
            typeof stock !== 'number' ||
            !Number.isInteger(stock) ||
            stock < 0
          ) {
            return
          }
          setCatalog((current) => ({
            ...current,
            products: current.products.map((product) =>
              product.sku === sku ? { ...product, stock } : product,
            ),
          }))
        },
      )
      .subscribe((status, error) => {
        if (isMounted && (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT')) {
          console.error('La mise à jour en temps réel du catalogue a échoué.', error)
        }
      })

    return () => {
      isMounted = false
      void client.removeChannel(channel).catch((error: unknown) => {
        console.error('Impossible de fermer l’abonnement au stock du catalogue.', error)
      })
    }
  }, [])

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
      const matchesBrand = activeBrand === 'Toutes' || product.brand === activeBrand
      const matchesAvailability = !onlyInStock || product.stock > 0
      const matchesSearch =
        !normalizedSearch ||
        [
          product.name,
          product.sku,
          product.brand,
          product.category,
          product.description,
          ...product.specs.flatMap((spec) => [spec.key, spec.value]),
        ].some((value) =>
          value.toLocaleLowerCase('fr').includes(normalizedSearch),
        )
      return matchesCategory && matchesBrand && matchesAvailability && matchesSearch
    })
    if (priceSort === 'price-ascending') {
      return filtered.sort((left, right) => left.price - right.price)
    }
    if (priceSort === 'price-descending') {
      return filtered.sort((left, right) => right.price - left.price)
    }
    return filtered
  }, [activeBrand, activeCategory, catalog.products, onlyInStock, priceSort, search])

  const brands = useMemo(
    () => [...new Set(catalog.products.map((product) => product.brand))].sort((a, b) => a.localeCompare(b, 'fr')),
    [catalog.products],
  )

  const addToCart = (product: Product, quantity = 1) => {
    if (product.stock <= 0 || quantity <= 0) return
    setCartItems((currentItems) => {
      const existingItem = currentItems.find((item) => item.product.sku === product.sku)
      const currentQuantity = existingItem?.quantity ?? 0
      const nextQuantity = Math.min(product.stock, currentQuantity + quantity)

      if (existingItem) {
        return currentItems.map((item) =>
          item.product.sku === product.sku ? { ...item, quantity: nextQuantity } : item,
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

  const updateCartQuantity = (sku: string, quantity: number) => {
    const product = catalog.products.find((item) => item.sku === sku)
    if (!product) return

    if (quantity <= 0) {
      setCartItems((items) => items.filter((item) => item.product.sku !== sku))
      return
    }

    setCartItems((items) =>
      items.map((item) =>
        item.product.sku === sku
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
    const order = await createOrder({
      ...customer,
      customer_name: customer.customer_name.trim(),
      customer_phone: customer.customer_phone.trim(),
      city: customer.city.trim(),
      items: cartItems.map(({ product, quantity }) => ({
        sku: product.sku,
        quantity,
        price_fcfa: product.price,
      })),
      total_fcfa: cartItems.reduce((total, item) => total + item.product.price * item.quantity, 0),
    })
    setCartItems([])
    return order.order_code
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-950">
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
            setActiveCategory(category)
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
      <main id="accueil" className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10 lg:px-8">
        <section className="mb-10 border-b border-slate-200 pb-7">
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
              Burkina Faso · Matériel technique
            </p>
            <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
              Technologie, sans détour.
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Informatique · Électronique · Électrotechnique
            </p>
          </div>
        </section>

        <section className="mb-12" aria-label="Découvrir les espaces ELECTRO-MEN">
          <div className="mb-4">
            <h2 className="text-lg font-semibold tracking-tight text-slate-950">Nos espaces</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <SectionCard
              page="accueil"
              title="Catalogue"
              description="Produits et références"
              icon={ShoppingBag}
              onNavigate={navigateTo}
            />
            <SectionCard
              page="boutiques"
              title="Boutique"
              description="Rayons spécialisés"
              icon={Store}
              onNavigate={navigateTo}
            />
            <SectionCard
              page="academique"
              title="Academy"
              description="Ressources pédagogiques"
              icon={BookOpenCheck}
              onNavigate={navigateTo}
            />
            <SectionCard
              page="investissement"
              title="Investissement"
              description="Projets et partenariats"
              icon={TrendingUp}
              onNavigate={navigateTo}
            />
          </div>
        </section>

        <section aria-label="Catalogue produits">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Boxes size={18} className="text-slate-500" />
              <h2 className="text-lg font-semibold text-slate-950">Catalogue</h2>
              <span className="text-sm text-slate-500">{filteredProducts.length}</span>
            </div>
          </div>

          <div className="mb-5 flex flex-wrap items-center gap-2">
            <label>
              <span className="sr-only">Filtrer par catégorie</span>
              <select
                value={activeCategory}
                onChange={(event) => setActiveCategory(event.target.value)}
                className="h-10 min-w-36 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
              >
                <option value="Toutes">Toutes catégories</option>
                {catalog.categories.map((category) => (
                  <option key={category.slug} value={category.name}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Filtrer par marque</span>
              <select
                value={activeBrand}
                onChange={(event) => setActiveBrand(event.target.value)}
                className="h-10 min-w-36 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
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
              <span className="sr-only">Trier les produits</span>
              <select
                value={priceSort}
                onChange={(event) => setPriceSort(event.target.value as PriceSort)}
                className="h-10 min-w-36 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
              >
                <option value="featured">Tri par défaut</option>
                <option value="price-ascending">Prix croissant</option>
                <option value="price-descending">Prix décroissant</option>
              </select>
            </label>
            <label className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={onlyInStock}
                onChange={(event) => setOnlyInStock(event.target.checked)}
                className="accent-slate-900"
              />
              En stock
            </label>
            <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-slate-500">
              <SlidersHorizontal size={14} />
              Prix en FCFA
            </span>
          </div>

          {isLoading ? (
            <div className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-xl border border-neutral-800/15 bg-white px-6 py-10 text-center">
              <span className="size-8 animate-spin rounded-full border-2 border-neutral-800/15 border-t-sky-500" />
              <p className="text-sm font-semibold text-neutral-800">Chargement du catalogue…</p>
            </div>
          ) : filteredProducts.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
              {filteredProducts.map((product) => (
                <ProductCard
                  key={product.sku}
                  product={product}
                  onDetails={setSelectedProduct}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-neutral-800/20 bg-white px-6 py-16 text-center">
              <p className="font-semibold text-slate-800">Aucun produit trouvé</p>
              <p className="mt-1 text-sm text-slate-500">
                Modifiez votre recherche ou vos filtres.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setActiveCategory('Toutes')
                  setActiveBrand('Toutes')
                  setOnlyInStock(false)
                  setPriceSort('featured')
                }}
                className="mt-4 text-sm font-semibold text-sky-700 underline decoration-sky-500 decoration-2 underline-offset-4 hover:text-sky-800"
              >
                Réinitialiser les filtres
              </button>
            </div>
          )}
        </section>
      </main>

      {selectedProduct && (
        <ProductModal
          key={selectedProduct.sku}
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
          onRemove={(sku) => setCartItems((items) => items.filter((item) => item.product.sku !== sku))}
        />
      )}
      </>
      )}
      <SiteFooter onNavigate={navigateTo} />
    </div>
  )
}
