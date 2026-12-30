import { Cpu, Laptop, Package, Zap } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { resolveCountryInfo } from '../lib/countries'
import { getProductImageCandidates } from '../lib/media'
import type { Product } from '../types/product'
import ProductActionBar from './ProductActionBar'

interface ProductCardProps {
  product: Product
  index?: number
  viewMode?: 'grid' | 'list'
  whatsappNumber?: string
  revealImmediate?: boolean
  onDetails: (product: Product) => void
  onAdd: (product: Product, quantity?: number) => void
}

function resolveBoutiqueName(product: Product): string {
  const hay = `${product.category} ${product.categoryLabel} ${product.domain}`
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  if (hay.includes('electrotechnique')) return 'Électrotechnique'
  if (hay.includes('informatique')) return 'Informatique'
  if (hay.includes('electronique')) return 'Électronique'
  return product.brand || product.categoryLabel || ''
}

export default function ProductCard({
  product,
  index = 0,
  viewMode = 'grid',
  whatsappNumber,
  revealImmediate = false,
  onDetails,
  onAdd,
}: ProductCardProps) {
  const cardRef = useRef<HTMLElement>(null)
  const [candidateIndex, setCandidateIndex] = useState(0)
  const [isVisible, setIsVisible] = useState(revealImmediate || index < 4)

  useEffect(() => {
    if (isVisible) return
    const node = cardRef.current
    if (!node || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '0px 0px 64px 0px', threshold: 0.05 },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [isVisible])

  const revealDelayMs = Math.min((index % 4) * 55, 165)
  const revealClass = `em-product-reveal ${isVisible ? 'em-product-reveal-visible' : ''}`

  const imageCandidates = getProductImageCandidates(product)
  const imageUrl = imageCandidates[candidateIndex] ?? ''
  const country = resolveCountryInfo(product.countryCode)
  const isAvailable = product.inStock && product.stock > 0
  const isPriority = index < 4
  const boutiqueName = resolveBoutiqueName(product)
  const metaLabel = product.brand
    ? `${boutiqueName ? `${boutiqueName} · ` : ''}${product.brand}`
    : boutiqueName
  const candidatesKey = imageCandidates.join('|')

  useEffect(() => {
    setCandidateIndex(0)
  }, [candidatesKey])

  const handleImageError = () => {
    setCandidateIndex((prev) => prev + 1)
  }

  const normalizedDomain = `${product.category} ${product.categoryLabel} ${product.domain}`
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  const DomainIcon = normalizedDomain.includes('electrotechnique')
    ? Zap
    : normalizedDomain.includes('informatique')
      ? Laptop
      : normalizedDomain.includes('electronique')
        ? Cpu
        : Package

  const discountPercent =
    product.oldPrice !== null && product.oldPrice > product.price && product.price > 0
      ? Math.round(((product.oldPrice - product.price) / product.oldPrice) * 100)
      : product.flashSaleDiscountPercent && product.flashSaleDiscountPercent > 0
        ? Math.round(product.flashSaleDiscountPercent)
        : null

  const topTag = product.isPremium
    ? { label: 'Premium', className: 'text-[#7A6126]' }
    : product.isFlashSale
      ? { label: discountPercent ? `-${discountPercent}%` : 'Flash', className: 'text-[#8A6510]' }
      : discountPercent
        ? { label: `-${discountPercent}%`, className: 'text-rose-700' }
        : product.isPromo
          ? { label: 'Promo', className: 'text-rose-700' }
          : null

  const availabilityText = !isAvailable
    ? { label: 'Sur commande', className: 'text-amber-700' }
    : product.stock <= 3
      ? { label: `Stock : ${product.stock}`, className: 'text-amber-700' }
      : { label: 'En stock', className: 'text-emerald-700' }

  if (viewMode === 'list') {
    return (
      <article
        ref={cardRef}
        style={{ animationDelay: isVisible ? `${revealDelayMs}ms` : '0ms' }}
        className={`em-card-shimmer em-product-card-interactive group relative flex items-center gap-3 overflow-hidden rounded-[16px] border border-[var(--em-border-pearl)] bg-white p-2.5 text-[#1C1917] shadow-[0_6px_22px_-16px_rgba(28,25,23,0.16)] sm:gap-4 sm:p-3.5 ${revealClass} ${
          isPriority ? '' : 'em-cv-card'
        }`}
      >
        <button
          type="button"
          onClick={() => onDetails(product)}
          aria-label={`Voir la fiche de ${product.name}`}
          className="relative flex size-22 shrink-0 items-center justify-center overflow-hidden rounded-[12px] bg-[#FAF9F6] p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] sm:size-26"
        >
          {country && (
            <span
              title={country.name}
              aria-label={`Origine : ${country.name}`}
              className="absolute left-1 top-1 z-10 inline-flex h-[18px] min-w-[20px] items-center justify-center rounded-[5px] bg-white/95 px-1 text-[10px] leading-none shadow-[0_1px_4px_rgba(28,25,23,0.12)]"
            >
              {country.flag}
            </span>
          )}
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={product.name}
              width={104}
              height={104}
              loading={isPriority ? 'eager' : 'lazy'}
              decoding={isPriority ? 'sync' : 'async'}
              fetchPriority={isPriority ? 'high' : 'auto'}
              referrerPolicy="no-referrer"
              onError={handleImageError}
              className="max-h-full max-w-full select-none object-contain transition-transform duration-300 ease-out group-hover:scale-[1.04]"
            />
          ) : (
            <DomainIcon size={24} strokeWidth={1.5} className="text-[#B8923A]" />
          )}
        </button>

        <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-medium text-stone-500">
              {metaLabel && <span className="truncate text-[#7A6126]">{metaLabel}</span>}
              {metaLabel && <span aria-hidden="true">·</span>}
              <span className={availabilityText.className}>{availabilityText.label}</span>
              {topTag && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className={`font-semibold ${topTag.className}`}>{topTag.label}</span>
                </>
              )}
              {product.ref && (
                <span className="hidden font-mono text-[10px] uppercase text-stone-400 md:inline">
                  · {product.ref}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => onDetails(product)}
              className="mt-0.5 line-clamp-2 text-left text-[13.5px] font-semibold leading-snug text-[#1C1917] transition-colors group-hover:text-[#7A6126] sm:text-[15px]"
            >
              {product.name}
            </button>

            <p className="mt-1 font-mono text-[14px] font-semibold tabular-nums text-[#1A1407] sm:text-[15.5px]">
              {product.price > 0 ? `${product.price.toLocaleString('fr-FR')} FCFA` : 'Sur devis'}
            </p>
          </div>

          <ProductActionBar
            product={product}
            onAdd={onAdd}
            whatsappNumber={whatsappNumber}
            size="sm"
            fullWidth={false}
            className="w-full sm:w-auto sm:min-w-[164px]"
          />
        </div>
      </article>
    )
  }

  return (
    <article
      ref={cardRef}
      style={{ animationDelay: isVisible ? `${revealDelayMs}ms` : '0ms' }}
      className={`em-card-shimmer em-product-card-interactive group relative flex h-full flex-col overflow-hidden rounded-[16px] border border-[var(--em-border-pearl)] bg-white p-2.5 text-[#1C1917] shadow-[0_8px_24px_-18px_rgba(28,25,23,0.18)] sm:p-3 ${revealClass} ${
        isPriority ? '' : 'em-cv-card'
      }`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] origin-center scale-x-0 bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent transition-transform duration-300 ease-out group-hover:scale-x-100"
      />

      {/* Crisp luminous image frame with subtle bottom reflection */}
      <button
        type="button"
        onClick={() => onDetails(product)}
        aria-label={`Voir la fiche de ${product.name}`}
        className="relative flex aspect-square w-full flex-col items-center justify-center overflow-hidden rounded-[12px] bg-[#FAF9F6] p-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] sm:p-3"
      >
        {country && (
          <span
            title={country.name}
            aria-label={`Origine : ${country.name}`}
            className="absolute left-1.5 top-1.5 z-10 inline-flex h-[19px] min-w-[22px] items-center justify-center rounded-[5px] bg-white/95 px-1 text-[11px] leading-none shadow-[0_1px_4px_rgba(28,25,23,0.12)]"
          >
            {country.flag}
          </span>
        )}

        {topTag && (
          <span
            className={`absolute right-1.5 top-1.5 z-10 rounded-[5px] bg-white/92 px-1.5 py-0.5 text-[9.5px] font-semibold tracking-tight shadow-[0_1px_4px_rgba(28,25,23,0.08)] ${topTag.className}`}
          >
            {topTag.label}
          </span>
        )}

        {imageUrl ? (
          <div className="absolute inset-2.5 flex flex-col items-center justify-center sm:inset-3">
            <img
              src={imageUrl}
              alt={product.name}
              width={360}
              height={360}
              loading={isPriority ? 'eager' : 'lazy'}
              decoding={isPriority ? 'sync' : 'async'}
              fetchPriority={isPriority ? 'high' : 'auto'}
              referrerPolicy="no-referrer"
              onError={handleImageError}
              className="relative z-[1] h-[85%] w-full select-none object-contain transition-transform duration-300 ease-[cubic-bezier(0.22,1.18,0.36,1)] group-hover:-translate-y-0.5 group-hover:scale-[1.07]"
            />
            <div aria-hidden="true" className="em-mirror-slice relative h-[15%] w-full overflow-hidden">
              <img
                src={imageUrl}
                alt=""
                width={360}
                height={360}
                loading={isPriority ? 'eager' : 'lazy'}
                decoding="async"
                referrerPolicy="no-referrer"
                className="em-mirror-img h-[560%] w-full select-none object-contain object-bottom"
              />
            </div>
          </div>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#FAF9F6] px-3 text-center">
            <span className="flex size-11 items-center justify-center rounded-2xl border border-[#E6D5A3] bg-white text-[#A87D1E] sm:size-12">
              <DomainIcon size={22} strokeWidth={1.6} />
            </span>
            {product.categoryLabel && (
              <span className="line-clamp-1 font-mono text-[10px] font-medium text-[#7A6126]">
                {product.categoryLabel}
              </span>
            )}
          </div>
        )}
      </button>

      {/* Clean unboxed editorial hierarchy */}
      <div className="mt-2.5 flex flex-1 flex-col">
        <div className="flex items-center justify-between gap-1.5 text-[10.5px] leading-none sm:text-[11px]">
          <span className="truncate font-medium text-[#7A6126]">{metaLabel || '\u00A0'}</span>
          <span className={`shrink-0 font-semibold ${availabilityText.className}`}>
            {availabilityText.label}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onDetails(product)}
          className="mt-1 line-clamp-2 min-h-[2.15rem] text-left text-[12.5px] font-semibold leading-snug text-[#1C1917] transition-colors duration-150 group-hover:text-[#7A6126] sm:min-h-[2.4rem] sm:text-[13.5px]"
        >
          {product.name}
        </button>

        {(product.ref || product.specs[0]?.value) && (
          <p className="mt-0.5 truncate font-mono text-[10px] text-stone-400">
            {product.specs[0]?.key && product.specs[0]?.value
              ? `${product.specs[0].key}: ${product.specs[0].value}`
              : `Réf. ${product.ref}`}
          </p>
        )}

        <div className="mt-auto pt-2.5">
          <div className="flex items-baseline justify-between gap-2 border-t border-[#F0EDE6] pt-2">
            <p className="font-mono text-[13.5px] font-semibold leading-none tabular-nums text-[#1A1407] sm:text-[15px]">
              {product.price > 0
                ? `${product.price.toLocaleString('fr-FR')} FCFA`
                : 'Sur devis'}
            </p>
            {product.oldPrice !== null && product.oldPrice > product.price && (
              <span className="shrink-0 font-mono text-[10px] tabular-nums text-stone-400 line-through sm:text-[10.5px]">
                {product.oldPrice.toLocaleString('fr-FR')}
              </span>
            )}
          </div>

          <ProductActionBar
            product={product}
            onAdd={onAdd}
            whatsappNumber={whatsappNumber}
            size="sm"
            className="mt-2"
          />
        </div>
      </div>
    </article>
  )
}
