import { useMemo, useState } from 'react'
import { Boxes, CheckCircle2, SlidersHorizontal } from 'lucide-react'
import CartDrawer from './components/CartDrawer'
import Header from './components/Header'
import ProductCard from './components/ProductCard'
import ProductModal from './components/ProductModal'
import { categories, products } from './data/products'
import type { CartItem, Product } from './types/product'

export default function App() {
  const [search, setSearch] = useState('')
  const [activeCategory, setActiveCategory] = useState('Toutes')
  const [cartItems, setCartItems] = useState<CartItem[]>([])
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [isCartOpen, setIsCartOpen] = useState(false)

  const filteredProducts = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('fr')
    return products.filter((product) => {
      const matchesCategory =
        activeCategory === 'Toutes' || product.category === activeCategory
      const matchesSearch =
        !normalizedSearch ||
        [product.name, product.sku, product.brand].some((value) =>
          value.toLocaleLowerCase('fr').includes(normalizedSearch),
        )
      return matchesCategory && matchesSearch
    })
  }, [activeCategory, search])

  const addToCart = (product: Product, quantity = 1) => {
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

  const updateCartQuantity = (sku: string, quantity: number) => {
    const product = products.find((item) => item.sku === sku)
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
  const inStockCount = products.filter((product) => product.stock > 0).length

  return (
    <div id="accueil" className="min-h-screen bg-slate-50 text-slate-900">
      <Header
        categories={categories}
        activeCategory={activeCategory}
        search={search}
        cartCount={cartCount}
        onCategoryChange={setActiveCategory}
        onSearchChange={setSearch}
        onCartClick={() => setIsCartOpen(true)}
      />

      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10 lg:px-8">
        <section className="mb-8 flex flex-col gap-5 border-b border-slate-200 pb-7 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-neutral-800">
              <span className="h-px w-5 bg-gold" />
              Matériel technique · Burkina Faso
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-neutral-950 sm:text-4xl">
              Équipez vos projets.
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">
              Informatique, électronique et électrotechnique. Des références techniques, disponibles
              en un seul endroit.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2 text-sm text-slate-500">
            <CheckCircle2 size={17} className="text-emerald-600" />
            <span>
              <strong className="font-semibold text-slate-800">{inStockCount}</strong> références
              disponibles
            </span>
          </div>
        </section>

        <section aria-label="Catalogue produits">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Boxes size={18} className="text-gold" />
              <h2 className="text-lg font-bold text-slate-900">Catalogue</h2>
              <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-xs font-semibold text-slate-600">
                {filteredProducts.length}
              </span>
            </div>
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              <SlidersHorizontal size={14} />
              Tarifs affichés en FCFA
            </p>
          </div>

          {filteredProducts.length > 0 ? (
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
            <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
              <p className="font-semibold text-slate-800">Aucun produit trouvé</p>
              <p className="mt-1 text-sm text-slate-500">
                Essayez un autre nom, une référence ou une marque.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setActiveCategory('Toutes')
                }}
                className="mt-4 text-sm font-semibold text-neutral-950 underline decoration-gold decoration-2 underline-offset-4 hover:text-neutral-700"
              >
                Réinitialiser les filtres
              </button>
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>
            <strong className="font-bold text-slate-700">ELECTRO-MEN</strong> · Matériel technique
          </span>
          <span>Prix en FCFA · Disponibilité selon stock indiqué</span>
        </div>
      </footer>

      {selectedProduct && (
        <ProductModal
          key={selectedProduct.sku}
          product={selectedProduct}
          onClose={() => setSelectedProduct(null)}
          onAdd={addToCart}
        />
      )}
      {isCartOpen && (
        <CartDrawer
          items={cartItems}
          onClose={() => setIsCartOpen(false)}
          onQuantityChange={updateCartQuantity}
          onRemove={(sku) => setCartItems((items) => items.filter((item) => item.product.sku !== sku))}
        />
      )}
    </div>
  )
}
