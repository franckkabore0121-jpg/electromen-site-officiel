import { ArrowLeft, ArrowUpRight, BookOpenCheck, Clock3 } from 'lucide-react'
import type { AcademicResource, StorefrontPage } from '../types/publicSpaces'

interface AcademicPageProps {
  resources: AcademicResource[]
  isLoading: boolean
  onNavigate: (page: StorefrontPage) => void
}

export default function AcademicPage({ resources, isLoading, onNavigate }: AcademicPageProps) {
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
            Academy
          </h1>
        </div>
        <span className="inline-flex items-center gap-2 text-sm text-slate-500">
          <BookOpenCheck size={16} />
          {resources.length} ressources
        </span>
      </section>

      <section className="mt-12" aria-labelledby="resources-title">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="resources-title" className="mt-1 text-xl font-semibold text-slate-950">
              Ressources
            </h2>
          </div>
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">
            {Array.from({ length: 2 }, (_, index) => (
              <div key={index} aria-hidden="true" className="h-52 animate-pulse rounded-2xl border border-gold-100 bg-slate-50" />
            ))}
          </div>
        ) : resources.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500">
            Aucune ressource n’est disponible pour le moment.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {resources.map((resource, index) => (
              <article
                key={resource.id}
                className="group rounded-2xl border border-gold-200 bg-white p-5 shadow-sm transition duration-200 hover:border-gold-400 hover:shadow-lg hover:shadow-gold-950/10 sm:p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="rounded-md bg-gold-50 px-2.5 py-1 text-xs font-semibold text-gold-700">
                    {resource.subject}
                  </span>
                  <span className="font-mono text-xs text-slate-400">RESSOURCE / 0{index + 1}</span>
                </div>
                <h3 className="mt-5 text-lg font-semibold tracking-tight text-slate-950">
                  {resource.title}
                </h3>
                <p className="mt-2 line-clamp-2 min-h-10 text-sm leading-5 text-slate-600">{resource.summary}</p>
                <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <BookOpenCheck size={14} className="text-gold-600" />
                    {resource.format}
                  </span>
                  <span>{resource.level}</span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock3 size={14} />
                    {resource.duration}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="mt-10 flex flex-col gap-4 rounded-xl border border-gold-200 bg-white p-5 text-slate-950 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-semibold">Une question sur une ressource ?</p>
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
