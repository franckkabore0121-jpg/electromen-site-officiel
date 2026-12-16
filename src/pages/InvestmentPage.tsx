import { ArrowLeft, ArrowUpRight, BriefcaseBusiness, CheckCircle2, MoveUpRight } from 'lucide-react'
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
        className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition hover:text-sky-700"
      >
        <ArrowLeft size={16} />
        Retour à l’accueil
      </button>

      <section className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white px-6 py-10 sm:px-10 sm:py-14">
        <div className="pointer-events-none absolute -right-20 -top-24 size-96 rounded-full border border-sky-100" />
        <div className="pointer-events-none absolute -right-4 -top-8 size-64 rounded-full border border-sky-200/70" />
        <div className="relative max-w-3xl">
          <p className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-sky-700">
            <BriefcaseBusiness size={15} />
            Développement · partenariats · impact
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-5xl">Espace Investissement</h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600">
            Découvrez les axes de développement d’ELECTRO-MEN et échangez avec l’équipe autour de
            projets liés aux équipements techniques, aux services et à la formation.
          </p>
          <a
            href="#contact-investisseur"
            className="mt-7 inline-flex h-11 items-center gap-2 rounded-lg bg-sky-600 px-4 text-sm font-semibold text-white transition hover:bg-sky-700"
          >
            Prendre contact
            <ArrowUpRight size={16} />
          </a>
        </div>
      </section>

      <section className="mt-12" aria-labelledby="investment-axes-title">
        <div className="mb-5">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Dossiers de développement</p>
          <h2 id="investment-axes-title" className="mt-1 text-xl font-semibold text-slate-950">
            Des axes à construire avec les bons partenaires
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Ces orientations présentent les sujets ouverts à la discussion. Les données financières
            et les modalités sont partagées au cas par cas après un premier échange.
          </p>
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-3">
            {axes.map((axis) => (
              <div key={axis.id} className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-slate-50" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {axes.map((axis, index) => (
              <article
                key={axis.id}
                className="flex min-h-64 flex-col rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-medium tracking-wide text-sky-700">
                    AXE / 0{index + 1}
                  </span>
                  <MoveUpRight size={17} className="text-slate-400" />
                </div>
                <h3 className="mt-7 text-lg font-semibold tracking-tight text-slate-950">{axis.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-6 text-slate-600">{axis.description}</p>
                <div className="mt-6 inline-flex items-center gap-2 border-t border-slate-100 pt-4 text-xs font-medium text-slate-600">
                  <CheckCircle2 size={15} className="text-sky-600" />
                  {axis.signal}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section
        id="contact-investisseur"
        className="mt-10 scroll-mt-36 rounded-2xl border border-sky-100 bg-slate-50 p-6 sm:p-8"
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sky-700">Contact & alerte investisseur</p>
            <h2 className="mt-2 text-xl font-semibold tracking-tight text-slate-950">
              Parlons de votre projet
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Présentez votre domaine d’intérêt et vos coordonnées à l’équipe. Aucun dossier
              confidentiel n’est demandé dans ce premier échange.
            </p>
          </div>
          <a
            href="https://wa.me/22650656417?text=Bonjour%2C%20je%20souhaite%20%C3%A9changer%20au%20sujet%20des%20opportunit%C3%A9s%20de%20partenariat%20et%20d%E2%80%99investissement."
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-lg bg-sky-600 px-5 text-sm font-semibold text-white transition hover:bg-sky-700"
          >
            Contacter l’équipe
            <ArrowUpRight size={16} />
          </a>
        </div>
      </section>

      <button
        type="button"
        onClick={() => onNavigate('boutiques')}
        className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 transition hover:text-sky-700"
      >
        Explorer les boutiques
        <ArrowUpRight size={16} />
      </button>
    </main>
  )
}
