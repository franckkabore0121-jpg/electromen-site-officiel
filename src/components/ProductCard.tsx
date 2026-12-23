import {
  Cpu,
  Laptop,
  MessageCircle,
  Package,
  Store,
  Zap,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { resolveCountryInfo } from '../lib/countries'
import { getProductImageUrl } from '../lib/media'
import { createProductOrderUrl } from '../lib/whatsapp'
import type { Product } from '../types/product'
import CartPlusIcon from './CartPlusIcon'

interface ProductCardProps {
  product: Product
  index?: number
  viewMode?: 'grid' | 'list'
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
  viewMode = 'grid',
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
    const timer = window.setTimeout(() => setAddedFeedback(false), 1400)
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
          'border-[#D3A93C] bg-gradient-to-r from-[#FFF8DE] via-[#F7DE8C] to-[#E8C04E] text-[#1A1407]',
      }
    : product.isPromo
      ? { label: 'PROMO', className: 'border-rose-500 bg-rose-600 text-white' }
      : product.isPremium
        ? {
            label: 'PREMIUM',
            className: 'border-[#DFBE68] bg-[#FFF8DF] text-[#7A5915]',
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

  const handleQuickAdd = () => {
    onAdd(product)
    setAddedFeedback(true)
  }

  if (viewMode === 'list') {
    return (
      <article
        className={`em-card-shimmer group relative flex items-center gap-3 overflow-hidden rounded-[16px] border border-[var(--em-border-pearl)] bg-white p-2.5 text-[#1C1917] shadow-[0_8px_22px_-18px_rgba(26,20,7,0.16)] transition-[border-color,box-shadow] duration-200 hover:border-[var(--em-gold-bright)] hover:shadow-[0_12px_28px_-16px_rgba(186,140,38,0.28)] sm:gap-5 sm:p-3.5 ${
          isPriority ? '' : 'em-cv-card'
        }`}
      >
        <button
          type="button"
          onClick={() => onDetails(product)}
          aria-label={`Voir la fiche de ${product.name}`}
          className="relative flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-[#F0EDE6] bg-white p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D3A93C] sm:size-28"
        >
          {country && (
            <span
              title={country.name}
              aria-label={`Origine : ${country.name}`}
              className="absolute left-1 top-1 z-10 inline-flex h-5 min-w-5 items-center justify-center rounded border border-[var(--em-border-pearl)] bg-white/95 px-1 text-[11px] leading-none"
            >
              {country.flag}
            </span>
          )}
          {topBadge && (
            <span
              className={`absolute right-1 top-1 z-10 rounded border px-1 py-0.5 font-mono text-[8px] font-bold uppercase tracking-wider ${topBadge.className}`}
            >
              {topBadge.label}
            </span>
          )}
          {imageUrl && !imageFailed ? (
            <img
              src={imageUrl}
              alt={product.name}
              width={112}
              height={112}
              loading={isPriority ? 'eager' : 'lazy'}
              decoding={isPriority ? 'sync' : 'async'}
              fetchPriority={isPriority ? 'high' : 'auto'}
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="max-h-full max-w-full select-none object-contain transition-transform duration-300 group-hover:scale-[1.04]"
            />
          ) : (
            <DomainIcon size={24} strokeWidth={1.5} className="text-[#B8923A]" />
          )}
        </button>

        <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold ${availabilityBadge.className}`}
              >
                {availabilityBadge.label}
              </span>
              {metaLabel && (
                <span className="inline-flex min-w-0 items-center gap-1 truncate text-[11px] font-medium text-[#7A6126]">
                  <Store size={11} className="shrink-0 text-[#C8962E]" />
                  <span className="truncate">{metaLabel}</span>
                </span>
              )}
              {product.ref && (
                <span className="hidden font-mono text-[10px] uppercase text-stone-400 sm:inline">
                  {product.ref}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => onDetails(product)}
              className="mt-1 line-clamp-2 text-left text-[13.5px] font-semibold leading-snug text-[#1C1917] transition-colors group-hover:text-[#7A6126] sm:text-[15px]"
            >
              {product.name}
            </button>

            <p className="mt-1 font-mono text-[14px] font-bold tabular-nums text-[#1A1407] sm:text-[15.5px]">
              {product.price > 0 ? `${product.price.toLocaleString('fr-FR')} FCFA` : 'Sur devis'}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={!isAvailable}
              onClick={handleQuickAdd}
              aria-label={`Ajouter ${product.name} au panier`}
              className={`inline-flex h-9 items-center justify-center gap-2 rounded-[10px] px-3.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
                isAvailable ? 'btn-gold-bright' : 'btn-gold-outline'
              }`}
            >
              <CartPlusIcon added={addedFeedback} size={15} />
              <span className="hidden sm:inline">{addedFeedback ? 'Ajouté' : 'Ajouter'}</span>
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Commander ${product.name} sur WhatsApp`}
              className="btn-wa-clean inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] px-3 text-xs font-semibold"
            >
              <MessageCircle size={14} className="shrink-0" />
              <span className="hidden md:inline">WhatsApp</span>
            </a>
          </div>
        </div>
      </article>
    )
  }

  return (
    <article
      className={`em-card-shimmer group relative flex h-full flex-col overflow-hidden rounded-[16px] border border-[var(--em-border-pearl)] bg-[var(--em-surface-white)] p-2.5 text-[#1C1917] shadow-[0_8px_24px_-18px_rgba(26,20,7,0.16)] transition-[border-color,box-shadow,transform] duration-200 ease-out hover:-translate-y-0.5 hover:border-[var(--em-gold-bright)] hover:shadow-[0_14px_30px_-16px_rgba(186,140,38,0.3)] sm:p-3.5 ${
        isPriority ? '' : 'em-cv-card'
      }`}
    >
      {/* Subtle champagne accent bar revealed on hover */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] origin-center scale-x-0 bg-gradient-to-r from-transparent via-[#D3A93C] to-transparent transition-transform duration-300 ease-out group-hover:scale-x-100"
      />

      {/* Pure white image stage with subtle 16% bottom mirror reflection */}
      <button
        type="button"
        onClick={() => onDetails(product)}
        aria-label={`Voir la fiche de ${product.name}`}
        className="relative flex aspect-square w-full flex-col items-center justify-center overflow-hidden rounded-[12px] bg-[var(--em-surface-white)] p-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D3A93C] sm:p-3"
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
            <span className="flex size-11 items-center justify-center rounded-2xl border border-[#DFBE68]/60 bg-[#FFF9E6] text-[#A87D1E] sm:size-12">
              <DomainIcon size={22} strokeWidth={1.6} />
            </span>
            {product.categoryLabel && (
              <span className="line-clamp-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#7A6126]">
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
            <p className="inline-flex min-w-0 items-center gap-1 truncate text-[10px] font-medium text-[#7A6126] sm:text-[11px]">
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
          className="mt-1 line-clamp-2 min-h-[2.25rem] text-left text-[12px] font-semibold leading-snug text-[#1C1917] transition-colors duration-150 group-hover:text-[#7A6126] sm:min-h-[2.45rem] sm:text-[13.5px]"
        >
          {product.name}
        </button>

        <div className="mt-auto pt-2.5">
          <div className="border-t border-[#F0EDE6] pt-2">
            <p className="font-mono text-[13px] font-bold leading-none tabular-nums text-[#1A1407] sm:text-[15px]">
              {product.price > 0
                ? `${product.price.toLocaleString('fr-FR')} FCFA`
                : 'Sur devis'}
            </p>
          </div>

          <div className="mt-2 flex items-center gap-1.5">
            <button
              type="button"
              disabled={!isAvailable}
              onClick={handleQuickAdd}
              aria-label={`Ajouter ${product.name} au panier`}
              title={addedFeedback ? 'Ajouté au panier' : 'Ajouter au panier'}
              className={`inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[10px] px-2.5 text-[11px] font-semibold disabled:cursor-not-allowed disabled:opacity-40 sm:text-[12px] ${
                isAvailable ? 'btn-gold-bright' : 'btn-gold-outline'
              }`}
            >
              <CartPlusIcon added={addedFeedback} size={15} />
              <span className="truncate">{addedFeedback ? 'Ajouté' : 'Ajouter'}</span>
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Commander ${product.name} sur WhatsApp`}
              title="Commander sur WhatsApp"
              className="btn-wa-clean inline-flex size-9 shrink-0 items-center justify-center rounded-[10px]"
            >
              <MessageCircle size={15} className="shrink-0" />
            </a>
          </div>
        </div>
      </div>
    </article>
  )
}
