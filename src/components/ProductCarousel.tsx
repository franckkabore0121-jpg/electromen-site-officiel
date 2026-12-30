import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Product } from '../types/product'
import ProductCard from './ProductCard'

interface ProductCarouselProps {
  id?: string
  title: string
  subtitle?: string
  products: Product[]
  actionLabel?: string
  autoScroll?: boolean
  onAction?: () => void
  onDetails: (product: Product) => void
  onAdd: (product: Product, quantity?: number) => void
}

export default function ProductCarousel({
  id,
  title,
  subtitle,
  products,
  actionLabel = 'Voir tout',
  autoScroll = false,
  onAction,
  onDetails,
  onAdd,
}: ProductCarouselProps) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  const updateScrollButtons = useCallback(() => {
    const el = trackRef.current
    if (!el || autoScroll) return
    setCanScrollLeft(el.scrollLeft > 4)
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
  }, [autoScroll])

  useEffect(() => {
    if (autoScroll) return
    updateScrollButtons()
    const el = trackRef.current
    if (!el) return
    el.addEventListener('scroll', updateScrollButtons, { passive: true })
    window.addEventListener('resize', updateScrollButtons)
    return () => {
      el.removeEventListener('scroll', updateScrollButtons)
      window.removeEventListener('resize', updateScrollButtons)
    }
  }, [autoScroll, products.length, updateScrollButtons])

  if (products.length === 0) return null

  const scrollByStep = (direction: -1 | 1) => {
    const el = trackRef.current
    if (!el) return
    const distance = Math.max(260, Math.round(el.clientWidth * 0.78))
    el.scrollBy({ left: direction * distance, behavior: 'smooth' })
  }

  const marqueeItems = autoScroll ? [...products, ...products] : products

  return (
    <section id={id} aria-label={title} className="mb-8 sm:mb-10">
      <div className="mb-3 flex items-end justify-between gap-3 sm:mb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-4 w-[3px] shrink-0 rounded-full bg-gradient-to-b from-[#F3D06B] to-[#D4AF37]"
            />
            <h2 className="truncate text-[17px] font-bold tracking-tight text-[#1C1917] sm:text-xl">
              {title}
            </h2>
            <span className="hidden shrink-0 font-mono text-[10.5px] font-medium tabular-nums text-stone-400 sm:inline">
              {products.length} réf.
            </span>
          </div>
          {subtitle && (
            <p className="mt-0.5 pl-[11px] text-xs text-stone-500 sm:text-[13px]">{subtitle}</p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {onAction && (
            <button
              type="button"
              onClick={onAction}
              className="mr-1 whitespace-nowrap text-xs font-semibold text-[#7A6126] underline decoration-[#E5CFA0] decoration-1 underline-offset-4 transition-colors hover:text-[#1A1407] hover:decoration-[#D4AF37]"
            >
              {actionLabel}
            </button>
          )}

          {!autoScroll && (
            <div className="hidden items-center gap-1 sm:inline-flex">
              <button
                type="button"
                onClick={() => scrollByStep(-1)}
                disabled={!canScrollLeft}
                aria-label={`Défiler ${title} vers la gauche`}
                className="btn-gold-outline inline-flex size-8 items-center justify-center rounded-full disabled:opacity-35"
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                onClick={() => scrollByStep(1)}
                disabled={!canScrollRight}
                aria-label={`Défiler ${title} vers la droite`}
                className="btn-gold-outline inline-flex size-8 items-center justify-center rounded-full disabled:opacity-35"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          )}
        </div>
      </div>

      {autoScroll ? (
        <div
          className="em-marquee em-no-scrollbar -mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0"
          style={{ touchAction: 'pan-x pan-y' }}
        >
          <div className="em-marquee-track-slow flex w-max gap-3 sm:gap-4">
            {marqueeItems.map((product, index) => (
              <div
                key={`${id ?? title}-${product.id}-${index}`}
                aria-hidden={index >= products.length || undefined}
                className="w-[168px] shrink-0 sm:w-[214px] lg:w-[244px]"
              >
                <ProductCard
                  product={product}
                  index={index % products.length}
                  viewMode="grid"
                  revealImmediate
                  onDetails={onDetails}
                  onAdd={onAdd}
                />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div
          ref={trackRef}
          style={{ touchAction: 'pan-x pan-y' }}
          className="em-no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-4 pb-2 sm:mx-0 sm:gap-4 sm:px-0"
        >
          {products.map((product, index) => (
            <div
              key={`${id ?? title}-${product.id}`}
              className="w-[168px] shrink-0 snap-start sm:w-[214px] lg:w-[244px]"
            >
              <ProductCard
                product={product}
                index={index}
                viewMode="grid"
                onDetails={onDetails}
                onAdd={onAdd}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
