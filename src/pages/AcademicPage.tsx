import {
  ArrowLeft,
  ArrowUpRight,
  BookOpenCheck,
  Clock3,
  Cpu,
  Laptop,
  MessageCircle,
  Zap,
} from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import academyHeroImg from '../assets/images/academy_workspace_hero_1797866347155.jpg'
import { useScrollReveal } from '../lib/useScrollReveal'
import type { AcademicResource, StorefrontPage } from '../types/publicSpaces'

type AcademyDomainFilter = 'all' | 'informatique' | 'electronique' | 'electrotechnique'

interface AcademicPageProps {
  resources: AcademicResource[]
  isLoading: boolean
  onNavigate: (page: StorefrontPage) => void
}

const DOMAIN_FILTERS: {
  id: AcademyDomainFilter
  label: string
  icon?: typeof Laptop
}[] = [
  { id: 'all', label: 'Tous' },
  { id: 'informatique', label: 'Informatique', icon: Laptop },
  { id: 'electronique', label: 'Électronique', icon: Cpu },
  { id: 'electrotechnique', label: 'Électrotechnique', icon: Zap },
]

const OFFICIAL_DOMAINS = [
  {
    id: 'informatique' as const,
    label: 'Informatique',
    icon: Laptop,
  },
  {
    id: 'electronique' as const,
    label: 'Électronique',
    icon: Cpu,
  },
  {
    id: 'electrotechnique' as const,
    label: 'Électrotechnique',
    icon: Zap,
  },
]

function normalizeDomain(value: string): string {
  return value
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

function getResourceDomain(resource: AcademicResource): AcademyDomainFilter | 'other' {
  const hay = normalizeDomain(`${resource.subject} ${resource.title} ${resource.summary}`)
  if (hay.includes('electrotechnique')) return 'electrotechnique'
  if (hay.includes('electronique')) return 'electronique'
  if (hay.includes('informatique') || hay.includes('reseau') || hay.includes('web') || hay.includes('sql')) {
    return 'informatique'
  }
  return 'other'
}

function getDomainIcon(domain: AcademyDomainFilter | 'other') {
  if (domain === 'electrotechnique') return Zap
  if (domain === 'electronique') return Cpu
  if (domain === 'informatique') return Laptop
  return BookOpenCheck
}

function buildResourceWhatsAppUrl(resource: AcademicResource): string {
  const message = [
    'Bonjour ELECTRO-MEN Académie, je souhaite des informations / m’inscrire à la formation :',
    resource.title,
    resource.subject ? `Domaine : ${resource.subject}` : '',
    resource.duration ? `Durée : ${resource.duration}` : '',
  ]
    .filter(Boolean)
    .join('\n')

  return `https://wa.me/22650656417?text=${encodeURIComponent(message)}`
}

export default function AcademicPage({ resources, isLoading, onNavigate }: AcademicPageProps) {
  const [selectedDomain, setSelectedDomain] = useState<AcademyDomainFilter>('all')
  const [heroImageFailed, setHeroImageFailed] = useState(false)
  const catalogReveal = useScrollReveal<HTMLElement>()
  const catalogRef = useRef<HTMLElement | null>(null)

  const filteredResources = useMemo(() => {
    if (selectedDomain === 'all') return resources
    return resources.filter((resource) => getResourceDomain(resource) === selectedDomain)
  }, [resources, selectedDomain])

  const domainCounts = useMemo(() => {
    const counts: Record<AcademyDomainFilter, number> = {
      all: resources.length,
      informatique: 0,
      electronique: 0,
      electrotechnique: 0,
    }
    for (const resource of resources) {
      const domain = getResourceDomain(resource)
      if (domain !== 'other') counts[domain] += 1
    }
    return counts
  }, [resources])

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-[#FFFFFF] text-[#1A1A1A]">
      {/* Hero minimaliste, précis et animé */}
      <section className="bg-[#FFFFFF]">
        <div className="mx-auto max-w-6xl px-4 pb-8 pt-8 sm:px-6 sm:pb-12 sm:pt-12 lg:px-8">
          <button
            type="button"
            onClick={() => onNavigate('accueil')}
            className="mb-8 inline-flex items-center gap-2 text-xs font-medium text-stone-500 transition-colors hover:text-[#8F6518] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53] focus-visible:ring-offset-2"
          >
            <ArrowLeft size={15} />
            Retour au catalogue
          </button>

          <div className="mx-auto max-w-3xl text-center">
            <h1 className="academy-rise text-balance text-3xl font-extrabold tracking-[0.04em] text-[#1A1A1A] sm:text-5xl">
              ELECTRO-MEN{' '}
              <span className="bg-gradient-to-b from-[#F2CC63] via-[#C8962E] to-[#8F6518] bg-clip-text text-transparent">
                ACADÉMIQUE
              </span>
            </h1>

            <p className="academy-rise-delay mx-auto mt-4 max-w-2xl text-balance text-base font-medium leading-relaxed text-stone-700 sm:text-xl">
              Formation pratique : apprendre avec des livrables et des compétences concrètes.
            </p>
          </div>

          {/* Image principale fixe, nette et propre dans un cadre neutre discret */}
          <div className="mt-9 sm:mt-11">
            <div className="mx-auto max-w-5xl overflow-hidden rounded-2xl border border-stone-200 bg-stone-50">
              <div className="relative aspect-[16/9] w-full overflow-hidden sm:aspect-[21/10]">
                {!heroImageFailed ? (
                  <img
                    src={academyHeroImg}
                    alt="ELECTRO-MEN ACADÉMIQUE — espace de formation pratique"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImageFailed(true)}
                    className="size-full select-none object-cover object-center"
                  />
                ) : (
                  <div className="flex size-full flex-col items-center justify-center bg-[#FAF7EE] px-6 text-center">
                    <BookOpenCheck size={42} strokeWidth={1.4} className="text-[#C8962E]" />
                    <p className="mt-3 text-sm font-semibold text-[#1A1A1A]">
                      ELECTRO-MEN ACADÉMIQUE
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Catalogue des formations (uniquement Informatique, Électronique, Électrotechnique — données dynamiques admin/Supabase uniquement) */}
      <section
        ref={(node) => {
          catalogRef.current = node
          catalogReveal.ref.current = node
        }}
        aria-labelledby="catalogue-formations-heading"
        className={`catalog-reveal ${catalogReveal.isVisible ? 'catalog-reveal-visible' : ''} border-t border-[#E6DEC8]/80 bg-[#FFFFFF]`}
      >
        <div className="mx-auto max-w-6xl px-4 pb-20 pt-14 sm:px-6 sm:pb-24 sm:pt-16 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6DEC8] pb-6">
            <h2
              id="catalogue-formations-heading"
              className="text-2xl font-bold tracking-tight text-[#1A1A1A] sm:text-3xl"
            >
              Catalogue des formations
            </h2>

            <div
              role="tablist"
              aria-label="Filtrer par domaine de formation"
              className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
            >
              {DOMAIN_FILTERS.map(({ id, label, icon: Icon }) => {
                const selected = selectedDomain === id
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setSelectedDomain(id)}
                    className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53] ${
                      selected ? 'btn-gold-bright' : 'btn-gold-outline'
                    }`}
                  >
                    {Icon && <Icon size={13} strokeWidth={1.9} />}
                    <span>{label}</span>
                    {domainCounts[id] > 0 && (
                      <span className="font-mono text-[11px] tabular-nums opacity-75">
                        {domainCounts[id]}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="mt-10">
            {isLoading ? (
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 3 }, (_, index) => (
                  <div
                    key={index}
                    aria-hidden="true"
                    className="h-56 animate-pulse rounded-2xl border border-[#E6DEC8] bg-[#FAF7EE]/55"
                  />
                ))}
              </div>
            ) : filteredResources.length === 0 ? (
              <div
                role="status"
                className="relative overflow-hidden rounded-3xl border border-[#E6DEC8] bg-[#FFFFFF] px-6 py-14 text-center shadow-[0_18px_48px_-32px_rgba(143,101,24,0.3)] sm:px-10 sm:py-16"
              >
                <span
                  aria-hidden="true"
                  className="academy-empty-glow pointer-events-none absolute -top-24 left-1/2 size-64 -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(247,212,105,0.22)_0%,transparent_70%)]"
                />

                <div className="relative flex items-center justify-center gap-3">
                  {OFFICIAL_DOMAINS.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSelectedDomain(id)}
                      aria-label={label}
                      className={`flex size-12 items-center justify-center rounded-2xl border bg-[#FFFFFF] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#EFC95C] ${
                        selectedDomain === id
                          ? 'border-[#E6BE53] text-[#8F6518] shadow-[0_10px_22px_-12px_rgba(217,167,58,0.5)]'
                          : 'border-[#E6DEC8] text-[#B8841E]'
                      }`}
                    >
                      <Icon size={20} strokeWidth={1.7} />
                    </button>
                  ))}
                </div>

                <p className="relative mx-auto mt-6 max-w-xl text-balance text-base font-medium leading-relaxed text-[#1A1A1A] sm:text-lg">
                  Les formations en informatique, électronique et électrotechnique seront publiées ici prochainement par l’administration.
                </p>

                <div className="relative mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs font-medium text-[#8F6518]">
                  <span>Informatique</span>
                  <span aria-hidden="true" className="text-[#D8CCA9]">·</span>
                  <span>Électronique</span>
                  <span aria-hidden="true" className="text-[#D8CCA9]">·</span>
                  <span>Électrotechnique</span>
                </div>

                <div className="relative mt-8 flex flex-wrap items-center justify-center gap-3">
                  {selectedDomain !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setSelectedDomain('all')}
                      className="btn-gold-outline inline-flex h-10 items-center justify-center rounded-xl px-4 text-xs font-semibold"
                    >
                      Voir tous les domaines
                    </button>
                  )}
                  <a
                    href="https://wa.me/22650656417?text=Bonjour%20ELECTRO-MEN%20Acad%C3%A9mie%2C%20je%20souhaite%20%C3%AAtre%20inform%C3%A9%20d%C3%A8s%20la%20publication%20des%20prochaines%20formations."
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-gold-bright inline-flex h-10 items-center justify-center gap-2 rounded-xl px-5 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53] focus-visible:ring-offset-2"
                  >
                    <MessageCircle size={15} />
                    Être informé sur WhatsApp
                  </a>
                </div>
              </div>
            ) : (
              <div
                key={selectedDomain}
                className="grid gap-5 md:grid-cols-2 lg:grid-cols-3"
              >
                {filteredResources.map((resource, index) => {
                  const domain = getResourceDomain(resource)
                  const DomainIcon = getDomainIcon(domain)
                  return (
                    <article
                      key={resource.id}
                      style={{ animationDelay: `${Math.min(index * 55, 280)}ms` }}
                      className="card-filter-enter group relative flex flex-col overflow-hidden rounded-2xl border border-[#E6DEC8] bg-[#FFFFFF] p-6 shadow-[0_12px_30px_-24px_rgba(143,101,24,0.28)] transition-[border-color,box-shadow,transform] duration-300 ease-out hover:-translate-y-1 hover:border-[#EFC95C] hover:shadow-[0_20px_40px_-20px_rgba(217,167,58,0.38)]"
                    >
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] origin-center scale-x-0 bg-gradient-to-r from-transparent via-[#F0C75E] to-transparent transition-transform duration-300 ease-out group-hover:scale-x-100"
                      />

                      <div className="flex items-start justify-between gap-3">
                        <span className="flex size-10 items-center justify-center rounded-xl border border-[#F0E9D6] bg-[#FFFBF0] text-[#B8841E] transition-transform duration-300 group-hover:scale-105">
                          <DomainIcon size={18} strokeWidth={1.8} />
                        </span>
                        <span className="font-mono text-xs tabular-nums text-stone-400">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                      </div>

                      <p className="mt-4 text-xs font-semibold text-[#8F6518]">
                        {resource.subject}
                        {resource.level && (
                          <>
                            <span aria-hidden="true" className="mx-1.5 text-[#D8CCA9]">·</span>
                            <span className="font-medium text-stone-600">{resource.level}</span>
                          </>
                        )}
                      </p>

                      <h3 className="mt-2 text-lg font-bold leading-snug tracking-tight text-[#1A1A1A] transition-colors group-hover:text-[#8F6518]">
                        {resource.title}
                      </h3>

                      <p className="mt-2 flex-1 text-sm leading-relaxed text-stone-600">
                        {resource.summary}
                      </p>

                      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#F0E9D6] pt-4 text-xs text-stone-600">
                        {resource.format && (
                          <span className="inline-flex items-center gap-1.5">
                            <BookOpenCheck size={13} className="text-[#C8962E]" />
                            {resource.format}
                          </span>
                        )}
                        {resource.duration && (
                          <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                            <Clock3 size={13} className="text-[#C8962E]" />
                            {resource.duration}
                          </span>
                        )}
                      </div>

                      <a
                        href={buildResourceWhatsAppUrl(resource)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-gold-bright mt-5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53] focus-visible:ring-offset-2"
                      >
                        S’inscrire / Renseignements
                        <ArrowUpRight size={14} />
                      </a>
                    </article>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  )
}
