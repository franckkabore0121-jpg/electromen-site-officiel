import { MessageCircle, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { submitCartOrderKeepalive } from '../lib/investorApi'
import type { CartItem } from '../types/product'

const whatsappNumber = '22650656417'

interface OrderCustomer {
  customer_name: string
  customer_phone: string
  city: string
  delivery_mode: 'pickup' | 'delivery'
}

interface CartDrawerProps {
  items: CartItem[]
  onClose: () => void
  onCheckout: (customer: OrderCustomer) => Promise<string>
  onQuantityChange: (productId: string, quantity: number) => void
  onRemove: (productId: string) => void
}

export default function CartDrawer({
  items,
  onClose,
  onCheckout,
  onQuantityChange,
  onRemove,
}: CartDrawerProps) {
  const [customer, setCustomer] = useState<OrderCustomer>({
    customer_name: '',
    customer_phone: '',
    city: '',
    delivery_mode: 'delivery',
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')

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
  const hasMissingPrice = items.some(({ product }) => product.price <= 0)
  const checkout = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setCheckoutError('')
    setIsSubmitting(true)
    try {
      const orderCode = await onCheckout(customer)
      void submitCartOrderKeepalive({
        orderCode,
        customerName: customer.customer_name.trim(),
        customerPhone: customer.customer_phone.trim(),
        address: customer.city.trim(),
        deliveryMode: customer.delivery_mode,
        items: items.map(({ product, quantity }) => ({
          ref: product.ref || product.id,
          name: product.name,
          quantity,
          priceFcfa: product.price,
        })),
        totalFcfa: total,
      }).catch(() => {
        // Non-blocking keepalive mirror to ELECTRO-MEN API.
      })
      const message = [
        'Bonjour ELECTRO-MEN, ma commande est enregistrée :',
        `Code : ${orderCode}`,
        `Client : ${customer.customer_name.trim()}`,
        `Téléphone : ${customer.customer_phone.trim()}`,
        `Quartier / adresse de livraison (Ouagadougou) : ${customer.city.trim()}`,
        `Mode : ${customer.delivery_mode === 'pickup' ? 'Retrait' : 'Livraison — À négocier avec le vendeur'}`,
        'Récapitulatif de la commande :',
        ...items.map(({ product, quantity }) =>
          [
            product.ref ? `${product.ref} | ` : '',
            `${product.name} | Qté : ${quantity}`,
            product.price > 0
              ? ` | Sous-total : ${(product.price * quantity).toLocaleString('fr-FR')} FCFA`
              : '',
          ].join(''),
        ),
        ...(total > 0 ? [`TOTAL GÉNÉRAL : ${total.toLocaleString('fr-FR')} FCFA`] : []),
      ].join('\n')
      window.location.assign(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`)
    } catch (error) {
      setCheckoutError(error instanceof Error ? error.message : 'La commande n’a pas pu être enregistrée.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-title"
        className="ml-auto flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
              <ShoppingBag size={20} />
            </span>
            <div>
              <h2 id="cart-title" className="font-bold text-slate-900">
                Votre panier
              </h2>
              <p className="font-mono text-xs tabular-nums text-slate-500">
                {items.reduce((count, item) => count + item.quantity, 0)} article(s)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le panier"
            className="flex size-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          >
            <X size={18} />
          </button>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
            <span className="flex size-16 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <ShoppingBag size={28} />
            </span>
            <h3 className="mt-4 font-semibold text-slate-900">Votre panier est vide</h3>
            <p className="mt-1 text-sm text-slate-500">
              Ajoutez un produit pour préparer votre commande.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
            >
              Continuer les achats
            </button>
          </div>
        ) : (
          <>
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
              {items.map(({ product, quantity }) => (
                <article key={product.id} className="flex gap-3 border-b border-slate-100 pb-4">
                  {product.hasRealPhoto && (product.image || product.images[0]) && (
                    <span className="flex size-[72px] shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white p-1.5">
                      <img
                        src={product.image || product.images[0]}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-auto max-h-full w-auto max-w-full object-contain"
                      />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    {product.ref && (
                      <p className="inline-flex rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-slate-600">
                        {product.ref}
                      </p>
                    )}
                    <h3 className="mt-1 line-clamp-2 text-sm font-semibold text-slate-900">
                      {product.name}
                    </h3>
                    {product.price > 0 && (
                      <p className="mt-0.5 text-xs tabular-nums text-slate-500">
                        {product.price.toLocaleString('fr-FR')} FCFA / unité
                      </p>
                    )}
                    <div className="mt-2 flex items-center justify-between">
                      <div className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white">
                        <button
                          type="button"
                          disabled={quantity <= 1}
                          onClick={() => onQuantityChange(product.id, quantity - 1)}
                          aria-label={`Diminuer la quantité de ${product.name}`}
                          className="flex size-8 items-center justify-center text-slate-700 hover:text-sky-700 disabled:text-slate-300"
                        >
                          <Minus size={14} />
                        </button>
                        <span className="min-w-6 text-center text-xs font-semibold tabular-nums">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          disabled={quantity >= product.stock}
                          onClick={() => onQuantityChange(product.id, quantity + 1)}
                          aria-label={`Augmenter la quantité de ${product.name}`}
                          className="flex size-8 items-center justify-center text-slate-700 hover:text-sky-700 disabled:text-slate-300"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        {product.price > 0 && (
                          <span className="text-sm font-bold tabular-nums text-slate-900">
                            {(product.price * quantity).toLocaleString('fr-FR')} FCFA
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onRemove(product.id)}
                          aria-label={`Supprimer ${product.name} du panier`}
                          className="flex size-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <form onSubmit={checkout} className="border-t border-slate-200 bg-slate-50 px-5 py-5">
              <div className="mb-4 flex items-center justify-between">
                {!hasMissingPrice && total > 0 && (
                  <>
                    <span className="font-semibold text-slate-700">Total général</span>
                    <span className="text-xl font-bold tabular-nums text-slate-900">
                      {total.toLocaleString('fr-FR')} FCFA
                    </span>
                  </>
                )}
              </div>
              {hasMissingPrice && (
                <p className="mb-3 text-sm text-slate-600">
                  Un prix doit être renseigné pour chaque produit avant de valider la commande.
                </p>
              )}
              <div className="grid gap-2">
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  value={customer.customer_name}
                  onChange={(event) => setCustomer({ ...customer, customer_name: event.target.value })}
                  placeholder="Nom complet"
                  aria-label="Nom complet"
                  autoComplete="name"
                  className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
                />
                <input
                  required
                  minLength={6}
                  maxLength={32}
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={customer.customer_phone}
                  onChange={(event) => setCustomer({ ...customer, customer_phone: event.target.value })}
                  placeholder="Numéro de téléphone"
                  aria-label="Numéro de téléphone"
                  className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
                />
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  value={customer.city}
                  onChange={(event) => setCustomer({ ...customer, city: event.target.value })}
                  placeholder="Quartier / adresse à Ouagadougou"
                  aria-label="Quartier ou adresse de livraison à Ouagadougou"
                  autoComplete="street-address"
                  className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
                />
                <select
                  value={customer.delivery_mode}
                  onChange={(event) => setCustomer({ ...customer, delivery_mode: event.target.value as OrderCustomer['delivery_mode'] })}
                  aria-label="Mode de réception"
                  className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20"
                >
                  <option value="pickup">Retrait</option>
                  <option value="delivery">Livraison (À négocier avec le vendeur)</option>
                </select>
              </div>
              {checkoutError && <p role="alert" className="mt-3 text-sm text-red-600">{checkoutError}</p>}
              <button
                type="submit"
                disabled={isSubmitting || hasMissingPrice}
                className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-bold text-white transition-[background-color,transform] duration-150 hover:bg-emerald-700 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <MessageCircle size={17} />
                {isSubmitting ? 'Enregistrement…' : 'Enregistrer et commander sur WhatsApp'}
              </button>
              {!hasMissingPrice && (
                <p className="mt-2 text-center text-xs text-slate-500">
                  La commande est enregistrée avant l’ouverture de WhatsApp.
                </p>
              )}
            </form>
          </>
        )}
      </aside>
    </div>
  )
}
