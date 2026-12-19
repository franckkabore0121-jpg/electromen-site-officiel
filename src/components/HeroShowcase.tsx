import {
  ChevronLeft,
  ChevronRight,
  Cpu,
  Laptop,
  Package,
  Zap,
} from 'lucide-react'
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
  isLoading,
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
    }, 4500)
    return () => window.clearInterval(timer)
  }, [slides.length, isPaused, prefersReducedMotion])

  const activeSlide = slides[activeIndex] ?? null

  if (!activeSlide && !isLoading) {
    return null
  }

  return (
    <section aria-label="Ventes Flash" className="mb-6 sm:mb-8">
      <div
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onFocus={() => setIsPaused(true)}
        onBlur={() => setIsPaused(false)}
        className="relative overflow-hidden rounded-2xl border border-[#D4AF37]/55 bg-[#0B0D10] text-[#FAF8F3]"
      >
        {isLoading && slides.length === 0 ? (
          <div className="flex h-60 items-center justify-center sm:h-72">
            <span className="size-8 animate-spin rounded-full border-2 border-[#C89B3C]/30 border-t-[#E5C168]" />
          </div>
        ) : (
          <div className="relative h-64 sm:h-72 lg:h-80">
            {slides.map((product, index) => {
              const isActive = index === activeIndex
              const imageUrl = getProductImageUrl(product)
              const showImage = Boolean(imageUrl && !failedImages[product.id])
              const DomainIcon = getDomainIcon(product)

              return (
                <div
                  key={product.id}
                  aria-hidden={!isActive}
                  className={`absolute inset-0 grid grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] items-center gap-4 p-5 sm:gap-8 sm:p-8 ${
                    prefersReducedMotion
                      ? isActive
                        ? 'opacity-100'
                        : 'pointer-events-none opacity-0'
                      : `transition-opacity duration-700 ease-in-out ${
                          isActive ? 'opacity-100' : 'pointer-events-none opacity-0'
                        }`
                  }`}
                >
                  <button
                    type="button"
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => onInspectProduct(product)}
                    className="flex min-w-0 flex-col items-start text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C168]"
                  >
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/60 bg-[#D4AF37]/15 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#E5C168] sm:text-[11px]">
                      <Zap size={12} className="text-[#E5C168]" />
                      Ventes Flash
                    </span>

                    <h2 className="mt-3 line-clamp-2 text-lg font-bold leading-snug text-white sm:text-2xl lg:text-3xl">
                      {product.name}
                    </h2>

                    {product.categoryLabel && (
                      <p className="mt-1 text-xs font-medium text-[#E5C168]/90">
                        {product.categoryLabel}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-baseline gap-2.5 sm:mt-4">
                      <span className="font-mono text-xl font-bold tabular-nums text-[#E5C168] sm:text-2xl">
                        {product.price > 0
                          ? `${product.price.toLocaleString('fr-FR')} FCFA`
                          : 'Sur devis'}
                      </span>
                      {product.oldPrice !== null && product.oldPrice > product.price && (
                        <span className="font-mono text-xs tabular-nums text-[#FAF8F3]/45 line-through sm:text-sm">
                          {product.oldPrice.toLocaleString('fr-FR')} FCFA
                        </span>
                      )}
                    </div>

                    <span className="mt-4 inline-flex h-9 items-center rounded-lg border border-[#D4AF37] bg-[#D4AF37] px-4 text-xs font-bold text-[#0B0D10] transition hover:bg-[#E5C168]">
                      Voir l’offre
                    </span>
                  </button>

                  <button
                    type="button"
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => onInspectProduct(product)}
                    aria-label={`Ouvrir ${product.name}`}
                    className="flex h-full max-h-56 w-full items-center justify-center overflow-hidden rounded-xl border border-[#D4AF37]/35 bg-white p-3 sm:max-h-60 sm:p-4"
                  >
                    {showImage ? (
                      <img
                        src={imageUrl}
                        alt={product.name}
                        loading={index === 0 ? 'eager' : 'lazy'}
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [product.id]: true }))
                        }
                        className="size-full select-none object-contain transition-transform duration-300 ease-out hover:scale-105"
                      />
                    ) : (
                      <span className="flex size-full flex-col items-center justify-center gap-2 rounded-lg bg-[#14171D] text-[#E5C168]">
                        <DomainIcon size={32} strokeWidth={1.6} />
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider">
                          {product.categoryLabel || 'ELECTRO-MEN'}
                        </span>
                      </span>
                    )}
                  </button>
                </div>
              )
            })}

            {slides.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((current) => (current - 1 + slides.length) % slides.length)
                  }
                  aria-label="Produit précédent"
                  className="absolute left-2 top-1/2 z-10 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full border border-[#D4AF37]/50 bg-[#0B0D10]/85 text-[#E5C168] transition hover:bg-[#14171D]"
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveIndex((current) => (current + 1) % slides.length)}
                  aria-label="Produit suivant"
                  className="absolute right-2 top-1/2 z-10 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full border border-[#D4AF37]/50 bg-[#0B0D10]/85 text-[#E5C168] transition hover:bg-[#14171D]"
                >
                  <ChevronRight size={16} />
                </button>

                <div className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5">
                  {slides.map((slide, idx) => (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      aria-label={`Aller à l’offre ${idx + 1}`}
                      className={`h-1.5 rounded-full transition-all ${
                        idx === activeIndex ? 'w-6 bg-[#E5C168]' : 'w-1.5 bg-[#FAF8F3]/35 hover:bg-[#FAF8F3]/60'
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
