import { ArrowLeft, ArrowUpRight, BookOpenCheck, Clock3, Layers3 } from 'lucide-react'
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
        className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition hover:text-sky-700"
      >
        <ArrowLeft size={16} />
        Retour à l’accueil
      </button>

      <section className="grid gap-8 overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
        <div>
          <p className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-sky-700">
            <BookOpenCheck size={15} />
            Apprendre · comprendre · progresser
          </p>
          <h1 className="max-w-2xl text-3xl font-semibold tracking-tight text-slate-950 sm:text-5xl">
            Espace Académique
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600">
            Des ressources structurées pour mieux comprendre les technologies, lire les fiches
            techniques et développer des compétences directement utiles sur le terrain.
          </p>
        </div>
        <div className="relative flex min-h-48 items-center justify-center overflow-hidden rounded-2xl bg-slate-50 p-8">
          <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(14,165,233,0.07)_1px,transparent_1px),linear-gradient(to_bottom,rgba(14,165,233,0.07)_1px,transparent_1px)] bg-[size:28px_28px]" />
          <div className="relative flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
            <span className="flex size-11 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
              <Layers3 size={22} />
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-950">Ressources techniques</p>
              <p className="mt-0.5 text-xs text-slate-500">Guides · fiches · parcours</p>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-12" aria-labelledby="resources-title">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Bibliothèque de ressources</p>
            <h2 id="resources-title" className="mt-1 text-xl font-semibold text-slate-950">
              Un point de départ pour chaque parcours
            </h2>
          </div>
          <p className="text-sm text-slate-500">{resources.length} ressources à explorer</p>
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">
            {resources.map((resource) => (
              <div key={resource.id} className="h-52 animate-pulse rounded-2xl border border-slate-200 bg-slate-50" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {resources.map((resource, index) => (
              <article
                key={resource.id}
                className="group rounded-2xl border border-slate-200 bg-white p-5 transition duration-200 hover:border-sky-300 hover:shadow-lg hover:shadow-sky-950/5 sm:p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="rounded-md bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700">
                    {resource.subject}
                  </span>
                  <span className="font-mono text-xs text-slate-400">RESSOURCE / 0{index + 1}</span>
                </div>
                <h3 className="mt-5 text-lg font-semibold tracking-tight text-slate-950">
                  {resource.title}
                </h3>
                <p className="mt-2 min-h-12 text-sm leading-6 text-slate-600">{resource.summary}</p>
                <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <BookOpenCheck size={14} className="text-sky-600" />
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

      <section className="mt-10 flex flex-col gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-6 text-slate-950 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div>
          <p className="text-lg font-semibold">Un sujet à approfondir ?</p>
          <p className="mt-1 text-sm text-slate-600">Proposez une ressource ou un thème de formation.</p>
        </div>
        <a
          href="https://wa.me/22650656417"
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 text-sm font-semibold text-white transition hover:bg-sky-700"
        >
          Échanger avec l’équipe
          <ArrowUpRight size={16} />
        </a>
      </section>
    </main>
  )
}
