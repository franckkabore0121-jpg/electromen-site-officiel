import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react'
import { useEffect } from 'react'
import type { CartItem } from '../types/product'

const whatsappNumber = '22600000000'

interface CartDrawerProps {
  items: CartItem[]
  onClose: () => void
  onQuantityChange: (sku: string, quantity: number) => void
  onRemove: (sku: string) => void
}

export default function CartDrawer({
  items,
  onClose,
  onQuantityChange,
  onRemove,
}: CartDrawerProps) {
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

  const total = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0)
  const orderMessage = [
    'Bonjour ELECTRO-MEN, je souhaite commander :',
    '',
    ...items.flatMap(({ product, quantity }) => [
      `• ${product.name}`,
      `  SKU : ${product.sku} | Quantité : ${quantity}`,
      `  Prix unitaire : ${product.price.toLocaleString('fr-FR')} FCFA`,
      `  Sous-total : ${(product.price * quantity).toLocaleString('fr-FR')} FCFA`,
      '',
    ]),
    `TOTAL GÉNÉRAL : ${total.toLocaleString('fr-FR')} FCFA`,
  ].join('\n')
  const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(orderMessage)}`

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-title"
        className="ml-auto flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-gold/10 text-neutral-950">
              <ShoppingBag size={20} />
            </span>
            <div>
              <h2 id="cart-title" className="font-bold text-slate-900">
                Votre panier
              </h2>
              <p className="text-xs text-slate-500">
                {items.reduce((count, item) => count + item.quantity, 0)} article(s)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le panier"
            className="flex size-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X size={20} />
          </button>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
            <span className="flex size-16 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <ShoppingBag size={28} />
            </span>
            <h3 className="mt-4 font-semibold text-slate-800">Votre panier est vide</h3>
            <p className="mt-1 text-sm text-slate-500">
              Ajoutez un produit pour préparer votre commande.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 rounded-lg bg-gold px-4 py-2.5 text-sm font-semibold text-neutral-950 hover:bg-yellow-600"
            >
              Continuer les achats
            </button>
          </div>
        ) : (
          <>
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
              {items.map(({ product, quantity }) => (
                <article key={product.sku} className="flex gap-3 border-b border-slate-100 pb-4">
                  <img
                    src={product.image}
                    alt=""
                    className="size-[76px] shrink-0 rounded-lg bg-slate-100 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold text-neutral-950">{product.sku}</p>
                    <h3 className="mt-0.5 line-clamp-2 text-sm font-semibold text-slate-900">
                      {product.name}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      {product.price.toLocaleString('fr-FR')} FCFA / unité
                    </p>
                    <div className="mt-2 flex items-center justify-between">
                      <div className="inline-flex h-8 items-center rounded-md border border-slate-200">
                        <button
                          type="button"
                          disabled={quantity <= 1}
                          onClick={() => onQuantityChange(product.sku, quantity - 1)}
                          aria-label={`Diminuer la quantité de ${product.name}`}
                          className="flex size-8 items-center justify-center text-slate-500 hover:text-neutral-950 disabled:text-slate-300"
                        >
                          <Minus size={14} />
                        </button>
                        <span className="min-w-6 text-center text-xs font-semibold">{quantity}</span>
                        <button
                          type="button"
                          disabled={quantity >= product.stock}
                          onClick={() => onQuantityChange(product.sku, quantity + 1)}
                          aria-label={`Augmenter la quantité de ${product.name}`}
                          className="flex size-8 items-center justify-center text-slate-500 hover:text-neutral-950 disabled:text-slate-300"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {(product.price * quantity).toLocaleString('fr-FR')} FCFA
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemove(product.sku)}
                          aria-label={`Supprimer ${product.name} du panier`}
                          className="flex size-8 items-center justify-center rounded-md text-slate-400 hover:bg-neutral-100 hover:text-neutral-950"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <div className="border-t border-slate-200 px-5 py-5">
              <div className="mb-4 flex items-center justify-between">
                <span className="font-semibold text-slate-700">Total général</span>
                <span className="text-xl font-bold text-slate-900">
                  {total.toLocaleString('fr-FR')} FCFA
                </span>
              </div>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="flex h-12 items-center justify-center rounded-lg bg-gold px-4 text-sm font-bold text-neutral-950 transition hover:bg-yellow-600"
              >
                Commander par WhatsApp
              </a>
              <p className="mt-2 text-center text-xs text-slate-500">
                Votre commande sera préparée dans un message WhatsApp.
              </p>
            </div>
          </>
        )}
      </aside>
    </div>
  )
}
