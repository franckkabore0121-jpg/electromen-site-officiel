import { MessageCircle, Share2, ShoppingBag } from 'lucide-react'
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
      console.error(`Impossible de partager le produit ${product.sku}.`, error)
      setActionFeedback('Partage indisponible')
    }
  }

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-gold-200 bg-white shadow-sm transition duration-300 hover:-translate-y-0.5 hover:border-gold-400 hover:shadow-xl hover:shadow-gold-950/10 motion-reduce:transform-none">
      <button
        type="button"
        onClick={() => onDetails(product)}
        className="relative block aspect-[4/3] w-full overflow-hidden bg-gradient-to-br from-ivory to-white text-left"
        aria-label={`Voir les détails de ${product.name}`}
      >
        <img
          src={product.image}
          alt={product.name}
          loading="lazy"
          className="size-full object-contain p-5 transition duration-500 group-hover:scale-[1.04] motion-reduce:transform-none sm:p-6"
        />
        <span className="absolute left-3 top-3 rounded-full border border-gold-200 bg-white/95 px-3 py-1 text-[11px] font-semibold text-gold-800 shadow-sm">
          {product.category}
        </span>
      </button>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <h2 className="line-clamp-2 min-h-11 text-sm font-semibold leading-5 text-slate-950">
          {product.name}
        </h2>
        <p className="mt-2 text-lg font-bold tracking-tight text-slate-950">
          {product.price > 0 ? (
            <>
              {product.price.toLocaleString('fr-FR')}{' '}
              <span className="text-xs font-semibold text-slate-500">FCFA</span>
            </>
          ) : (
            <span className="text-sm">Prix sur demande</span>
          )}
        </p>
        <div className="mt-4 grid grid-cols-[1fr_1.2fr] gap-2">
          <button
            type="button"
            disabled={product.stock <= 0}
            onClick={() => {
              onAdd(product)
              setActionFeedback('Ajouté au panier')
            }}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-gold-300 px-2 text-xs font-semibold text-gold-800 transition hover:border-gold-bright hover:bg-gold-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-bright focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
          >
            <ShoppingBag size={15} />
            Panier
          </button>
          {product.stock > 0 ? (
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
          ) : (
            <span className="inline-flex h-11 items-center justify-center rounded-lg bg-slate-100 px-2 text-xs font-medium text-slate-500 sm:text-sm">
              Indisponible
            </span>
          )}
          <button
            type="button"
            onClick={() => void handleShare()}
            aria-label={`Partager ${product.name}`}
            className="col-span-2 inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-transparent text-xs font-medium text-slate-600 transition hover:border-gold-200 hover:bg-gold-50 hover:text-gold-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-bright focus-visible:ring-offset-2"
          >
            <Share2 size={14} />
            Partager
          </button>
        </div>
        <p aria-live="polite" className="mt-1 h-4 text-xs text-gold-700">
          {actionFeedback}
        </p>
      </div>
    </article>
  )
}
