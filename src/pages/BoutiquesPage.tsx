import { ArrowLeft, ArrowUpRight, Boxes, ChevronRight } from 'lucide-react'
import type { Category, Product } from '../types/product'
import type { Store, StorefrontPage } from '../types/publicSpaces'

interface BoutiquesPageProps {
  stores: Store[]
  products: Product[]
  categories: Category[]
  isLoading: boolean
  onNavigate: (page: StorefrontPage) => void
  onSelectCategory: (category: string) => void
}

export default function BoutiquesPage({
  stores,
  products,
  categories,
  isLoading,
  onNavigate,
  onSelectCategory,
}: BoutiquesPageProps) {
  return (
    <main className="mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-6 sm:pt-14 lg:px-8">
      <button
        type="button"
        onClick={() => onNavigate('accueil')}
        className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition hover:text-gold-700"
      >
        <ArrowLeft size={16} />
        Retour au catalogue
      </button>

      <section className="flex flex-wrap items-end justify-between gap-4 border-b border-gold-200 pb-6">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
            ELECTRO-MEN / Espaces
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
            Boutique
          </h1>
        </div>
        <p className="inline-flex items-center gap-2 text-sm text-slate-500">
          <Boxes size={16} />
          {products.length} produits · {stores.length} rayons
        </p>
      </section>

      <section className="mt-12" aria-labelledby="boutiques-title">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <h2 id="boutiques-title" className="mt-1 text-xl font-semibold text-slate-950">
              Rayons
            </h2>
          </div>
        </div>

        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} aria-hidden="true" className="h-56 animate-pulse rounded-2xl border border-gold-100 bg-slate-50" />
            ))}
          </div>
        ) : stores.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500">
            Aucun rayon n’est disponible pour le moment.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {stores.map((store, index) => {
              const productCount = products.filter(
                (product) =>
                  product.category === store.product_category ||
                  product.categoryLabel === store.product_category,
              ).length
              const hasCategory = categories.some(
                (category) =>
                  category.name === store.product_category ||
                  category.slug === store.product_category,
              )

              return (
                <article
                  key={store.id}
                  className="group flex min-h-64 flex-col rounded-2xl border border-gold-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:border-gold-400 hover:shadow-xl hover:shadow-gold-950/10 sm:p-6"
                >
                  <div className="flex items-start justify-between">
                    <span className="flex size-11 items-center justify-center rounded-xl bg-gold-50 text-sm font-semibold text-gold-700">
                      0{index + 1}
                    </span>
                    <span className="rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600">
                      {productCount} {productCount === 1 ? 'référence' : 'références'}
                    </span>
                  </div>
                  <h3 className="mt-6 text-lg font-semibold tracking-tight text-slate-950">
                    {store.title}
                  </h3>
                  <p className="mt-2 flex-1 text-sm text-slate-500">{store.product_category}</p>
                  <button
                    type="button"
                    disabled={!hasCategory}
                    onClick={() => {
                      onSelectCategory(store.product_category)
                      onNavigate('accueil')
                    }}
                    className="mt-6 inline-flex items-center gap-2 self-start text-sm font-semibold text-gold-700 transition hover:gap-3 hover:text-gold-800 disabled:cursor-not-allowed disabled:text-slate-400"
                  >
                    Voir les produits
                    {hasCategory ? <ArrowUpRight size={16} /> : <ChevronRight size={16} />}
                  </button>
                </article>
              )
            })}
          </div>
        )}
      </section>

      <section className="mt-10 flex flex-col gap-4 rounded-xl border border-gold-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-semibold text-slate-950">Besoin d’une référence spécifique ?</p>
        </div>
        <a
          href="https://wa.me/22650656417"
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-gold-600 px-4 text-sm font-semibold text-white transition hover:bg-gold-700"
        >
          WhatsApp
          <ArrowUpRight size={16} />
        </a>
      </section>
    </main>
  )
}
