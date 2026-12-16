import { MessageCircle } from 'lucide-react'
import type { Product } from '../types/product'
import { createProductOrderUrl } from '../lib/whatsapp'

interface ProductCardProps {
  product: Product
  onDetails: (product: Product) => void
}

export default function ProductCard({ product, onDetails }: ProductCardProps) {
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:border-slate-300 hover:shadow-lg hover:shadow-slate-950/5">
      <button
        type="button"
        onClick={() => onDetails(product)}
        className="relative block aspect-[4/3] w-full overflow-hidden bg-slate-100 text-left"
        aria-label={`Voir les détails de ${product.name}`}
      >
        <img
          src={product.image}
          alt={product.name}
          loading="lazy"
          className="size-full object-cover transition duration-500 group-hover:scale-[1.03]"
        />
        <span className="absolute left-3 top-3 rounded-md border border-white/70 bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-sm">
          {product.category}
        </span>
      </button>

      <div className="flex flex-1 flex-col p-4">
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
        {product.stock > 0 ? (
          <a
            href={createProductOrderUrl(product)}
            target="_blank"
            rel="noreferrer"
            className="mt-4 inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-slate-950 px-3 text-sm font-semibold text-white transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
          >
            <MessageCircle size={16} />
            Commander sur WhatsApp
          </a>
        ) : (
          <span className="mt-4 inline-flex h-10 items-center justify-center rounded-lg bg-slate-100 px-3 text-sm font-medium text-slate-500">
            Indisponible
          </span>
        )}
      </div>
    </article>
  )
}
