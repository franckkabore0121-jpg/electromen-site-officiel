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
  if (hay.includes('electrotechnique')) return 'Électrotechnique'
  if (hay.includes('informatique')) return 'Informatique'
  if (hay.includes('electronique')) return 'Électronique'
  return product.brand || product.categoryLabel || ''
}

export default function ProductCard({
  product,
  index = 0,
  onDetails,
  onAdd,
}: ProductCardProps) {
  const [imageFailed, setImageFailed] = useState(false)
  const [addedFeedback, setAddedFeedback] = useState(false)

  const imageUrl = getProductImageUrl(product)
  const country = resolveCountryInfo(product.countryCode)
  const isAvailable = product.inStock && product.stock > 0
  const isPriority = index < 4
  const boutiqueName = resolveBoutiqueName(product)
  const metaLabel = product.brand
    ? `${boutiqueName ? `${boutiqueName} · ` : ''}${product.brand}`
    : boutiqueName

  useEffect(() => {
    setImageFailed(false)
  }, [imageUrl])

  useEffect(() => {
    if (!addedFeedback) return
    const timer = window.setTimeout(() => setAddedFeedback(false), 1600)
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

  const topBadge = product.isFlashSale
    ? {
        label: 'FLASH',
        className:
          'border-[#FCE694] bg-gradient-to-r from-[#FFF3BF] via-[#F7D469] to-[#E2B33C] text-[#1A1407]',
      }
    : product.isPromo
      ? { label: 'PROMO', className: 'border-rose-500 bg-rose-600 text-white' }
      : product.isPremium
        ? {
            label: 'PREMIUM',
            className: 'border-[#E6BE53] bg-[#FFF8DF] text-[#8F6518]',
          }
        : null

  const availabilityBadge = !isAvailable
    ? {
        label: 'Sur commande',
        className: 'border-amber-200 bg-amber-50 text-amber-800',
      }
    : product.stock <= 3
      ? {
          label: `Stock : ${product.stock}`,
          className: 'border-amber-200 bg-amber-50 text-amber-800',
        }
      : {
          label: 'En stock',
          className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
        }

  const whatsappUrl = isAvailable
    ? createProductOrderUrl(product)
    : `https://wa.me/22650656417?text=${encodeURIComponent(
        `Bonjour ELECTRO-MEN, je souhaite commander sur demande : ${product.name}`,
      )}`

  return (
    <article
      className={`em-card-shimmer group relative flex h-full flex-col overflow-hidden rounded-[16px] border border-[var(--em-border-pearl)] bg-[var(--em-surface-white)] p-2.5 text-[#1A1A1A] shadow-[0_8px_24px_-18px_rgba(26,20,7,0.18)] transition-[border-color,box-shadow,transform] duration-200 ease-out hover:-translate-y-0.5 hover:border-[var(--em-gold-bright)] hover:shadow-[0_14px_30px_-16px_rgba(217,167,58,0.34)] sm:p-3.5 ${
        isPriority ? '' : 'em-cv-card'
      }`}
    >
      {/* Subtle champagne accent bar revealed on hover */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] origin-center scale-x-0 bg-gradient-to-r from-transparent via-[#F2CB57] to-transparent transition-transform duration-300 ease-out group-hover:scale-x-100"
      />

      {/* Pure white image stage with subtle 17% bottom mirror reflection */}
      <button
        type="button"
        onClick={() => onDetails(product)}
        aria-label={`Voir la fiche de ${product.name}`}
        className="relative flex aspect-square w-full flex-col items-center justify-center overflow-hidden rounded-[12px] bg-[var(--em-surface-white)] p-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53] sm:p-3"
      >
        {country && (
          <span
            title={country.name}
            aria-label={`Origine : ${country.name}`}
            className="absolute left-1 top-1 z-10 inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-[var(--em-border-pearl)] bg-white/95 px-1 text-xs leading-none shadow-xs sm:h-6 sm:min-w-6 sm:text-sm"
          >
            {country.flag}
          </span>
        )}

        {topBadge && (
          <span
            className={`absolute right-1 top-1 z-10 inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider shadow-xs sm:text-[10px] ${topBadge.className}`}
          >
            {topBadge.label}
          </span>
        )}

        {imageUrl && !imageFailed ? (
          <div className="relative flex size-full flex-col items-center justify-center">
            <img
              src={imageUrl}
              alt={product.name}
              width={360}
              height={360}
              loading={isPriority ? 'eager' : 'lazy'}
              decoding={isPriority ? 'sync' : 'async'}
              fetchPriority={isPriority ? 'high' : 'auto'}
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="relative z-[1] h-[84%] w-full select-none object-contain transition-transform duration-300 ease-out group-hover:scale-[1.04]"
            />
            {/* Lightweight bottom mirror reflection (17% height, soft fade) */}
            <div aria-hidden="true" className="em-mirror-slice relative h-[16%] w-full overflow-hidden">
              <img
                src={imageUrl}
                alt=""
                width={360}
                height={360}
                loading={isPriority ? 'eager' : 'lazy'}
                decoding="async"
                referrerPolicy="no-referrer"
                className="em-mirror-img h-[525%] w-full select-none object-contain object-bottom"
              />
            </div>
          </div>
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-2 bg-white px-3 text-center">
            <span className="flex size-11 items-center justify-center rounded-2xl border border-[#F0C75E]/60 bg-[#FFF9E6] text-[#B8841E] sm:size-12">
              <DomainIcon size={22} strokeWidth={1.6} />
            </span>
            {product.categoryLabel && (
              <span className="line-clamp-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#8F6518]">
                {product.categoryLabel}
              </span>
            )}
          </div>
        )}
      </button>

      {/* Strict editorial hierarchy */}
      <div className="mt-2 flex flex-1 flex-col sm:mt-2.5">
        <div className="flex items-center justify-between gap-1.5">
          {metaLabel ? (
            <p className="inline-flex min-w-0 items-center gap-1 truncate text-[10px] font-medium text-[#8F6518] sm:text-[11px]">
              <Store size={11} className="shrink-0 text-[#C8962E]" />
              <span className="truncate">{metaLabel}</span>
            </p>
          ) : (
            <span />
          )}
          <span
            className={`inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 text-[9px] font-semibold sm:text-[10px] ${availabilityBadge.className}`}
          >
            {availabilityBadge.label}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onDetails(product)}
          className="mt-1 line-clamp-2 min-h-[2.25rem] text-left text-[12px] font-semibold leading-snug text-[#1A1A1A] transition-colors duration-150 group-hover:text-[#8F6518] sm:min-h-[2.45rem] sm:text-[13.5px]"
        >
          {product.name}
        </button>

        <div className="mt-auto pt-2.5">
          <div className="border-t border-[#F0ECE2] pt-2">
            <p className="font-mono text-[13px] font-bold leading-none tabular-nums text-[#1A1A1A] sm:text-[15px]">
              {product.price > 0
                ? `${product.price.toLocaleString('fr-FR')} FCFA`
                : 'Sur devis'}
            </p>
          </div>

          <div className="mt-2 flex items-center gap-1.5">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-lg border border-emerald-600/80 bg-emerald-600 px-2 text-[10.5px] font-bold text-white shadow-xs transition-[background-color,border-color] duration-150 hover:border-[#F2CB57] hover:bg-emerald-700 sm:gap-1.5 sm:text-[11.5px]"
            >
              <MessageCircle size={13} className="shrink-0" />
              <span className="truncate">
                <span className="sm:hidden">WhatsApp</span>
                <span className="hidden sm:inline">Commander WhatsApp</span>
              </span>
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
              <ShoppingBag size={14} />
            </button>
          </div>
        </div>
      </div>
    </article>
  )
}
