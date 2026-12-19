import {
  ArrowDown,
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  FileText,
  MessageCircle,
  Package,
  Pause,
  Play,
  TrendingUp,
  XCircle,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  OFFICIAL_RULES_META,
  getOfficialRulesUrl,
  type OperationsState,
} from '../lib/investorApi'
import { getProductImageUrl, isDirectVideoUrl } from '../lib/media'
import { usePrefersReducedMotion } from '../lib/useScrollReveal'
import { createProductOrderUrl } from '../lib/whatsapp'
import type { Product } from '../types/product'

interface HeroShowcaseProps {
  featuredProduct: Product | null
  isLoading: boolean
  productCount: number
  operations?: OperationsState | null
  onInspectProduct: (product: Product) => void
  onExploreCatalog: () => void
  onOpenInvest?: () => void
}

const fallbackWhatsappUrl = 'https://wa.me/22650656417'

export default function HeroShowcase({
  featuredProduct,
  isLoading,
  productCount,
  operations,
  onInspectProduct,
  onExploreCatalog,
  onOpenInvest,
}: HeroShowcaseProps) {
  const prefersReducedMotion = usePrefersReducedMotion()
  const [isPlaying, setIsPlaying] = useState(!prefersReducedMotion)
  const [videoFailed, setVideoFailed] = useState(false)
  const [imageFailed, setImageFailed] = useState(false)
  const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null)

  const directVideoUrl = featuredProduct ? isDirectVideoUrl(featuredProduct.videoUrl) : null
  const imageUrl = featuredProduct ? getProductImageUrl(featuredProduct) : ''
  const showVideo = Boolean(directVideoUrl && !videoFailed)
  const showImage = Boolean(!showVideo && imageUrl && !imageFailed)

  useEffect(() => {
    setVideoFailed(false)
    setIsPlaying(!prefersReducedMotion)
    if (prefersReducedMotion && videoEl && !videoEl.paused) {
      videoEl.pause()
    }
  }, [featuredProduct?.id, directVideoUrl, prefersReducedMotion, videoEl])

  useEffect(() => {
    setImageFailed(false)
  }, [featuredProduct?.id, imageUrl])

  const isInvestmentsOpen = Boolean(operations?.isInvestmentsOpen)
  const rulesUrl = operations?.rulesUrl ?? getOfficialRulesUrl()

  const investBanner = onOpenInvest ? (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C89B3C]/45 bg-[#FAF8F3] px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700 sm:text-sm">
        <span
          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${
            isInvestmentsOpen
              ? 'border-[#C89B3C] bg-[#0B0D10] text-[#E5C168]'
              : 'border-[#C89B3C]/40 bg-white text-[#8F671E]'
          }`}
        >
          <span
            className={`size-1.5 rounded-full ${
              isInvestmentsOpen ? 'bg-[#E5C168]' : 'bg-[#8F671E]/70'
            }`}
          />
          {operations ? (isInvestmentsOpen ? 'Ouvert' : 'En veille') : 'En veille'}
        </span>
        <a
          href={rulesUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-medium text-[#8F671E] underline decoration-[#C89B3C]/60 underline-offset-4 hover:text-[#0B0D10]"
        >
          <FileText size={14} />
          {OFFICIAL_RULES_META.filename} ({OFFICIAL_RULES_META.pages} p., {OFFICIAL_RULES_META.sizeLabel})
          <ExternalLink size={12} />
        </a>
        <span className="text-xs text-slate-500">
          Participation soumise au risque de perte, sans garantie absolue.
        </span>
      </div>
      <button
        type="button"
        onClick={onOpenInvest}
        className="inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[#C89B3C] bg-[#C89B3C] px-4 text-sm font-semibold text-[#0B0D10] transition hover:bg-[#E5C168] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C89B3C] focus-visible:ring-offset-2"
      >
        <TrendingUp size={16} />
        Investir
      </button>
    </div>
  ) : null

  if (!featuredProduct && !isLoading) {
    return investBanner
  }

  const togglePlayback = () => {
    if (!videoEl) return
    if (videoEl.paused) {
      void videoEl.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false))
    } else {
      videoEl.pause()
      setIsPlaying(false)
    }
  }

  const canOrderFeatured = Boolean(
    featuredProduct && featuredProduct.inStock && featuredProduct.stock > 0,
  )
  const heroSpecs = featuredProduct ? featuredProduct.specs.slice(0, 3) : []
  const categoryLabel = featuredProduct
    ? (featuredProduct.categoryLabel || featuredProduct.category || '').trim()
    : ''

  return (
    <>
      {investBanner}
      <section
        aria-label="Produit vedette"
        className="mb-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs sm:mb-10"
      >
      <div className="grid items-stretch lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <div className="flex flex-col justify-between gap-6 p-6 sm:p-8">
          <div className="space-y-4">
            {featuredProduct && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {categoryLabel && (
                  <span className="inline-flex items-center rounded-md border border-sky-200 bg-sky-50 px-2.5 py-0.5 font-semibold text-sky-700">
                    {categoryLabel}
                  </span>
                )}
                {featuredProduct.brand && (
                  <span className="font-semibold uppercase tracking-wide text-slate-600">
                    {featuredProduct.brand}
                  </span>
                )}
                {featuredProduct.ref && (
                  <span className="font-mono tabular-nums text-slate-500">
                    · Réf. {featuredProduct.ref}
                  </span>
                )}
              </div>
            )}

            {isLoading && !featuredProduct ? (
              <div className="space-y-3">
                <div className="h-9 w-3/4 animate-pulse rounded-lg bg-slate-100" />
                <div className="h-5 w-full max-w-lg animate-pulse rounded-md bg-slate-100" />
              </div>
            ) : featuredProduct ? (
              <>
                <h2 className="max-w-2xl text-2xl font-bold leading-tight tracking-[-0.025em] text-slate-900 [text-wrap:balance] sm:text-3xl">
                  {featuredProduct.name}
                </h2>
                {featuredProduct.description && (
                  <p className="line-clamp-3 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-[15px]">
                    {featuredProduct.description}
                  </p>
                )}
              </>
            ) : null}

            {heroSpecs.length > 0 && (
              <dl className="grid max-w-xl grid-cols-1 gap-3 border-y border-slate-100 py-3.5 sm:grid-cols-3">
                {heroSpecs.map((spec, index) => (
                  <div key={`${spec.key}-${index}`} className="min-w-0">
                    <dt className="truncate text-[11px] font-medium text-slate-500">
                      {spec.key}
                    </dt>
                    <dd className="mt-0.5 truncate text-sm font-semibold tabular-nums text-slate-900">
                      {spec.value}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          {featuredProduct && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                {featuredProduct.price > 0 && (
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-2xl font-bold tracking-tight tabular-nums text-slate-900 sm:text-3xl">
                      {featuredProduct.price.toLocaleString('fr-FR')}{' '}
                      <span className="text-sm font-semibold text-slate-500">FCFA</span>
                    </span>
                    {featuredProduct.oldPrice !== null &&
                      featuredProduct.oldPrice > featuredProduct.price && (
                        <span className="text-sm font-medium tabular-nums text-slate-400 line-through">
                          {featuredProduct.oldPrice.toLocaleString('fr-FR')} FCFA
                        </span>
                      )}
                  </div>
                )}

                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums ${
                    canOrderFeatured ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                >
                  {canOrderFeatured ? (
                    <>
                      <CheckCircle2 size={15} />
                      En stock ({featuredProduct.stock})
                    </>
                  ) : (
                    <>
                      <XCircle size={15} />
                      Rupture de stock
                    </>
                  )}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={
                    canOrderFeatured
                      ? createProductOrderUrl(featuredProduct)
                      : fallbackWhatsappUrl
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-emerald-600 px-5 text-sm font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-emerald-700 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
                >
                  <MessageCircle size={16} />
                  Commander sur WhatsApp
                </a>

                <button
                  type="button"
                  onClick={() => onInspectProduct(featuredProduct)}
                  className="inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-900 transition-[border-color,color,background-color,transform] duration-150 hover:border-sky-500 hover:bg-sky-50 hover:text-sky-700 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
                >
                  Voir la fiche
                  <ArrowUpRight size={16} />
                </button>

                {productCount > 1 && (
                  <button
                    type="button"
                    onClick={onExploreCatalog}
                    className="inline-flex h-11 items-center gap-1.5 whitespace-nowrap px-3 text-sm font-semibold text-sky-700 transition-colors hover:text-sky-800 focus-visible:outline-none focus-visible:underline"
                  >
                    Catalogue ({productCount})
                    <ArrowDown size={15} />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="group relative flex min-h-[260px] items-center justify-center overflow-hidden border-t border-slate-200 bg-white p-6 sm:min-h-[320px] sm:p-8 lg:border-l lg:border-t-0">
          {isLoading && !featuredProduct ? (
            <div className="flex flex-col items-center gap-3 text-slate-500">
              <span className="size-7 animate-spin rounded-full border-2 border-slate-200 border-t-sky-500" />
              <span className="text-xs font-medium">Chargement…</span>
            </div>
          ) : showVideo && directVideoUrl ? (
            <>
              <video
                ref={setVideoEl}
                src={directVideoUrl}
                poster={imageUrl || undefined}
                autoPlay={!prefersReducedMotion}
                muted
                loop
                playsInline
                preload="metadata"
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onError={() => setVideoFailed(true)}
                className="max-h-[360px] w-full rounded-lg bg-white object-contain"
              />
              <button
                type="button"
                onClick={togglePlayback}
                aria-label={
                  isPlaying
                    ? 'Mettre la vidéo de présentation en pause'
                    : 'Lire la vidéo de présentation'
                }
                className="absolute bottom-4 right-4 z-10 inline-flex size-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-900 shadow-xs transition-[border-color,color,transform] duration-150 hover:border-sky-500 hover:text-sky-700 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
              >
                {isPlaying ? <Pause size={15} /> : <Play size={15} />}
              </button>
            </>
          ) : showImage && featuredProduct ? (
            <img
              src={imageUrl}
              alt={featuredProduct.name}
              loading="eager"
              decoding="sync"
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="h-auto max-h-[360px] w-auto max-w-full transform-gpu select-none object-contain transition-transform duration-300 ease-out group-hover:scale-[1.03]"
            />
          ) : featuredProduct ? (
            <div className="flex flex-col items-center justify-center gap-2 text-center text-slate-400">
              <span className="flex size-14 items-center justify-center rounded-xl border border-slate-200 bg-slate-50">
                <Package size={28} strokeWidth={1.5} />
              </span>
              <span className="text-xs font-medium text-slate-500">Visuel non disponible</span>
            </div>
          ) : null}
        </div>
      </div>
    </section>
    </>
  )
}
