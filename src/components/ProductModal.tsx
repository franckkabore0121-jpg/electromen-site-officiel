import { Minus, Plus, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Product } from '../types/product'

const whatsappNumber = '22600000000'

interface ProductModalProps {
  product: Product
  onClose: () => void
  onAdd: (product: Product, quantity: number) => void
}

export default function ProductModal({ product, onClose, onAdd }: ProductModalProps) {
  const [quantity, setQuantity] = useState(1)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = ''
    }
  }, [onClose])

  const orderMessage = [
    'Bonjour ELECTRO-MEN, je souhaite commander :',
    `${product.name}`,
    `SKU : ${product.sku}`,
    `Quantité : ${quantity}`,
    `Prix unitaire : ${product.price.toLocaleString('fr-FR')} FCFA`,
    `Total : ${(product.price * quantity).toLocaleString('fr-FR')} FCFA`,
  ].join('\n')
  const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(orderMessage)}`

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-dialog-title"
        className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4 sm:px-7">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-neutral-800">
              Fiche technique · {product.sku}
            </p>
            <h2 id="product-dialog-title" className="mt-1 pr-3 text-lg font-bold text-slate-900">
              {product.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Fermer la fiche technique"
          >
            <X size={20} />
          </button>
        </div>

        <div className="grid gap-6 p-5 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] sm:p-7">
          <div>
            <div className="overflow-hidden rounded-xl bg-slate-100">
              <img src={product.image} alt="" className="aspect-[4/3] w-full object-cover" />
            </div>
            <div className="mt-4 flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-slate-500">{product.brand}</span>
              <span className="rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-xs font-semibold text-neutral-950">
                {product.category}
              </span>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">{product.description}</p>
            <p className="mt-5 text-2xl font-bold text-slate-900">
              {product.price.toLocaleString('fr-FR')}{' '}
              <span className="text-sm font-semibold text-slate-500">FCFA</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {product.stock > 0 ? `${product.stock} disponible(s)` : 'Actuellement indisponible'}
            </p>
          </div>

          <div>
            <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-700">
              Caractéristiques techniques
            </h3>
            <div className="overflow-hidden rounded-lg border border-neutral-200">
              <table className="w-full table-fixed border-collapse text-sm">
                <tbody>
                  {product.specs.map((spec, index) => (
                    <tr
                      key={spec.key}
                      className={index % 2 === 0 ? 'bg-slate-50' : 'bg-white'}
                    >
                      <th
                        scope="row"
                        className="w-[40%] break-words border-b border-r border-neutral-200 px-3 py-3 text-left align-top font-semibold text-neutral-800"
                      >
                        {spec.key}
                      </th>
                      <td className="break-words border-b border-neutral-200 px-3 py-3 align-top text-neutral-800">
                        {spec.value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <div className="inline-flex h-10 items-center rounded-lg border border-neutral-200">
                <button
                  type="button"
                  disabled={quantity <= 1}
                  onClick={() => setQuantity((current) => Math.max(1, current - 1))}
                  className="flex size-10 items-center justify-center text-neutral-700 hover:text-neutral-950 disabled:text-neutral-300"
                  aria-label="Diminuer la quantité"
                >
                  <Minus size={16} />
                </button>
                <span className="min-w-8 text-center text-sm font-semibold">{quantity}</span>
                <button
                  type="button"
                  disabled={quantity >= product.stock}
                  onClick={() => setQuantity((current) => Math.min(product.stock, current + 1))}
                  className="flex size-10 items-center justify-center text-neutral-700 hover:text-neutral-950 disabled:text-neutral-300"
                  aria-label="Augmenter la quantité"
                >
                  <Plus size={16} />
                </button>
              </div>
              <button
                type="button"
                disabled={product.stock === 0}
                onClick={() => {
                  onAdd(product, quantity)
                  onClose()
                }}
                className="h-10 flex-1 rounded-lg bg-gold px-4 text-sm font-semibold text-neutral-950 transition hover:bg-yellow-600 disabled:cursor-not-allowed disabled:bg-neutral-200 disabled:text-neutral-500"
              >
                Ajouter au panier
              </button>
            </div>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-3 flex h-10 items-center justify-center rounded-lg bg-gold px-4 text-sm font-semibold text-neutral-950 transition hover:bg-yellow-600"
            >
              Commander sur WhatsApp
            </a>
          </div>
        </div>
      </section>
    </div>
  )
}
