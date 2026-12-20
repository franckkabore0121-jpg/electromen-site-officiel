import { Cpu, Laptop, Package, Zap } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { getProductImageUrl } from '../lib/media'
import { usePrefersReducedMotion } from '../lib/useScrollReveal'
import { useTiltMotion } from '../lib/useTiltMotion'
import type { Product } from '../types/product'

interface HeroShowcaseProps {
  products?: Product[]
  featuredProduct: Product | null
  isLoading: boolean
  productCount: number
  onInspectProduct: (product: Product) => void
  onExploreCatalog: () => void
}

function getDomainIcon(product: Product) {
  const hay = `${product.category} ${product.categoryLabel} ${product.domain}`
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  if (hay.includes('electrotechnique')) return Zap
  if (hay.includes('informatique')) return Laptop
  if (hay.includes('electronique')) return Cpu
  return Package
}

export default function HeroShowcase({
  products = [],
  featuredProduct,
  onInspectProduct,
  onExploreCatalog,
}: HeroShowcaseProps) {
  const prefersReducedMotion = usePrefersReducedMotion()
  const [activeIndex, setActiveIndex] = useState(0)
  const [isPaused, setIsPaused] = useState(false)
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({})
  const tiltRef = useTiltMotion<HTMLDivElement>({ maxRotateDeg: 4, maxScrollShiftPx: 8 })

  const slides = useMemo(() => {
    const flagged = products.filter(
      (p) => p.isFlashSale || p.isPromo || p.isFeaturedOnHome || p.isPremium,
    )
    const source = flagged.length > 0 ? flagged : products
    if (source.length > 0) return source.slice(0, 6)
    return featuredProduct ? [featuredProduct] : []
  }, [products, featuredProduct])

  useEffect(() => {
    if (activeIndex >= slides.length) setActiveIndex(0)
  }, [activeIndex, slides.length])

  useEffect(() => {
    if (slides.length <= 1 || isPaused || prefersReducedMotion) return
    const timer = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % slides.length)
    }, 4800)
    return () => window.clearInterval(timer)
  }, [slides.length, isPaused, prefersReducedMotion])

  if (slides.length === 0) {
    return null
  }

  return (
    <section aria-label="Ventes Flash" className="mb-6 sm:mb-8">
      <div
        ref={tiltRef}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onFocus={() => setIsPaused(true)}
        onBlur={() => setIsPaused(false)}
        className="tilt-stage relative overflow-hidden rounded-2xl border border-[#E6DEC8] bg-[#FFFFFF] shadow-[0_16px_40px_-24px_rgba(143,101,24,0.3)]"
      >
        <div className="relative h-[22rem] w-full sm:h-[25rem] lg:h-[27rem]">
          {slides.map((product, index) => {
            const isActive = index === activeIndex
            const imageUrl = getProductImageUrl(product)
            const showImage = Boolean(imageUrl && !failedImages[product.id])
            const DomainIcon = getDomainIcon(product)

            return (
              <div
                key={product.id}
                aria-hidden={!isActive}
                className={`absolute inset-0 size-full ${
                  prefersReducedMotion
                    ? isActive
                      ? 'z-[2] opacity-100'
                      : 'pointer-events-none z-0 opacity-0'
                    : `transition-opacity duration-700 ease-in-out ${
                        isActive ? 'z-[2] opacity-100' : 'pointer-events-none z-0 opacity-0'
                      }`
                }`}
              >
                {/* Full-size luminous pure-white mirror stage */}
                <button
                  type="button"
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => onInspectProduct(product)}
                  aria-label={product.name}
                  className="relative flex size-full flex-col overflow-hidden bg-[#FFFFFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E6BE53]"
                >
                  {showImage ? (
                    <div className="tilt-media flex size-full flex-col items-center justify-center px-6 pb-8 pt-4 sm:pb-6">
                      <div className="relative flex min-h-0 w-full flex-1 items-center justify-center">
                        <img
                          src={imageUrl}
                          alt={product.name}
                          loading={index === 0 ? 'eager' : 'lazy'}
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [product.id]: true }))
                          }
                          className={`max-h-full w-full select-none object-contain object-center drop-shadow-[0_14px_24px_rgba(143,101,24,0.12)] ${
                            prefersReducedMotion
                              ? ''
                              : `transition-transform duration-[4200ms] ease-out ${
                                  isActive && !isPaused ? 'scale-[1.03]' : 'scale-100'
                                }`
                          }`}
                        />
                      </div>

                      {/* Hair-thin mirror line + soft white reflection */}
                      <span
                        aria-hidden="true"
                        className="h-px w-2/3 max-w-md bg-gradient-to-r from-transparent via-[#E6BE53]/30 to-transparent"
                      />
                      <div
                        aria-hidden="true"
                        className="relative h-14 w-full shrink-0 overflow-hidden sm:h-16"
                      >
                        <img
                          src={imageUrl}
                          alt=""
                          aria-hidden="true"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="flash-mirror-reflection size-full select-none object-contain object-bottom"
                        />
                      </div>
                    </div>
                  ) : (
                    <span className="tilt-media flex size-full flex-col items-center justify-center bg-[#FFFFFF] text-[#C8962E]">
                      <DomainIcon size={54} strokeWidth={1.3} />
                      <DomainIcon
                        size={46}
                        strokeWidth={1.15}
                        aria-hidden="true"
                        className="flash-mirror-reflection -mt-1"
                      />
                    </span>
                  )}

                  {/* Pure-white mirror reflection with discreet thin golden thread */}
                  {isActive && !prefersReducedMotion && (
                    <span
                      key={`sheen-${product.id}-${activeIndex}`}
                      aria-hidden="true"
                      style={{ animationPlayState: isPaused ? 'paused' : 'running' }}
                      className="flash-mirror-sheen"
                    />
                  )}
                </button>

                {/* Ultra-transparent corner typography + discreet CTA without any blocking frame */}
                <div className="pointer-events-none absolute inset-x-4 bottom-3 z-10 flex items-end justify-between gap-4 sm:inset-x-6 sm:bottom-4">
                  <h2
                    className={`hero-text-halo pointer-events-none max-w-[68%] truncate text-sm font-medium tracking-tight text-[#1A1A1A]/80 sm:text-base ${
                      prefersReducedMotion
                        ? ''
                        : `transition-all duration-700 ease-out ${
                            isActive ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0'
                          }`
                    }`}
                  >
                    {product.name}
                  </h2>

                  <button
                    type="button"
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => onExploreCatalog()}
                    className="hero-text-halo pointer-events-auto inline-flex h-7 shrink-0 items-center justify-center whitespace-nowrap rounded-full border border-[#E6BE53]/50 bg-[#FFFFFF]/40 px-3 text-[11px] font-semibold tracking-wide text-[#6E4F12]/90 backdrop-blur-[2px] transition-colors hover:border-[#E6BE53] hover:bg-[#FFFFFF]/75 hover:text-[#1A1407] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53] focus-visible:ring-offset-1"
                  >
                    Voir nos offres
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
