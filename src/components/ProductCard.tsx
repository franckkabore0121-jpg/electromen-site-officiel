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
import { getProductImageUrl } from '../lib/media'
import { usePrefersReducedMotion, useScrollReveal } from '../lib/useScrollReveal'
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
  return product.categoryLabel || 'Boutique ELECTRO-MEN'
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

  const imageUrl = getProductImageUrl(product)
  const isAvailable = product.inStock && product.stock > 0
  const boutiqueName = resolveBoutiqueName(product)
  const revealDelayMs = prefersReducedMotion ? 0 : Math.min((index % 4) * 35, 105)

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

  const topBadge = product.isFlashSale
    ? { label: 'FLASH', className: 'bg-[#0B0D10] text-[#E5C168] border-[#D4AF37]/60' }
    : product.isPromo
      ? { label: 'PROMO', className: 'bg-rose-600 text-white border-rose-600' }
      : product.isPremium
        ? { label: 'PREMIUM', className: 'bg-[#D4AF37] text-[#0B0D10] border-[#D4AF37]' }
        : { label: 'INFO', className: 'bg-[#FAF8F3] text-[#8F671E] border-[#E6DEC8]' }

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
      style={{ transitionDelay: `${revealDelayMs}ms` }}
      className={`catalog-reveal ${isVisible ? 'catalog-reveal-visible' : ''} h-full`}
    >
      <article className="group flex h-full flex-col rounded-2xl border border-[#E6DEC8] bg-[#ffffff] p-3 text-slate-900 transition-[border-color,box-shadow] duration-200 ease-out hover:border-[#D4AF37] hover:shadow-md hover:shadow-slate-900/[0.06]">
        <button
          type="button"
          onClick={() => onDetails(product)}
          aria-label={`Voir la fiche de ${product.name}`}
          className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl border border-[#ECE6D6] bg-[#ffffff] p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
        >
          <span
            className={`absolute left-2 top-2 z-10 inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${topBadge.className}`}
          >
            {topBadge.label}
          </span>

          {imageUrl && !imageFailed ? (
            <img
              src={imageUrl}
              alt={product.name}
              loading={index < 4 ? 'eager' : 'lazy'}
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="size-full select-none object-contain transition-transform duration-300 ease-out group-hover:scale-105"
            />
          ) : (
            <span className="flex size-full flex-col items-center justify-center gap-2 rounded-lg bg-[#0B0D10] px-3 text-center">
              <span className="flex size-11 items-center justify-center rounded-lg border border-[#D4AF37]/50 bg-[#14171D] text-[#E5C168]">
                <DomainIcon size={22} strokeWidth={1.6} />
              </span>
              <span className="line-clamp-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#E5C168]">
                {product.categoryLabel || 'ELECTRO-MEN'}
              </span>
            </span>
          )}
        </button>

        <div className="mt-3 flex flex-1 flex-col">
          <button
            type="button"
            onClick={() => onDetails(product)}
            className="line-clamp-2 min-h-[2.45rem] text-left text-sm font-bold leading-snug text-slate-900 transition-colors hover:text-[#8F671E]"
          >
            {product.name}
          </button>

          <p className="mt-1 inline-flex items-center gap-1 truncate text-[11px] font-medium text-[#8F671E]">
            <Store size={12} className="shrink-0" />
            <span className="truncate">{boutiqueName}</span>
          </p>

          <div className="mt-auto pt-3">
            <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[#ECE6D6] pt-2.5">
              <p className="font-mono text-base font-bold leading-none tabular-nums text-slate-900">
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
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 text-xs font-bold uppercase tracking-wide text-white transition hover:bg-emerald-700"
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
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-[#E6DEC8] bg-[#FAF8F3] text-slate-900 transition hover:border-[#D4AF37] hover:bg-[#D4AF37]/20 disabled:cursor-not-allowed disabled:opacity-40"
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
