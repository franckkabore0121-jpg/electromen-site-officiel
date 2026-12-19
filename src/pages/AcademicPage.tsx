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
        className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-stone-600 transition-colors hover:text-[#8F6518]"
      >
        <ArrowLeft size={16} />
        Retour à l’accueil
      </button>

      <section className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6DEC8] pb-6">
        <div>
          <p className="mb-2 font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[#8F6518]">
            ELECTRO-MEN / Espaces
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Academy
          </h1>
        </div>
        <span className="inline-flex items-center gap-2 font-mono text-xs tabular-nums text-slate-600">
          <BookOpenCheck size={16} />
          {resources.length} ressources
        </span>
      </section>

      <section className="mt-10" aria-labelledby="resources-title">
        <div className="mb-5">
          <h2 id="resources-title" className="text-xl font-semibold text-slate-900">
            Ressources
          </h2>
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">
            {Array.from({ length: 2 }, (_, index) => (
              <div key={index} aria-hidden="true" className="h-52 animate-pulse rounded-xl border border-slate-200 bg-white" />
            ))}
          </div>
        ) : resources.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-500">
            Aucune ressource n’est disponible pour le moment.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {resources.map((resource, index) => (
              <article
                key={resource.id}
                className="rounded-xl border border-[#E6DEC8] bg-white p-5 transition-[border-color,box-shadow] duration-200 hover:border-[#F2CB57] hover:shadow-md hover:shadow-[#8F6518]/[0.08] sm:p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="rounded-md border border-[#E6BE53]/60 bg-[#FFF6D6] px-2 py-0.5 text-xs font-semibold text-[#8F6518]">
                    {resource.subject}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-stone-400">
                    0{index + 1}
                  </span>
                </div>
                <h3 className="mt-4 text-lg font-semibold tracking-tight text-[#1A1A1A]">
                  {resource.title}
                </h3>
                <p className="mt-2 line-clamp-2 min-h-10 text-sm leading-5 text-stone-600">{resource.summary}</p>
                <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-[#E6DEC8]/60 pt-4 text-xs text-stone-600">
                  <span className="inline-flex items-center gap-1.5">
                    <BookOpenCheck size={14} className="text-[#C8962E]" />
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

      <section className="mt-10 flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 text-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <p className="font-semibold">Une question sur une ressource ?</p>
        <a
          href="https://wa.me/22650656417"
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700"
        >
          WhatsApp
          <ArrowUpRight size={16} />
        </a>
      </section>
    </main>
  )
}
