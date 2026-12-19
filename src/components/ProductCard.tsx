import {
  CheckCircle2,
  MessageCircle,
  Package,
  Share2,
  ShoppingBag,
  XCircle,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { getProductImageUrl, isDirectVideoUrl } from '../lib/media'
import {
  useCanHoverFinePointer,
  usePrefersReducedMotion,
  useScrollReveal,
} from '../lib/useScrollReveal'
import type { Product } from '../types/product'
import { createProductOrderUrl, shareProduct } from '../lib/whatsapp'

interface ProductCardProps {
  product: Product
  index?: number
  onDetails: (product: Product) => void
  onAdd: (product: Product) => void
}

export default function ProductCard({
  product,
  index = 0,
  onDetails,
  onAdd,
}: ProductCardProps) {
  const [actionFeedback, setActionFeedback] = useState('')
  const [imageFailed, setImageFailed] = useState(false)
  const [videoFailed, setVideoFailed] = useState(false)
  const [isHovering, setIsHovering] = useState(false)

  const prefersReducedMotion = usePrefersReducedMotion()
  const canHoverFinePointer = useCanHoverFinePointer()
  const { ref: revealRef, isVisible } = useScrollReveal<HTMLDivElement>()

  const imageUrl = getProductImageUrl(product)
  const directVideoUrl = isDirectVideoUrl(product.videoUrl)
  const showHoverVideo = Boolean(
    canHoverFinePointer && !prefersReducedMotion && isHovering && directVideoUrl && !videoFailed,
  )
  const isFirstVisible = index === 0
  const isAvailable = product.inStock && product.stock > 0
  const categoryBadge = (product.categoryLabel || product.category || '').trim()
  const sku = (product.ref || '').trim()
  const brand = (product.brand || '').trim()
  const shortDescription = (product.description || '').trim()
  const revealDelayMs = prefersReducedMotion ? 0 : Math.min((index % 3) * 40, 80)

  useEffect(() => {
    setImageFailed(false)
  }, [imageUrl])

  useEffect(() => {
    setVideoFailed(false)
  }, [directVideoUrl])

  useEffect(() => {
    if (!actionFeedback) return
    const timer = window.setTimeout(() => setActionFeedback(''), 2400)
    return () => window.clearTimeout(timer)
  }, [actionFeedback])

  const handlePointerEnter = (event: React.PointerEvent<HTMLElement>) => {
    if (canHoverFinePointer && event.pointerType === 'mouse') {
      setIsHovering(true)
    }
  }

  const handlePointerLeave = () => {
    setIsHovering(false)
  }

  const handleShare = async () => {
    try {
      const result = await shareProduct(product)
      setActionFeedback(
        result === 'copied'
          ? 'Lien copié'
          : result === 'shared'
            ? 'Produit partagé'
            : '',
      )
    } catch (error) {
      console.error(`Impossible de partager le produit ${product.ref || product.id}.`, error)
      setActionFeedback('Partage indisponible')
    }
  }

  return (
    <div
      ref={revealRef}
      style={{ transitionDelay: `${revealDelayMs}ms` }}
      className={`catalog-reveal ${isVisible ? 'catalog-reveal-visible' : ''} h-full`}
    >
      <article
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-3.5 text-slate-900 shadow-xs transition-[border-color,box-shadow] duration-200 ease-out hover:border-sky-300 hover:shadow-md hover:shadow-slate-900/[0.06]"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          {categoryBadge ? (
            <span className="inline-flex max-w-[70%] items-center truncate rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
              {categoryBadge}
            </span>
          ) : (
            <span />
          )}
          {sku && (
            <span className="truncate font-mono text-[11px] font-medium tabular-nums text-slate-500">
              {sku}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onDetails(product)}
          aria-label={`Voir les détails de ${product.name}`}
          className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
        >
          {imageUrl && !imageFailed ? (
            <img
              src={imageUrl}
              alt={product.name}
              loading={isFirstVisible ? 'eager' : 'lazy'}
              decoding={isFirstVisible ? 'sync' : 'async'}
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className={`h-auto max-h-full w-auto max-w-full transform-gpu select-none object-contain transition-transform duration-300 ease-out group-hover:scale-[1.03] ${
                showHoverVideo ? 'hidden' : 'block'
              }`}
            />
          ) : (
            <span className="flex flex-col items-center justify-center gap-2 px-4 text-center text-slate-400">
              <span className="flex size-12 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-400">
                <Package size={24} strokeWidth={1.6} />
              </span>
              <span className="text-xs font-medium text-slate-500">
                Visuel non disponible
              </span>
            </span>
          )}

          {showHoverVideo && directVideoUrl && (
            <video
              src={directVideoUrl}
              poster={imageUrl || undefined}
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              onError={() => setVideoFailed(true)}
              className="absolute inset-0 size-full object-contain bg-white"
            />
          )}
        </button>

        <div className="mt-3.5 flex flex-1 flex-col">
          {brand && (
            <p className="truncate text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
              {brand}
            </p>
          )}

          <h2 className="mt-1 line-clamp-2 min-h-[2.6rem] text-[15px] font-semibold leading-5 text-slate-900">
            <button
              type="button"
              onClick={() => onDetails(product)}
              className="text-left transition-colors duration-150 hover:text-sky-700 focus-visible:outline-none focus-visible:underline"
            >
              {product.name}
            </button>
          </h2>

          {shortDescription && (
            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
              {shortDescription}
            </p>
          )}

          <div className="mt-auto pt-4">
            <div className="flex items-end justify-between gap-2 border-t border-slate-100 pt-3">
              <div>
                {product.price > 0 ? (
                  <p className="text-lg font-bold leading-none tracking-tight tabular-nums text-slate-900">
                    {product.price.toLocaleString('fr-FR')}{' '}
                    <span className="text-xs font-semibold text-slate-500">FCFA</span>
                  </p>
                ) : (
                  <p className="text-sm font-semibold text-slate-600">Prix sur demande</p>
                )}
                {product.oldPrice !== null && product.oldPrice > product.price && (
                  <p className="mt-1 text-xs font-medium tabular-nums text-slate-400 line-through">
                    {product.oldPrice.toLocaleString('fr-FR')} FCFA
                  </p>
                )}
              </div>

              <span
                className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold tabular-nums ${
                  isAvailable ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {isAvailable ? (
                  <>
                    <CheckCircle2 size={14} strokeWidth={2} />
                    <span>En stock ({product.stock})</span>
                  </>
                ) : (
                  <>
                    <XCircle size={14} strokeWidth={2} />
                    <span>Rupture</span>
                  </>
                )}
              </span>
            </div>

            <div className="mt-3 flex items-center gap-2">
              {isAvailable ? (
                <a
                  href={createProductOrderUrl(product)}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Commander ${product.name} sur WhatsApp`}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white transition-[background-color,transform] duration-150 ease-out hover:bg-emerald-700 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 sm:text-sm"
                >
                  <MessageCircle size={15} strokeWidth={2} />
                  WhatsApp
                </a>
              ) : (
                <a
                  href="https://wa.me/22650656417"
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Demander la disponibilité de ${product.name} sur WhatsApp`}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition-[background-color,border-color,transform] duration-150 ease-out hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 sm:text-sm"
                >
                  <MessageCircle size={15} strokeWidth={2} />
                  Demander
                </a>
              )}

              <button
                type="button"
                disabled={!isAvailable}
                onClick={() => {
                  onAdd(product)
                  setActionFeedback('Ajouté au panier')
                }}
                aria-label={`Ajouter ${product.name} au panier`}
                className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 transition-[border-color,color,background-color,transform] duration-150 ease-out hover:border-sky-500 hover:bg-sky-50 hover:text-sky-700 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400 disabled:hover:border-slate-200 sm:text-sm"
              >
                <ShoppingBag size={15} strokeWidth={2} />
                Panier
              </button>

              <button
                type="button"
                onClick={() => void handleShare()}
                aria-label={`Partager ${product.name}`}
                title="Partager"
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-[border-color,color,background-color,transform] duration-150 ease-out hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
              >
                <Share2 size={15} strokeWidth={2} />
              </button>
            </div>

            {actionFeedback && (
              <p aria-live="polite" className="mt-1.5 text-center text-xs font-medium text-sky-700">
                {actionFeedback}
              </p>
            )}
          </div>
        </div>
      </article>
    </div>
  )
}
