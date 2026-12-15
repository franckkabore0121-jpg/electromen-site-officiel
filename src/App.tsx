import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Boxes, CheckCircle2, SlidersHorizontal } from 'lucide-react'
import Logo from './components/Logo'
import CartDrawer from './components/CartDrawer'
import Header from './components/Header'
import ProductCard from './components/ProductCard'
import ProductModal from './components/ProductModal'
import { categories, products } from './data/products'
import { createOrder, fetchCategories, fetchProducts, supabase } from './lib/supabase'
import type { CartItem, Product } from './types/product'

const AdminPanel = lazy(() => import('./components/AdminPanel'))
const cartStorageKey = 'electromen-cart-v1'
type PriceSort = 'featured' | 'price-ascending' | 'price-descending'

function isAdminPath() {
  return window.location.pathname.replace(/\/+$/, '') === '/admin'
}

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
  const [isAdminRoute, setIsAdminRoute] = useState(isAdminPath)

  useEffect(() => {
    const updateRoute = () => setIsAdminRoute(isAdminPath())
    window.addEventListener('popstate', updateRoute)
    return () => window.removeEventListener('popstate', updateRoute)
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
  const inStockCount = catalog.products.filter((product) => product.stock > 0).length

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

  if (isAdminRoute) {
    return (
      <Suspense fallback={<p className="p-6 text-center text-sm text-neutral-800">Chargement de l’administration…</p>}>
        <AdminPanel
          products={catalog.products}
          onExit={() => {
            window.history.pushState(null, '', '/')
            setIsAdminRoute(false)
          }}
        />
      </Suspense>
    )
  }

  return (
    <div id="accueil" className="min-h-screen bg-off-white text-neutral-950">
      <Header
        categories={catalog.categories}
        brands={brands}
        activeCategory={activeCategory}
        activeBrand={activeBrand}
        onlyInStock={onlyInStock}
        priceSort={priceSort}
        search={search}
        cartCount={cartCount}
        onCategoryChange={setActiveCategory}
        onBrandChange={setActiveBrand}
        onAvailabilityChange={setOnlyInStock}
        onPriceSortChange={setPriceSort}
        onSearchChange={setSearch}
        onCartClick={() => setIsCartOpen(true)}
      />

      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10 lg:px-8">
        <section className="mb-8 flex flex-col gap-5 border-b border-neutral-800/15 pb-7 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-neutral-800">
              <span className="h-px w-5 bg-gold" />
              Matériel technique · Burkina Faso
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-neutral-950 sm:text-4xl">
              Équipez vos projets.
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-neutral-800 sm:text-base">
              Informatique, électronique et électrotechnique. Des références techniques, disponibles
              en un seul endroit.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2 text-sm text-neutral-800">
            <CheckCircle2 size={17} className="text-gold" />
            <span>
              <strong className="font-semibold text-neutral-950">{inStockCount}</strong> références
              disponibles
            </span>
          </div>
        </section>

        <section aria-label="Catalogue produits">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Boxes size={18} className="text-gold" />
              <h2 className="text-lg font-bold text-neutral-950">Catalogue</h2>
              <span className="rounded-full bg-off-white px-2 py-0.5 text-xs font-semibold text-neutral-800">
                {filteredProducts.length}
              </span>
            </div>
            <p className="flex items-center gap-1.5 text-xs text-neutral-800">
              <SlidersHorizontal size={14} />
              Tarifs affichés en FCFA
            </p>
          </div>

          {isLoading ? (
            <div className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-xl border border-neutral-800/15 bg-white px-6 py-10 text-center">
              <span className="size-8 animate-spin rounded-full border-2 border-neutral-800/15 border-t-gold" />
              <p className="text-sm font-semibold text-neutral-800">Chargement du catalogue…</p>
            </div>
          ) : filteredProducts.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
              {filteredProducts.map((product) => (
                <ProductCard
                  key={product.sku}
                  product={product}
                  onDetails={setSelectedProduct}
                  onAdd={addToCart}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-neutral-800/20 bg-white px-6 py-16 text-center">
              <p className="font-semibold text-neutral-800">Aucun produit trouvé</p>
              <p className="mt-1 text-sm text-neutral-800">
                Essayez un autre nom, une référence ou une marque.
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
                className="mt-4 text-sm font-semibold text-neutral-950 underline decoration-gold decoration-2 underline-offset-4 hover:text-neutral-800"
              >
                Réinitialiser les filtres
              </button>
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-neutral-800/15 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-5 text-xs text-neutral-800 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Logo />
            <span>Matériel technique</span>
          </div>
          <span>Prix en FCFA · Disponibilité selon stock indiqué</span>
        </div>
      </footer>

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
    </div>
  )
}
