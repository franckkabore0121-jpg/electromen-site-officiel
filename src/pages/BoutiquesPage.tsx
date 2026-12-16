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
        className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition hover:text-sky-700"
      >
        <ArrowLeft size={16} />
        Retour au catalogue
      </button>

      <section className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white px-6 py-10 sm:px-10 sm:py-14">
        <div className="pointer-events-none absolute -right-16 -top-20 size-72 rounded-full border border-sky-100" />
        <div className="pointer-events-none absolute -right-4 -top-8 size-48 rounded-full border border-sky-100" />
        <div className="relative max-w-2xl">
          <p className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-sky-700">
            <span className="size-1.5 rounded-full bg-sky-500" />
            Univers de spécialité
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-5xl">
            Les boutiques
          </h1>
          <p className="mt-4 max-w-xl text-base leading-7 text-slate-600">
            Des sélections pensées par métier pour trouver plus vite le matériel adapté à votre
            installation, votre atelier ou votre prochain projet.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-slate-600">
            <span className="inline-flex items-center gap-2">
              <Boxes size={16} className="text-sky-600" />
              {products.length} références au catalogue
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-sky-500" />
              {stores.length} univers spécialisés
            </span>
          </div>
        </div>
      </section>

      <section className="mt-12" aria-labelledby="boutiques-title">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
              Explorer par besoin
            </p>
            <h2 id="boutiques-title" className="mt-1 text-xl font-semibold text-slate-950">
              Choisissez votre univers
            </h2>
          </div>
          <span className="hidden text-sm text-slate-500 sm:inline">Sélectionnez un rayon pour filtrer le catalogue</span>
        </div>

        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {stores.map((store) => (
              <div key={store.id} className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-slate-50" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {stores.map((store, index) => {
              const productCount = products.filter(
                (product) => product.category === store.product_category,
              ).length
              const hasCategory = categories.some(
                (category) => category.name === store.product_category,
              )

              return (
                <article
                  key={store.id}
                  className="group flex min-h-64 flex-col rounded-2xl border border-slate-200 bg-white p-5 transition duration-200 hover:-translate-y-1 hover:border-sky-300 hover:shadow-xl hover:shadow-sky-950/5 sm:p-6"
                >
                  <div className="flex items-start justify-between">
                    <span className="flex size-11 items-center justify-center rounded-xl bg-sky-50 text-sm font-semibold text-sky-700">
                      0{index + 1}
                    </span>
                    <span className="rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600">
                      {productCount} {productCount === 1 ? 'référence' : 'références'}
                    </span>
                  </div>
                  <h3 className="mt-6 text-lg font-semibold tracking-tight text-slate-950">
                    {store.title}
                  </h3>
                  <p className="mt-2 flex-1 text-sm leading-6 text-slate-600">{store.description}</p>
                  <button
                    type="button"
                    disabled={!hasCategory}
                    onClick={() => {
                      onSelectCategory(store.product_category)
                      onNavigate('accueil')
                    }}
                    className="mt-6 inline-flex items-center gap-2 self-start text-sm font-semibold text-sky-700 transition hover:gap-3 hover:text-sky-800 disabled:cursor-not-allowed disabled:text-slate-400"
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

      <section className="mt-10 flex flex-col gap-4 rounded-2xl bg-slate-50 p-6 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div>
          <p className="font-semibold text-slate-950">Vous ne trouvez pas votre référence ?</p>
          <p className="mt-1 text-sm text-slate-600">Notre équipe peut vous aider à identifier le bon équipement.</p>
        </div>
        <a
          href="https://wa.me/22650656417"
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 text-sm font-semibold text-white transition hover:bg-sky-700"
        >
          Contacter l’équipe
          <ArrowUpRight size={16} />
        </a>
      </section>
    </main>
  )
}
