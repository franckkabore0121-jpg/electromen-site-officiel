import {
  ArrowDown,
  ArrowUpRight,
  MessageCircle,
  Pause,
  Play,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { getProductImageUrl, isDirectVideoUrl } from '../lib/media'
import {
  useCanHoverFinePointer,
  usePrefersReducedMotion,
} from '../lib/useScrollReveal'
import { createProductOrderUrl } from '../lib/whatsapp'
import type { Product } from '../types/product'

interface HeroShowcaseProps {
  featuredProduct: Product | null
  isLoading: boolean
  productCount: number
  onInspectProduct: (product: Product) => void
  onExploreCatalog: () => void
}

const fallbackWhatsappUrl = 'https://wa.me/22650656417'

export default function HeroShowcase({
  featuredProduct,
  isLoading,
  productCount,
  onInspectProduct,
  onExploreCatalog,
}: HeroShowcaseProps) {
  const prefersReducedMotion = usePrefersReducedMotion()
  const canHoverFinePointer = useCanHoverFinePointer()
  const stageRef = useRef<HTMLDivElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const rafRef = useRef<number | null>(null)

  const [isPlaying, setIsPlaying] = useState(!prefersReducedMotion)
  const [videoFailed, setVideoFailed] = useState(false)
  const [imageFailed, setImageFailed] = useState(false)

  const directVideoUrl = featuredProduct ? isDirectVideoUrl(featuredProduct.videoUrl) : null
  const imageUrl = featuredProduct ? getProductImageUrl(featuredProduct) : ''
  const showVideo = Boolean(directVideoUrl && !videoFailed)
  const showImage = Boolean(!showVideo && imageUrl && !imageFailed)

  useEffect(() => {
    setVideoFailed(false)
    setIsPlaying(!prefersReducedMotion)
    if (prefersReducedMotion && videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause()
    }
  }, [featuredProduct?.id, directVideoUrl, prefersReducedMotion])

  useEffect(() => {
    setImageFailed(false)
  }, [featuredProduct?.id, imageUrl])

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    }
  }, [])

  if (!featuredProduct && !isLoading) {
    return null
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!canHoverFinePointer || prefersReducedMotion || event.pointerType !== 'mouse') return
    const container = stageRef.current
    if (!container) return

    const rect = container.getBoundingClientRect()
    const offsetX = (event.clientX - rect.left) / rect.width - 0.5
    const offsetY = (event.clientY - rect.top) / rect.height - 0.5

    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(() => {
      container.style.setProperty('--parallax-x', `${(offsetX * 12).toFixed(2)}px`)
      container.style.setProperty('--parallax-y', `${(offsetY * 12).toFixed(2)}px`)
    })
  }

  const handlePointerLeave = () => {
    const container = stageRef.current
    if (!container) return
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    container.style.setProperty('--parallax-x', '0px')
    container.style.setProperty('--parallax-y', '0px')
  }

  const togglePlayback = () => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) {
      void video.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false))
    } else {
      video.pause()
      setIsPlaying(false)
    }
  }

  const highlightFlag = featuredProduct
    ? featuredProduct.isFlashSale
      ? 'Vente flash'
      : featuredProduct.isNew || featuredProduct.isNewArrival
        ? 'Nouveau'
        : featuredProduct.isPromo
          ? 'Promo'
          : featuredProduct.isPremium
            ? 'Premium'
            : ''
    : ''

  const secondaryBadges = featuredProduct
    ? [featuredProduct.categoryLabel, featuredProduct.brand, featuredProduct.ref].filter(
        (item): item is string => Boolean(item && item.trim()),
      )
    : []

  const heroSpecs = featuredProduct ? featuredProduct.specs.slice(0, 3) : []
  const canOrderFeatured = Boolean(
    featuredProduct && featuredProduct.inStock && featuredProduct.stock > 0,
  )

  return (
    <section
      aria-label="Produit vedette"
      className="mb-10 overflow-hidden rounded-2xl border border-gold-200 bg-white/85 shadow-sm backdrop-blur-sm sm:mb-12"
    >
      <div className="grid items-stretch lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <div className="flex flex-col justify-between gap-6 p-6 sm:p-8 lg:p-10">
          <div className="space-y-5">
            {(highlightFlag || secondaryBadges.length > 0) && (
              <div className="flex flex-wrap items-center gap-2">
                {highlightFlag && (
                  <span className="inline-flex items-center rounded-full border border-gold-500/60 bg-obsidian/95 px-3 py-1 text-[11px] font-semibold text-gold-200 shadow-sm">
                    {highlightFlag}
                  </span>
                )}
                {secondaryBadges.map((badge, index) => (
                  <span
                    key={`${badge}-${index}`}
                    className="inline-flex items-center rounded-full border border-gold-200 bg-gold-50 px-3 py-1 text-[11px] font-semibold text-gold-800"
                  >
                    {badge}
                  </span>
                ))}
              </div>
            )}

            {isLoading && !featuredProduct ? (
              <div className="space-y-3">
                <div className="h-9 w-3/4 animate-pulse rounded-lg bg-slate-100" />
                <div className="h-5 w-full max-w-lg animate-pulse rounded-md bg-slate-100" />
                <div className="h-5 w-2/3 animate-pulse rounded-md bg-slate-100" />
              </div>
            ) : featuredProduct ? (
              <>
                <h2 className="max-w-2xl text-2xl font-semibold tracking-[-0.03em] text-obsidian sm:text-4xl">
                  {featuredProduct.name}
                </h2>
                {featuredProduct.description && (
                  <p className="line-clamp-3 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">
                    {featuredProduct.description}
                  </p>
                )}
              </>
            ) : null}

            {heroSpecs.length > 0 && (
              <dl className="grid max-w-xl grid-cols-1 gap-4 border-y border-gold-200/80 py-4 sm:grid-cols-3">
                {heroSpecs.map((spec, index) => (
                  <div key={`${spec.key}-${index}`} className="min-w-0">
                    <dt className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      {spec.key}
                    </dt>
                    <dd className="mt-1 truncate text-sm font-semibold tabular-nums text-obsidian">
                      {spec.value}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          {featuredProduct && (
            <div className="space-y-5">
              {featuredProduct.price > 0 && (
                <div className="flex flex-wrap items-baseline gap-3">
                  <span className="text-2xl font-bold tracking-tight tabular-nums text-obsidian sm:text-3xl">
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

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onInspectProduct(featuredProduct)}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-gold-300 bg-white px-5 text-sm font-semibold text-gold-800 transition hover:border-gold-bright hover:bg-gold-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-bright focus-visible:ring-offset-2 whitespace-nowrap shrink-0"
                >
                  Voir le produit
                  <ArrowUpRight size={16} />
                </button>

                <a
                  href={
                    canOrderFeatured
                      ? createProductOrderUrl(featuredProduct)
                      : fallbackWhatsappUrl
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-gold-bright bg-gold-metallic px-5 text-sm font-semibold text-obsidian transition hover:border-gold-600 hover:bg-gold-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-bright focus-visible:ring-offset-2 whitespace-nowrap shrink-0"
                >
                  <MessageCircle size={16} />
                  Commander sur WhatsApp
                </a>

                {productCount > 1 && (
                  <button
                    type="button"
                    onClick={onExploreCatalog}
                    className="inline-flex h-11 items-center gap-1.5 px-2 text-sm font-semibold text-gold-700 underline decoration-gold-500 decoration-2 underline-offset-4 transition hover:text-gold-800 whitespace-nowrap shrink-0"
                  >
                    Catalogue ({productCount})
                    <ArrowDown size={15} />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <div
          ref={stageRef}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          className="product-image-stage relative flex min-h-[280px] items-center justify-center overflow-hidden border-t border-gold-200/80 sm:min-h-[360px] lg:min-h-[420px] lg:border-l lg:border-t-0"
        >
          <div
            style={{
              transform:
                'translate3d(var(--parallax-x, 0px), var(--parallax-y, 0px), 0)',
            }}
            className="relative flex h-full w-full items-center justify-center transition-transform duration-300 ease-out"
          >
            {isLoading && !featuredProduct ? (
              <div className="flex flex-col items-center gap-3 text-neutral-800">
                <span className="size-8 animate-spin rounded-full border-2 border-neutral-800/15 border-t-gold-500" />
                <span className="text-xs font-semibold">Chargement…</span>
              </div>
            ) : showVideo && directVideoUrl ? (
              <>
                <video
                  ref={videoRef}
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
                  className="h-full max-h-[440px] w-full object-cover"
                />
                <button
                  type="button"
                  onClick={togglePlayback}
                  aria-label={
                    isPlaying
                      ? 'Mettre la vidéo de présentation en pause'
                      : 'Lire la vidéo de présentation'
                  }
                  className="absolute bottom-4 right-4 z-10 inline-flex size-10 items-center justify-center rounded-full border border-gold-500/60 bg-obsidian/90 text-gold-200 shadow-sm transition hover:border-gold-bright focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-bright focus-visible:ring-offset-2"
                >
                  {isPlaying ? <Pause size={16} /> : <Play size={16} />}
                </button>
              </>
            ) : showImage && featuredProduct ? (
              <img
                src={imageUrl}
                alt={featuredProduct.name}
                onError={() => setImageFailed(true)}
                className="hero-ken-burns max-h-[420px] w-full object-contain p-6 sm:p-10"
              />
            ) : featuredProduct ? (
              <div className="flex max-w-sm flex-col items-center justify-center px-8 py-12 text-center">
                {featuredProduct.ref && (
                  <span className="mb-3 rounded-md border border-gold-200 bg-gold-50 px-2.5 py-1 font-mono text-xs font-bold text-gold-800">
                    {featuredProduct.ref}
                  </span>
                )}
                <p className="text-lg font-semibold text-obsidian">{featuredProduct.name}</p>
                {featuredProduct.categoryLabel && (
                  <p className="mt-1 text-xs font-semibold text-gold-700">
                    {featuredProduct.categoryLabel}
                  </p>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  )
}
