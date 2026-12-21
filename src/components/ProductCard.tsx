import {
  Cpu,
  Laptop,
  MessageCircle,
  Package,
  ShoppingBag,
  Store,
  Zap,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { resolveCountryInfo } from '../lib/countries'
import { getProductImageUrl } from '../lib/media'
import { usePrefersReducedMotion, useScrollReveal } from '../lib/useScrollReveal'
import { useTiltMotion } from '../lib/useTiltMotion'
import { createProductOrderUrl } from '../lib/whatsapp'
import type { Product } from '../types/product'

interface ProductCardProps {
  product: Product
  index?: number
  onDetails: (product: Product) => void
  onAdd: (product: Product) => void
}

function resolveBoutiqueName(product: Product): string {
  const hay = `${product.category} ${product.categoryLabel} ${product.domain}`
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  if (hay.includes('electrotechnique')) return 'Boutique Électrotechnique'
  if (hay.includes('informatique')) return 'Boutique Informatique'
  if (hay.includes('electronique')) return 'Boutique Électronique'
  return product.categoryLabel || ''
}

export default function ProductCard({
  product,
  index = 0,
  onDetails,
  onAdd,
}: ProductCardProps) {
  const [imageFailed, setImageFailed] = useState(false)
  const [addedFeedback, setAddedFeedback] = useState(false)
  const prefersReducedMotion = usePrefersReducedMotion()
  const { ref: revealRef, isVisible } = useScrollReveal<HTMLDivElement>()
  const tiltRef = useTiltMotion<HTMLButtonElement>({ maxRotateDeg: 7, maxScrollShiftPx: 9 })

  const imageUrl = getProductImageUrl(product)
  const country = resolveCountryInfo(product.countryCode)
  const isAvailable = product.inStock && product.stock > 0
  const boutiqueName = resolveBoutiqueName(product)
  const revealDelayMs = prefersReducedMotion ? 0 : Math.min((index % 8) * 45, 315)

  useEffect(() => {
    setImageFailed(false)
  }, [imageUrl])

  useEffect(() => {
    if (!addedFeedback) return
    const timer = window.setTimeout(() => setAddedFeedback(false), 1800)
    return () => window.clearTimeout(timer)
  }, [addedFeedback])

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

  // Show badge strictly when a real product flag exists (zero invented default badge)
  const topBadge = product.isFlashSale
    ? {
        label: 'FLASH',
        className:
          'bg-gradient-to-r from-[#FFF3BF] via-[#F7D469] to-[#E2B33C] text-[#1A1407] border-[#FCE694]',
      }
    : product.isPromo
      ? { label: 'PROMO', className: 'bg-rose-600 text-white border-rose-500' }
      : product.isPremium
        ? {
            label: 'PREMIUM',
            className: 'bg-[#FFF8DF] text-[#8F6518] border-[#E6BE53]',
          }
        : null

  const availabilityBadge = !isAvailable
    ? {
        label: 'Disponible sur commande',
        className: 'border-amber-200 bg-amber-50 text-amber-800',
      }
    : product.stock <= 3
      ? {
          label: `Stock faible (${product.stock})`,
          className: 'border-amber-200 bg-amber-50 text-amber-800',
        }
      : {
          label: 'En stock',
          className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
        }

  return (
    <div
      ref={revealRef}
      style={{
        transitionDelay: `${revealDelayMs}ms`,
        animationDelay: `${revealDelayMs}ms`,
      }}
      className={`catalog-reveal card-filter-enter ${isVisible ? 'catalog-reveal-visible' : ''} h-full`}
    >
      <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-[#EFE9D8] bg-[#FFFFFF] p-3.5 text-[#1A1A1A] shadow-[0_8px_24px_-18px_rgba(143,101,24,0.22)] transition-[border-color,box-shadow,transform] duration-300 ease-out hover:-translate-y-1 hover:border-[#F2CB57] hover:shadow-[0_18px_36px_-16px_rgba(217,167,58,0.38)]">
        {/* Subtle luminous gold accent bar revealed on hover */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] origin-center scale-x-0 bg-gradient-to-r from-transparent via-[#F7D469] to-transparent transition-transform duration-300 ease-out group-hover:scale-x-100"
        />

        {/* Frameless pure white image stage with soft floating shadow & screen-reactive tilt */}
        <button
          ref={tiltRef}
          type="button"
          onClick={() => onDetails(product)}
          aria-label={`Voir la fiche de ${product.name}`}
          className="tilt-stage relative flex aspect-square w-full items-center justify-center bg-[#FFFFFF] p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53]"
        >
          {country && (
            <span
              title={country.name}
              aria-label={`Origine : ${country.name}`}
              className="absolute left-1 top-1 z-10 inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-[#E6DEC8] bg-[#FFFFFF]/95 px-1 text-sm leading-none shadow-xs backdrop-blur-[2px]"
            >
              {country.flag}
            </span>
          )}

          {topBadge && (
            <span
              className={`absolute right-1 top-1 z-10 inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider shadow-xs ${topBadge.className}`}
            >
              {topBadge.label}
            </span>
          )}

          {imageUrl && !imageFailed ? (
            <span className="tilt-media flex size-full items-center justify-center">
              <img
                src={imageUrl}
                alt={product.name}
                loading={index < 4 ? 'eager' : 'lazy'}
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setImageFailed(true)}
                className="size-full select-none object-contain drop-shadow-[0_12px_18px_rgba(143,101,24,0.14)] transition-transform duration-300 ease-out group-hover:scale-[1.06]"
              />
            </span>
          ) : (
            <span className="tilt-media flex size-full flex-col items-center justify-center gap-2 bg-[#FFFFFF] px-3 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl border border-[#F0C75E]/65 bg-[#FFF9E6] text-[#C8962E] shadow-[0_8px_18px_-10px_rgba(217,167,58,0.45)]">
                <DomainIcon size={24} strokeWidth={1.6} />
              </span>
              {product.categoryLabel && (
                <span className="line-clamp-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#8F6518]">
                  {product.categoryLabel}
                </span>
              )}
            </span>
          )}
        </button>

        <div className="mt-2.5 flex flex-1 flex-col">
          <button
            type="button"
            onClick={() => onDetails(product)}
            className="line-clamp-2 min-h-[2.45rem] text-left text-sm font-bold leading-snug text-[#1A1A1A] transition-colors duration-200 group-hover:text-[#8F6518]"
          >
            {product.name}
          </button>

          {boutiqueName && (
            <p className="mt-1 inline-flex items-center gap-1 truncate text-[11px] font-medium text-[#8F671E]">
              <Store size={12} className="shrink-0 text-[#C8962E]" />
              <span className="truncate">{boutiqueName}</span>
            </p>
          )}

          <div className="mt-auto pt-3">
            <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[#F0E9D6] pt-2.5">
              <p className="font-mono text-base font-bold leading-none tabular-nums text-[#1A1A1A]">
                {product.price > 0
                  ? `${product.price.toLocaleString('fr-FR')} FCFA`
                  : 'Sur devis'}
              </p>
              <span
                className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold ${availabilityBadge.className}`}
              >
                {availabilityBadge.label}
              </span>
            </div>

            <div className="mt-2.5 flex items-center gap-1.5">
              <a
                href={
                  isAvailable
                    ? createProductOrderUrl(product)
                    : `https://wa.me/22650656417?text=${encodeURIComponent(
                        `Bonjour ELECTRO-MEN, je souhaite commander sur demande : ${product.name}`,
                      )}`
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-emerald-500/70 bg-emerald-600 px-2.5 text-xs font-bold uppercase tracking-wide text-white shadow-xs transition-[background-color,border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-[#F7D469] hover:bg-emerald-700 hover:shadow-[0_6px_16px_-4px_rgba(242,203,87,0.45)]"
              >
                <MessageCircle size={14} />
                ACHETER
              </a>
              <button
                type="button"
                disabled={!isAvailable}
                onClick={() => {
                  onAdd(product)
                  setAddedFeedback(true)
                }}
                aria-label={`Ajouter ${product.name} au panier`}
                title={addedFeedback ? 'Ajouté au panier' : 'Ajouter au panier'}
                className={`inline-flex size-9 shrink-0 items-center justify-center rounded-lg disabled:cursor-not-allowed disabled:opacity-40 ${
                  isAvailable ? 'btn-gold-bright' : 'btn-gold-outline'
                }`}
              >
                <ShoppingBag size={15} />
              </button>
            </div>
          </div>
        </div>
      </article>
    </div>
  )
}
