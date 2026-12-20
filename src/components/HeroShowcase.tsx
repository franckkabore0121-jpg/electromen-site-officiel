import { Cpu, Laptop, Package, Zap } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { getProductImageUrl } from '../lib/media'
import { usePrefersReducedMotion } from '../lib/useScrollReveal'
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
}: HeroShowcaseProps) {
  const prefersReducedMotion = usePrefersReducedMotion()
  const [activeIndex, setActiveIndex] = useState(0)
  const [isPaused, setIsPaused] = useState(false)
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({})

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
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onFocus={() => setIsPaused(true)}
        onBlur={() => setIsPaused(false)}
        className="relative overflow-hidden rounded-2xl border border-[#E6DEC8] bg-[#FFFFFF] shadow-[0_10px_30px_-18px_rgba(143,101,24,0.22)]"
      >
        <div className="relative h-[22rem] w-full sm:h-80 lg:h-[24rem]">
          {slides.map((product, index) => {
            const isActive = index === activeIndex
            const imageUrl = getProductImageUrl(product)
            const showImage = Boolean(imageUrl && !failedImages[product.id])
            const DomainIcon = getDomainIcon(product)

            return (
              <div
                key={product.id}
                aria-hidden={!isActive}
                className={`absolute inset-0 grid grid-rows-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] sm:grid-rows-1 ${
                  prefersReducedMotion
                    ? isActive
                      ? 'z-[2] opacity-100'
                      : 'pointer-events-none z-0 opacity-0'
                    : `transition-opacity duration-700 ease-in-out ${
                        isActive ? 'z-[2] opacity-100' : 'pointer-events-none z-0 opacity-0'
                      }`
                }`}
              >
                {/* Luminous image area filling 100% of its reserved space with soft mirror reflection */}
                <button
                  type="button"
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => onInspectProduct(product)}
                  aria-label={product.name}
                  className="relative flex size-full flex-col overflow-hidden bg-gradient-to-b from-[#FFFFFF] via-[#FFFFFF] to-[#FAF7EE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E6BE53]"
                >
                  {showImage ? (
                    <>
                      <div className="relative flex min-h-0 flex-1 w-full items-center justify-center px-3 pt-2">
                        <img
                          src={imageUrl}
                          alt={product.name}
                          loading={index === 0 ? 'eager' : 'lazy'}
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [product.id]: true }))
                          }
                          className={`max-h-full w-full select-none object-contain object-center ${
                            prefersReducedMotion
                              ? ''
                              : `transition-transform duration-[4200ms] ease-out ${
                                  isActive && !isPaused ? 'scale-[1.03]' : 'scale-100'
                                }`
                          }`}
                        />
                      </div>
                      {/* Subtle mirror reflection fading smoothly into luminous ivory */}
                      <div
                        aria-hidden="true"
                        className="relative h-14 w-full shrink-0 overflow-hidden px-3 sm:h-16"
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
                    </>
                  ) : (
                    <span className="flex size-full flex-col items-center justify-center bg-[#FAF7EE] text-[#C8962E]">
                      <DomainIcon size={48} strokeWidth={1.3} />
                      <DomainIcon
                        size={40}
                        strokeWidth={1.2}
                        aria-hidden="true"
                        className="flash-mirror-reflection -mt-1"
                      />
                    </span>
                  )}

                  {/* Delicate diagonal luminous mirror sheen on active slide change */}
                  {isActive && !prefersReducedMotion && (
                    <span
                      key={`sheen-${product.id}-${activeIndex}`}
                      aria-hidden="true"
                      style={{ animationPlayState: isPaused ? 'paused' : 'running' }}
                      className="flash-mirror-sheen"
                    />
                  )}
                </button>

                {/* Minimal text area: exclusively product name + Voir offre button */}
                <div className="flex flex-col items-start justify-center border-t border-[#E6DEC8] bg-[#FAF7EE] px-5 py-4 sm:border-l sm:border-t-0 sm:px-8 sm:py-8 lg:px-10">
                  <h2
                    className={`line-clamp-2 text-lg font-bold leading-snug text-[#1A1A1A] sm:line-clamp-3 sm:text-2xl lg:text-[1.75rem] ${
                      prefersReducedMotion
                        ? ''
                        : `transition-all duration-700 ease-out ${
                            isActive ? 'translate-y-0 opacity-100' : 'translate-y-1.5 opacity-0'
                          }`
                    }`}
                  >
                    {product.name}
                  </h2>

                  <button
                    type="button"
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => onInspectProduct(product)}
                    className="btn-gold-bright mt-4 inline-flex h-10 shrink-0 items-center justify-center rounded-lg px-5 text-xs font-extrabold uppercase tracking-wider focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53] focus-visible:ring-offset-2 sm:mt-6"
                  >
                    Voir offre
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
