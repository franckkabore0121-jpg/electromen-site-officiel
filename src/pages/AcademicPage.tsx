import {
  ArrowLeft,
  ArrowUpRight,
  BookOpenCheck,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Cpu,
  GraduationCap,
  Laptop,
  MessageCircle,
  X,
  Zap,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { usePrefersReducedMotion } from '../lib/useScrollReveal'
import type {
  AcademicResource,
  AcademyHeroAnimation,
  AcademySettings,
  StorefrontPage,
} from '../types/publicSpaces'

type AcademyDomainFilter = 'all' | 'electronique' | 'electrotechnique' | 'informatique'

interface AcademicPageProps {
  resources: AcademicResource[]
  academySettings?: AcademySettings | null
  isSettingsLoading?: boolean
  isLoading: boolean
  onNavigate: (page: StorefrontPage) => void
}

const DOMAIN_FILTERS: {
  id: AcademyDomainFilter
  label: string
  icon?: typeof Laptop
}[] = [
  { id: 'all', label: 'Tous domaines' },
  { id: 'electronique', label: 'Électronique', icon: Cpu },
  { id: 'electrotechnique', label: 'Électrotechnique', icon: Zap },
  { id: 'informatique', label: 'Informatique', icon: Laptop },
]

const OFFICIAL_DOMAINS = [
  { id: 'electronique' as const, label: 'Électronique', icon: Cpu },
  { id: 'electrotechnique' as const, label: 'Électrotechnique', icon: Zap },
  { id: 'informatique' as const, label: 'Informatique', icon: Laptop },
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
  if (
    hay.includes('informatique') ||
    hay.includes('reseau') ||
    hay.includes('web') ||
    hay.includes('sql')
  ) {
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

function formatPriceFcfa(price?: number | null): string {
  if (typeof price === 'number' && Number.isFinite(price) && price > 0) {
    return `${price.toLocaleString('fr-FR')} FCFA`
  }
  return 'Sur demande'
}

function buildResourceWhatsAppUrl(resource: AcademicResource): string {
  const priceLabel =
    typeof resource.price_fcfa === 'number' && resource.price_fcfa > 0
      ? `Tarif : ${resource.price_fcfa.toLocaleString('fr-FR')} FCFA`
      : ''
  const message = [
    'Bonjour ELECTRO-MEN Académie, je souhaite m’inscrire à la formation :',
    resource.title,
    resource.subject ? `Domaine : ${resource.subject}` : '',
    resource.duration ? `Durée : ${resource.duration}` : '',
    priceLabel,
  ]
    .filter(Boolean)
    .join('\n')

  return `https://wa.me/22650656417?text=${encodeURIComponent(message)}`
}

function getHeroAnimationClasses(animation: AcademyHeroAnimation): {
  frame: string
  image: string
} {
  switch (animation) {
    case 'soft_float':
      return { frame: '', image: 'academy-hero-float' }
    case 'parallax_breath':
      return { frame: '', image: 'academy-hero-breath' }
    case 'static':
      return { frame: '', image: '' }
    case 'gold_shimmer':
    default:
      return { frame: 'academy-hero-shimmer', image: '' }
  }
}

export default function AcademicPage({
  resources,
  academySettings,
  isSettingsLoading = false,
  isLoading,
  onNavigate,
}: AcademicPageProps) {
  const [selectedDomain, setSelectedDomain] = useState<AcademyDomainFilter>('all')
  const [activeResource, setActiveResource] = useState<AcademicResource | null>(null)
  const [failedHeroSrcs, setFailedHeroSrcs] = useState<Record<string, boolean>>({})
  const [failedCardImages, setFailedCardImages] = useState<Record<string, boolean>>({})
  const [activeSlideIndex, setActiveSlideIndex] = useState(0)
  const [isCarouselPaused, setIsCarouselPaused] = useState(false)
  const prefersReducedMotion = usePrefersReducedMotion()
  const catalogRef = useRef<HTMLElement | null>(null)

  const heroAnimation: AcademyHeroAnimation = academySettings?.heroAnimation ?? 'gold_shimmer'
  const rawHeroImages = useMemo(() => {
    if (academySettings?.heroImages && academySettings.heroImages.length > 0) {
      return academySettings.heroImages
    }
    const single = academySettings?.heroImageUrl?.trim()
    return single ? [single] : []
  }, [academySettings?.heroImages, academySettings?.heroImageUrl])

  const heroImagesKey = rawHeroImages.join('|')

  // Reset failure tracking and slide index whenever Admin updates the poster list.
  useEffect(() => {
    setFailedHeroSrcs({})
    setActiveSlideIndex(0)
  }, [heroImagesKey])

  const visibleHeroImages = useMemo(
    () => rawHeroImages.filter((url) => !failedHeroSrcs[url]),
    [rawHeroImages, failedHeroSrcs],
  )

  const hasMultipleSlides = visibleHeroImages.length > 1
  const currentSlideIndex =
    visibleHeroImages.length > 0 ? activeSlideIndex % visibleHeroImages.length : 0

  useEffect(() => {
    if (!hasMultipleSlides || isCarouselPaused || prefersReducedMotion) return
    const timer = window.setInterval(() => {
      setActiveSlideIndex((prev) => (prev + 1) % visibleHeroImages.length)
    }, 5500)
    return () => window.clearInterval(timer)
  }, [hasMultipleSlides, isCarouselPaused, prefersReducedMotion, visibleHeroImages.length])

  const goPrevSlide = () => {
    if (!hasMultipleSlides) return
    setActiveSlideIndex(
      (prev) => (prev - 1 + visibleHeroImages.length) % visibleHeroImages.length,
    )
  }

  const goNextSlide = () => {
    if (!hasMultipleSlides) return
    setActiveSlideIndex((prev) => (prev + 1) % visibleHeroImages.length)
  }

  useEffect(() => {
    if (!activeResource) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActiveResource(null)
    }
    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
    }
  }, [activeResource])

  const filteredResources = useMemo(() => {
    if (selectedDomain === 'all') return resources
    return resources.filter((resource) => getResourceDomain(resource) === selectedDomain)
  }, [resources, selectedDomain])

  const domainCounts = useMemo(() => {
    const counts: Record<AcademyDomainFilter, number> = {
      all: resources.length,
      electronique: 0,
      electrotechnique: 0,
      informatique: 0,
    }
    for (const resource of resources) {
      const domain = getResourceDomain(resource)
      if (domain !== 'other') counts[domain] += 1
    }
    return counts
  }, [resources])

  const heroTitle = academySettings?.heroTitle?.trim() || null
  const heroSubtitle =
    academySettings?.heroSubtitle?.trim() ||
    'Formation pratique : apprendre avec des livrables et des compétences concrètes.'
  const ctaLabel = academySettings?.ctaLabel?.trim() || 'Explorer les formations'
  const ctaUrl = academySettings?.ctaUrl?.trim() || null
  const showCta = !academySettings?.hideCta
  const animationClasses = getHeroAnimationClasses(heroAnimation)

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-[#FAF7EE] text-[#1A1A1A]">
      {/* Bandeau Hero immersif et lumineux */}
      <section className="border-b border-[#E6DEC8]/80 bg-white">
        <div className="mx-auto max-w-6xl px-4 pb-10 pt-6 sm:px-6 sm:pb-14 sm:pt-9 lg:px-8">
          <button
            type="button"
            onClick={() => onNavigate('accueil')}
            className="mb-6 inline-flex items-center gap-2 text-xs font-medium text-stone-500 transition-colors hover:text-[#8F6518] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53] focus-visible:ring-offset-2"
          >
            <ArrowLeft size={15} />
            Retour au catalogue
          </button>

          <div className="mx-auto max-w-3xl text-center">
            <h1 className="academy-rise text-balance text-2xl font-semibold tracking-tight text-[#1A1A1A] sm:text-3xl md:text-4xl">
              {heroTitle ? (
                heroTitle
              ) : (
                <>
                  ELECTRO-MEN{' '}
                  <span className="bg-gradient-to-b from-[#F2CC63] via-[#C8962E] to-[#8F6518] bg-clip-text font-bold text-transparent">
                    ACADÉMIQUE
                  </span>
                </>
              )}
            </h1>

            <p className="academy-rise-delay mx-auto mt-3 max-w-2xl text-balance text-sm leading-relaxed text-stone-600 sm:text-base md:text-lg">
              {heroSubtitle}
            </p>

            {showCta && (
              <div className="mt-5 flex items-center justify-center">
                {ctaUrl ? (
                  <a
                    href={ctaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-gold-bright inline-flex h-10 items-center justify-center gap-2 rounded-xl px-5 text-xs font-bold tracking-wide sm:h-11 sm:px-6 sm:text-sm"
                  >
                    <span>{ctaLabel}</span>
                    <ArrowUpRight size={15} />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }
                    className="btn-gold-bright inline-flex h-10 items-center justify-center gap-2 rounded-xl px-5 text-xs font-bold tracking-wide sm:h-11 sm:px-6 sm:text-sm"
                  >
                    <span>{ctaLabel}</span>
                    <ArrowUpRight size={15} />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Carrousel d'affiches Hero (fixe si 1 seule affiche, défilement fluide si 2+) — 100 % visible sans coupure */}
          <div className="mt-8 sm:mt-10">
            <div
              className="group/hero relative mx-auto max-w-5xl overflow-hidden rounded-[22px] border border-[#E6DEC8] bg-gradient-to-b from-white via-[#FCFBF6] to-[#F7F1E1] p-1.5 shadow-[0_22px_54px_-28px_rgba(143,101,24,0.3)] sm:p-2"
              onMouseEnter={() => setIsCarouselPaused(true)}
              onMouseLeave={() => setIsCarouselPaused(false)}
              onFocusCapture={() => setIsCarouselPaused(true)}
              onBlurCapture={() => setIsCarouselPaused(false)}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-8 top-0 z-10 h-[1.5px] bg-gradient-to-r from-transparent via-[#F2CB57] to-transparent opacity-80"
              />
              <div
                className={`relative flex aspect-[16/9] w-full items-center justify-center overflow-hidden rounded-[16px] bg-gradient-to-br from-[#FFFFFF] via-[#FAF7EE] to-[#F5EBD0]/55 sm:aspect-[21/9] ${
                  visibleHeroImages.length > 0 ? animationClasses.frame : ''
                }`}
              >
                {visibleHeroImages.length > 0 ? (
                  <>
                    {visibleHeroImages.map((src, idx) => {
                      const isActive = idx === currentSlideIndex
                      return (
                        <div
                          key={src}
                          aria-hidden={!isActive}
                          className={`absolute inset-0 flex items-center justify-center p-2 transition-opacity duration-700 ease-out sm:p-3 ${
                            isActive ? 'z-[1] opacity-100' : 'pointer-events-none z-0 opacity-0'
                          }`}
                        >
                          <img
                            src={src}
                            alt={
                              heroTitle
                                ? `${heroTitle}${hasMultipleSlides ? ` — affiche ${idx + 1}` : ''}`
                                : `ELECTRO-MEN ACADÉMIQUE${hasMultipleSlides ? ` — affiche ${idx + 1}` : ''}`
                            }
                            width={1280}
                            height={550}
                            loading={idx === 0 ? 'eager' : 'lazy'}
                            decoding={idx === 0 ? 'sync' : 'async'}
                            fetchPriority={idx === 0 ? 'high' : 'auto'}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedHeroSrcs((prev) => ({ ...prev, [src]: true }))
                            }
                            className={`max-h-full max-w-full select-none rounded-[10px] object-contain object-center ${
                              isActive ? animationClasses.image : ''
                            }`}
                          />
                        </div>
                      )
                    })}

                    {hasMultipleSlides && (
                      <>
                        <button
                          type="button"
                          onClick={goPrevSlide}
                          aria-label="Affiche précédente"
                          className="absolute left-3 top-1/2 z-20 flex size-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#E6DEC8] bg-white/90 text-stone-700 shadow-sm backdrop-blur-[2px] transition-all hover:border-[#D4B45A] hover:bg-white hover:text-[#8F6518] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53]"
                        >
                          <ChevronLeft size={18} />
                        </button>
                        <button
                          type="button"
                          onClick={goNextSlide}
                          aria-label="Affiche suivante"
                          className="absolute right-3 top-1/2 z-20 flex size-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#E6DEC8] bg-white/90 text-stone-700 shadow-sm backdrop-blur-[2px] transition-all hover:border-[#D4B45A] hover:bg-white hover:text-[#8F6518] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53]"
                        >
                          <ChevronRight size={18} />
                        </button>
                        <div
                          className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-[#E6DEC8]/90 bg-white/90 px-2.5 py-1 shadow-xs backdrop-blur-[2px]"
                          role="tablist"
                          aria-label="Affiches de l’Académie"
                        >
                          {visibleHeroImages.map((_, idx) => {
                            const active = idx === currentSlideIndex
                            return (
                              <button
                                key={idx}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                aria-label={`Afficher l’affiche ${idx + 1}`}
                                onClick={() => setActiveSlideIndex(idx)}
                                className={`h-1.5 rounded-full transition-all duration-300 ${
                                  active
                                    ? 'w-5 bg-[#C8962E]'
                                    : 'w-1.5 bg-[#D8CCA9] hover:bg-[#C8962E]/60'
                                }`}
                              />
                            )
                          })}
                        </div>
                      </>
                    )}
                  </>
                ) : isSettingsLoading ? (
                  <div
                    className="em-skeleton size-full"
                    aria-busy="true"
                    aria-label="Chargement de l’affiche"
                  />
                ) : (
                  <div className="flex size-full flex-col items-center justify-center px-6 text-center">
                    <span className="flex size-16 items-center justify-center rounded-2xl border border-[#E6DEC8] bg-white text-[#C8962E] shadow-[0_10px_28px_-16px_rgba(143,101,24,0.35)]">
                      <GraduationCap size={30} strokeWidth={1.5} />
                    </span>
                    <p className="mt-4 text-sm font-semibold tracking-wide text-[#1A1A1A]">
                      {heroTitle || 'ELECTRO-MEN ACADÉMIQUE'}
                    </p>
                    <p className="mt-1 max-w-md text-xs text-stone-500">
                      Aucune affiche publiée pour le moment depuis l’administration.
                    </p>
                  </div>
                )}
              </div>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-10 bottom-0 h-[1px] bg-gradient-to-r from-transparent via-[#E6DEC8] to-transparent"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Filtres par domaines + grille de formations homogène */}
      <section
        ref={catalogRef}
        aria-labelledby="catalogue-formations-heading"
        className="mx-auto max-w-6xl px-4 pb-20 pt-10 sm:px-6 sm:pb-24 sm:pt-14 lg:px-8"
      >
        <div className="flex flex-col gap-4 border-b border-[#E6DEC8] pb-5 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <h2
              id="catalogue-formations-heading"
              className="text-xl font-bold tracking-tight text-[#1A1A1A] sm:text-2xl"
            >
              Catalogue des formations
            </h2>
            <p className="mt-1 text-xs text-stone-600 sm:text-sm">
              Choisissez votre domaine et consultez le programme détaillé.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filtrer par domaine de formation"
            className="flex flex-wrap items-center gap-1.5"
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
                  className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53] sm:px-3.5 ${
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

        <div className="mt-8">
          {isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }, (_, index) => (
                <div
                  key={index}
                  aria-hidden="true"
                  className="flex flex-col overflow-hidden rounded-[16px] border border-[var(--em-border-pearl)] bg-white p-3.5"
                >
                  <div className="em-skeleton aspect-[16/10] w-full rounded-[12px]" />
                  <div className="mt-3.5 space-y-2.5">
                    <div className="em-skeleton h-4 w-28 rounded" />
                    <div className="em-skeleton h-5 w-full rounded" />
                    <div className="em-skeleton h-4 w-3/4 rounded" />
                    <div className="em-skeleton mt-4 h-9 w-full rounded-lg" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredResources.length === 0 ? (
            <div
              role="status"
              className="relative overflow-hidden rounded-2xl border border-[#E6DEC8] bg-white px-6 py-14 text-center shadow-[0_14px_40px_-28px_rgba(143,101,24,0.28)] sm:px-10"
            >
              <div className="relative flex items-center justify-center gap-3">
                {OFFICIAL_DOMAINS.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSelectedDomain(id)}
                    aria-label={label}
                    className={`flex size-11 items-center justify-center rounded-xl border bg-white transition-colors hover:border-[#EFC95C] ${
                      selectedDomain === id
                        ? 'border-[#E6BE53] text-[#8F6518]'
                        : 'border-[#E6DEC8] text-[#B8841E]'
                    }`}
                  >
                    <Icon size={19} strokeWidth={1.7} />
                  </button>
                ))}
              </div>

              <p className="mx-auto mt-5 max-w-xl text-balance text-base font-medium leading-relaxed text-[#1A1A1A]">
                Les formations en électronique, électrotechnique et informatique seront publiées ici prochainement par l’administration.
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                {selectedDomain !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setSelectedDomain('all')}
                    className="btn-gold-outline inline-flex h-10 items-center justify-center rounded-xl px-4 text-xs font-semibold"
                  >
                    Tous domaines
                  </button>
                )}
                <a
                  href="https://wa.me/22650656417?text=Bonjour%20ELECTRO-MEN%20Acad%C3%A9mie%2C%20je%20souhaite%20%C3%AAtre%20inform%C3%A9%20d%C3%A8s%20la%20publication%20des%20prochaines%20formations."
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-gold-bright inline-flex h-10 items-center justify-center gap-2 rounded-xl px-5 text-xs font-bold"
                >
                  <MessageCircle size={15} />
                  Être informé sur WhatsApp
                </a>
              </div>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
              {filteredResources.map((resource) => {
                const domain = getResourceDomain(resource)
                const DomainIcon = getDomainIcon(domain)
                const posterUrl =
                  resource.image_url && !failedCardImages[resource.id]
                    ? resource.image_url
                    : null
                const priceText = formatPriceFcfa(resource.price_fcfa)

                return (
                  <article
                    key={resource.id}
                    className="em-card-shimmer group relative flex h-full flex-col overflow-hidden rounded-[16px] border border-[var(--em-border-pearl)] bg-white shadow-[0_8px_24px_-18px_rgba(26,20,7,0.18)] transition-[border-color,box-shadow,transform] duration-200 ease-out hover:-translate-y-0.5 hover:border-[var(--em-gold-bright)] hover:shadow-[0_16px_32px_-16px_rgba(217,167,58,0.34)]"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] origin-center scale-x-0 bg-gradient-to-r from-transparent via-[#F2CB57] to-transparent transition-transform duration-300 ease-out group-hover:scale-x-100"
                    />

                    {/* Miniature d'affiche */}
                    <button
                      type="button"
                      onClick={() => setActiveResource(resource)}
                      className="relative aspect-[16/10] w-full overflow-hidden border-b border-[#F0ECE2] bg-[#FAF7EE] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E6BE53]"
                    >
                      {posterUrl ? (
                        <img
                          src={posterUrl}
                          alt={resource.title}
                          width={480}
                          height={300}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedCardImages((prev) => ({ ...prev, [resource.id]: true }))
                          }
                          className="size-full object-cover object-center transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="flex size-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#FFFFFF] via-[#FAF7EE] to-[#FFF6D6]/65 px-4 text-center">
                          <span className="flex size-12 items-center justify-center rounded-2xl border border-[#E6DEC8] bg-white text-[#B8841E] shadow-xs">
                            <DomainIcon size={22} strokeWidth={1.6} />
                          </span>
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8F6518]">
                            {resource.subject}
                          </span>
                        </div>
                      )}
                      <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-md border border-[#E6DEC8] bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-[#8F6518] shadow-xs backdrop-blur-[2px]">
                        <DomainIcon size={11} strokeWidth={1.9} />
                        {resource.subject}
                      </span>
                    </button>

                    {/* Corps structuré */}
                    <div className="flex flex-1 flex-col p-4 sm:p-5">
                      <h3 className="text-base font-bold leading-snug tracking-tight text-[#1A1A1A] transition-colors group-hover:text-[#8F6518]">
                        {resource.title}
                      </h3>

                      {resource.summary && (
                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-stone-600 sm:text-[13px]">
                          {resource.summary}
                        </p>
                      )}

                      <div className="mt-auto pt-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F0ECE2] pt-3">
                          <p className="font-mono text-sm font-bold tabular-nums text-[#1A1A1A] sm:text-base">
                            {priceText}
                          </p>
                          {resource.duration && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-[#E6DEC8] bg-[#FAF7EE] px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-stone-700">
                              <Clock3 size={12} className="text-[#B8841E]" />
                              {resource.duration}
                            </span>
                          )}
                        </div>

                        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                          <button
                            type="button"
                            onClick={() => setActiveResource(resource)}
                            className="btn-gold-outline inline-flex h-9 flex-1 items-center justify-center rounded-lg px-3 text-xs font-semibold"
                          >
                            Voir le programme
                          </button>
                          <a
                            href={buildResourceWhatsAppUrl(resource)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-gold-bright inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold"
                          >
                            <span>S’inscrire</span>
                            <ArrowUpRight size={13} />
                          </a>
                        </div>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </section>

      {/* Modale programme de formation */}
      {activeResource && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-stone-900/25 p-4 backdrop-blur-[2px]"
          onClick={() => setActiveResource(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="academy-program-title"
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E6DEC8] bg-white shadow-[0_24px_70px_-24px_rgba(88,70,22,0.28)]"
            onClick={(event) => event.stopPropagation()}
          >
            {activeResource.image_url && !failedCardImages[activeResource.id] && (
              <div className="aspect-[16/9] w-full overflow-hidden border-b border-[#E6DEC8] bg-[#FAF7EE]">
                <img
                  src={activeResource.image_url}
                  alt={activeResource.title}
                  className="size-full object-cover object-center"
                />
              </div>
            )}

            <div className="p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 rounded-md border border-[#E6DEC8] bg-[#FAF7EE] px-2 py-0.5 text-[11px] font-semibold text-[#8F6518]">
                    {activeResource.subject}
                  </span>
                  <h2
                    id="academy-program-title"
                    className="mt-2.5 text-xl font-bold leading-snug tracking-tight text-[#1A1A1A]"
                  >
                    {activeResource.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveResource(null)}
                  aria-label="Fermer"
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#E6DEC8] text-stone-500 transition-colors hover:bg-[#FAF7EE] hover:text-stone-900"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-stone-600">
                <span className="rounded-lg border border-[#E6DEC8] bg-[#FAF7EE] px-2.5 py-1 font-mono font-bold tabular-nums text-[#1A1A1A]">
                  {formatPriceFcfa(activeResource.price_fcfa)}
                </span>
                {activeResource.duration && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-[#E6DEC8] bg-white px-2.5 py-1 font-mono tabular-nums">
                    <Clock3 size={12} className="text-[#B8841E]" />
                    {activeResource.duration}
                  </span>
                )}
                {activeResource.level && (
                  <span className="rounded-lg border border-[#E6DEC8] bg-white px-2.5 py-1">
                    {activeResource.level}
                  </span>
                )}
                {activeResource.format && (
                  <span className="rounded-lg border border-[#E6DEC8] bg-white px-2.5 py-1">
                    {activeResource.format}
                  </span>
                )}
              </div>

              <p className="mt-4 text-sm leading-relaxed text-stone-700 whitespace-pre-line">
                {activeResource.summary || 'Le programme détaillé vous sera communiqué lors de votre inscription.'}
              </p>

              <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setActiveResource(null)}
                  className="btn-gold-outline inline-flex h-10 flex-1 items-center justify-center rounded-xl px-4 text-xs font-semibold"
                >
                  Fermer
                </button>
                <a
                  href={buildResourceWhatsAppUrl(activeResource)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-gold-bright inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold"
                >
                  <MessageCircle size={15} className="text-emerald-700" />
                  S’inscrire sur WhatsApp
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
