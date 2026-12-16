import { ArrowUpRight, Check, Package, Plus } from 'lucide-react'
import type { Product } from '../types/product'

interface ProductCardProps {
  product: Product
  onDetails: (product: Product) => void
  onAdd: (product: Product) => void
}

export default function ProductCard({ product, onDetails, onAdd }: ProductCardProps) {
  const isLowStock = product.stock > 0 && product.stock <= 3

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-neutral-800/15 bg-white transition hover:border-sky-500/70 hover:shadow-lg hover:shadow-sky-950/10">
      <button
        type="button"
        onClick={() => onDetails(product)}
        className="relative block aspect-[4/3] w-full overflow-hidden bg-off-white text-left"
        aria-label={`Voir la fiche technique de ${product.name}`}
      >
        <img
          src={product.image}
          alt=""
          loading="lazy"
          className="size-full object-cover transition duration-500 group-hover:scale-[1.03]"
        />
        <span className="absolute left-3 top-3 rounded-md border border-white/70 bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-neutral-800 shadow-sm">
          {product.category}
        </span>
        <span className="absolute right-3 top-3 rounded-md bg-white/95 p-1.5 text-neutral-800 opacity-0 shadow-sm transition group-hover:opacity-100">
          <ArrowUpRight size={16} />
        </span>
      </button>

      <div className="flex flex-1 flex-col p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="rounded border border-sky-500/40 bg-sky-50 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-neutral-950">
            {product.sku}
          </span>
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold ${
              product.stock === 0
                ? 'bg-neutral-950 text-white'
                : isLowStock
                  ? 'bg-sky-100 text-neutral-950'
                  : 'bg-neutral-950/5 text-neutral-950'
            }`}
          >
            {product.stock === 0 ? (
              <Package size={13} />
            ) : isLowStock ? (
              <span className="size-1.5 rounded-full bg-sky-500" />
            ) : (
              <Check size={13} className="text-sky-600" />
            )}
            {product.stock === 0
              ? 'Rupture'
              : isLowStock
                ? `Stock limité (${product.stock})`
                : `En stock (${product.stock})`}
          </span>
        </div>
        <p className="mb-1 text-xs font-medium text-neutral-800">{product.brand}</p>
        <h2 className="mb-2 text-base font-semibold leading-snug text-neutral-950">
          {product.name}
        </h2>
        <p className="mb-4 line-clamp-2 text-sm leading-relaxed text-neutral-800">
          {product.description}
        </p>
        {product.specs.length > 0 && (
          <ul className="mb-4 space-y-1 text-xs text-neutral-800" aria-label="Caractéristiques clés">
            {product.specs.slice(0, 2).map((spec) => (
              <li key={spec.key} className="truncate">
                <span className="font-semibold text-neutral-950">{spec.key} :</span> {spec.value}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-auto border-t border-neutral-800/10 pt-3">
          <p className="mb-3 text-xl font-bold tracking-tight text-neutral-950">
            {product.price.toLocaleString('fr-FR')}{' '}
            <span className="text-sm font-semibold text-neutral-800">FCFA</span>
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onDetails(product)}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-neutral-800/15 px-2 text-xs font-semibold text-neutral-800 transition hover:border-sky-500 hover:bg-sky-50 hover:text-neutral-950 sm:text-sm"
            >
              Fiche technique
            </button>
            <button
              type="button"
              onClick={() => onAdd(product)}
              disabled={product.stock === 0}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-2 text-xs font-semibold text-white transition hover:bg-sky-600 disabled:cursor-not-allowed disabled:bg-off-white disabled:text-neutral-800/50 sm:text-sm"
            >
              <Plus size={16} />
              Ajouter
            </button>
          </div>
        </div>
      </div>
    </article>
  )
}
