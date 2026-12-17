import { ArrowLeft, ArrowUpRight, CheckCircle2, MoveUpRight } from 'lucide-react'
import type { InvestmentAxis, StorefrontPage } from '../types/publicSpaces'

interface InvestmentPageProps {
  axes: InvestmentAxis[]
  isLoading: boolean
  onNavigate: (page: StorefrontPage) => void
}

export default function InvestmentPage({ axes, isLoading, onNavigate }: InvestmentPageProps) {
  return (
    <main className="mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-6 sm:pt-14 lg:px-8">
      <button
        type="button"
        onClick={() => onNavigate('accueil')}
        className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition hover:text-gold-700"
      >
        <ArrowLeft size={16} />
        Retour à l’accueil
      </button>

      <section className="flex flex-wrap items-end justify-between gap-4 border-b border-gold-200 pb-6">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
            ELECTRO-MEN / Espaces
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
            Investissement
          </h1>
        </div>
        <a
          href="https://wa.me/22650656417?text=Bonjour%2C%20je%20souhaite%20%C3%A9changer%20au%20sujet%20des%20opportunit%C3%A9s%20de%20partenariat%20et%20d%E2%80%99investissement."
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-gold-bright bg-gold-metallic px-4 text-sm font-semibold text-obsidian transition hover:bg-gold-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-bright focus-visible:ring-offset-2"
        >
          Contacter
          <ArrowUpRight size={16} />
        </a>
      </section>

      <section className="mt-12" aria-labelledby="investment-axes-title">
        <div className="mb-5">
          <h2 id="investment-axes-title" className="mt-1 text-xl font-semibold text-slate-950">
            Axes de développement
          </h2>
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-3">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} aria-hidden="true" className="h-64 animate-pulse rounded-2xl border border-gold-100 bg-slate-50" />
            ))}
          </div>
        ) : axes.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500">
            Aucun axe n’est disponible pour le moment.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {axes.map((axis, index) => (
              <article
                key={axis.id}
                className="group flex min-h-64 flex-col rounded-2xl border border-gold-200 bg-white p-5 shadow-sm transition duration-200 hover:border-gold-400 hover:shadow-lg hover:shadow-gold-950/10 sm:p-6"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-medium tracking-wide text-gold-700">
                    AXE / 0{index + 1}
                  </span>
                  <MoveUpRight size={17} className="text-slate-400" />
                </div>
                <h3 className="mt-7 text-lg font-semibold tracking-tight text-slate-950">{axis.title}</h3>
                <p className="mt-2 line-clamp-3 flex-1 text-sm leading-6 text-slate-600">{axis.description}</p>
                <div className="mt-6 inline-flex items-center gap-2 border-t border-gold-100 pt-4 text-xs font-medium text-slate-600">
                  <CheckCircle2 size={15} className="text-gold-600" />
                  {axis.signal}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <button
        type="button"
        onClick={() => onNavigate('boutiques')}
        className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 transition hover:text-gold-700"
      >
        Explorer les boutiques
        <ArrowUpRight size={16} />
      </button>
    </main>
  )
}
