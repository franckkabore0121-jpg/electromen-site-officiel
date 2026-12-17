import { ImageOff, MessageCircle, Share2, ShoppingBag } from 'lucide-react'
import { useState } from 'react'
import type { Product } from '../types/product'
import { createProductOrderUrl, shareProduct } from '../lib/whatsapp'

interface ProductCardProps {
  product: Product
  onDetails: (product: Product) => void
  onAdd: (product: Product) => void
}

export default function ProductCard({ product, onDetails, onAdd }: ProductCardProps) {
  const [actionFeedback, setActionFeedback] = useState('')
  const [imageFailed, setImageFailed] = useState(false)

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
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-gold-700/70 bg-obsidian text-white shadow-lg shadow-obsidian/10 transition duration-300 hover:-translate-y-0.5 hover:border-gold-bright hover:shadow-xl hover:shadow-gold-950/20 motion-reduce:transform-none">
      {product.hasRealPhoto && product.image && (
        <button
          type="button"
          onClick={() => onDetails(product)}
          className="product-image-stage relative block aspect-[4/3] w-full overflow-hidden text-left"
          aria-label={`Voir les détails de ${product.name}`}
        >
          {imageFailed ? (
            <span className="flex size-full flex-col items-center justify-center gap-2 text-slate-400">
              <ImageOff size={28} strokeWidth={1.5} />
              <span className="text-xs">Image indisponible</span>
            </span>
          ) : (
            <img
              src={product.image}
              alt={product.name}
              loading="lazy"
              onError={() => setImageFailed(true)}
              className="size-full object-contain p-5 transition duration-500 group-hover:scale-[1.04] motion-reduce:transform-none sm:p-6"
            />
          )}
          {product.categoryLabel && (
            <span className="absolute left-3 top-3 rounded-full border border-gold-500/60 bg-obsidian/95 px-3 py-1 text-[11px] font-semibold text-gold-200 shadow-sm">
              {product.categoryLabel}
            </span>
          )}
        </button>
      )}

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <h2 className="line-clamp-2 min-h-11 text-sm font-semibold leading-5 text-white">
          <button type="button" onClick={() => onDetails(product)} className="text-left">
            {product.name}
          </button>
        </h2>
        {product.price > 0 && (
          <p className="mt-2 text-lg font-bold tracking-tight text-gold-300">
            {product.price.toLocaleString('fr-FR')}{' '}
            <span className="text-xs font-semibold text-slate-400">FCFA</span>
            {product.oldPrice !== null && product.oldPrice > product.price && (
              <span className="ml-2 text-sm font-medium text-slate-400 line-through">
                {product.oldPrice.toLocaleString('fr-FR')} FCFA
              </span>
            )}
          </p>
        )}
        <div className="mt-4 grid grid-cols-[1fr_1.2fr] gap-2">
          <button
            type="button"
            disabled={!product.inStock || product.stock <= 0}
            onClick={() => {
              onAdd(product)
              setActionFeedback('Ajouté au panier')
            }}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-gold-500/70 px-2 text-xs font-semibold text-gold-100 transition hover:border-gold-bright hover:bg-gold-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-bright focus-visible:ring-offset-2 focus-visible:ring-offset-obsidian disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
          >
            <ShoppingBag size={15} />
            Panier
          </button>
          {product.inStock && product.stock > 0 ? (
            <a
              href={createProductOrderUrl(product)}
              target="_blank"
              rel="noreferrer"
              aria-label={`Commander ${product.name} sur WhatsApp`}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-gold-bright bg-gold-metallic px-2 text-xs font-semibold text-obsidian transition hover:border-gold-600 hover:bg-gold-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-bright focus-visible:ring-offset-2 sm:text-sm"
            >
              <MessageCircle size={15} />
              Commander
            </a>
          ) : product.stockStatus ? (
            <span className="inline-flex h-11 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 px-2 text-xs font-medium text-slate-400 sm:text-sm">
              Indisponible
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => void handleShare()}
            aria-label={`Partager ${product.name}`}
            className="col-span-2 inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-transparent text-xs font-medium text-slate-300 transition hover:border-gold-700 hover:bg-gold-950 hover:text-gold-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-bright focus-visible:ring-offset-2 focus-visible:ring-offset-obsidian"
          >
            <Share2 size={14} />
            Partager
          </button>
        </div>
        <p aria-live="polite" className="mt-1 h-4 text-xs text-gold-bright">
          {actionFeedback}
        </p>
      </div>
    </article>
  )
}
