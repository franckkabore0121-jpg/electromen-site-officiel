import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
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
      const message = [
        'Bonjour ELECTRO-MEN, ma commande est enregistrée :',
        `Code : ${orderCode}`,
        `Client : ${customer.customer_name.trim()}`,
        `Téléphone : ${customer.customer_phone.trim()}`,
        `Quartier / adresse de livraison (Ouagadougou) : ${customer.city.trim()}`,
        `Mode : ${customer.delivery_mode === 'pickup' ? 'Retrait' : 'Livraison'}`,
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
      className="fixed inset-0 z-50 bg-neutral-950/45 backdrop-blur-[2px]"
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
        <div className="flex items-center justify-between border-b border-gold-200 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-gold-50 text-gold-700">
              <ShoppingBag size={20} />
            </span>
            <div>
              <h2 id="cart-title" className="font-bold text-neutral-950">
                Votre panier
              </h2>
              <p className="text-xs text-neutral-800">
                {items.reduce((count, item) => count + item.quantity, 0)} article(s)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le panier"
            className="flex size-9 items-center justify-center rounded-lg text-neutral-800 hover:bg-off-white"
          >
            <X size={20} />
          </button>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
            <span className="flex size-16 items-center justify-center rounded-full bg-off-white text-neutral-800/60">
              <ShoppingBag size={28} />
            </span>
            <h3 className="mt-4 font-semibold text-neutral-800">Votre panier est vide</h3>
            <p className="mt-1 text-sm text-neutral-800">
              Ajoutez un produit pour préparer votre commande.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 rounded-lg bg-gold-500 px-4 py-2.5 text-sm font-semibold text-obsidian transition hover:bg-gold-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-bright focus-visible:ring-offset-2"
            >
              Continuer les achats
            </button>
          </div>
        ) : (
          <>
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
              {items.map(({ product, quantity }) => (
                <article key={product.id} className="flex gap-3 border-b border-gold-100 pb-4">
                  {product.hasRealPhoto && (product.image || product.images[0]) && (
                    <img
                      src={product.image || product.images[0]}
                      alt=""
                      className="size-[76px] shrink-0 rounded-lg bg-off-white object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    {product.ref && (
                      <p className="inline-flex rounded border border-gold-500/40 bg-gold-50 px-1.5 py-0.5 text-[10px] font-bold text-gold-800">
                        {product.ref}
                      </p>
                    )}
                    <h3 className="mt-0.5 line-clamp-2 text-sm font-semibold text-neutral-950">
                      {product.name}
                    </h3>
                    {product.price > 0 && (
                      <p className="mt-1 text-xs text-neutral-800">
                        {product.price.toLocaleString('fr-FR')} FCFA / unité
                      </p>
                    )}
                    <div className="mt-2 flex items-center justify-between">
                      <div className="inline-flex h-8 items-center rounded-md border border-neutral-800/15">
                        <button
                          type="button"
                          disabled={quantity <= 1}
                          onClick={() => onQuantityChange(product.id, quantity - 1)}
                          aria-label={`Diminuer la quantité de ${product.name}`}
                          className="flex size-8 items-center justify-center text-neutral-800 hover:text-gold-600 disabled:text-neutral-800/40"
                        >
                          <Minus size={14} />
                        </button>
                        <span className="min-w-6 text-center text-xs font-semibold">{quantity}</span>
                        <button
                          type="button"
                          disabled={quantity >= product.stock}
                          onClick={() => onQuantityChange(product.id, quantity + 1)}
                          aria-label={`Augmenter la quantité de ${product.name}`}
                          className="flex size-8 items-center justify-center text-neutral-800 hover:text-gold-600 disabled:text-neutral-800/40"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        {product.price > 0 && (
                          <span className="text-sm font-bold text-neutral-950">
                            {(product.price * quantity).toLocaleString('fr-FR')} FCFA
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onRemove(product.id)}
                          aria-label={`Supprimer ${product.name} du panier`}
                          className="flex size-8 items-center justify-center rounded-md text-neutral-800/60 hover:bg-off-white hover:text-neutral-950"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <form onSubmit={checkout} className="border-t border-gold-200 px-5 py-5">
              <div className="mb-4 flex items-center justify-between">
                {!hasMissingPrice && total > 0 && (
                  <>
                    <span className="font-semibold text-neutral-800">Total général</span>
                    <span className="text-xl font-bold text-neutral-950">
                      {total.toLocaleString('fr-FR')} FCFA
                    </span>
                  </>
                )}
              </div>
              {hasMissingPrice && (
                <p className="mb-3 text-sm text-neutral-700">
                  Un prix doit être renseigné pour chaque produit avant de valider la commande.
                </p>
              )}
              <div className="grid gap-2">
                <input required minLength={2} maxLength={120} value={customer.customer_name} onChange={(event) => setCustomer({ ...customer, customer_name: event.target.value })} placeholder="Nom complet" aria-label="Nom complet" autoComplete="name" className="h-10 rounded-md border border-neutral-800/20 px-3 text-sm outline-none focus:border-gold-500" />
                <input required minLength={6} maxLength={32} type="tel" inputMode="tel" autoComplete="tel" value={customer.customer_phone} onChange={(event) => setCustomer({ ...customer, customer_phone: event.target.value })} placeholder="Numéro de téléphone" aria-label="Numéro de téléphone" className="h-10 rounded-md border border-neutral-800/20 px-3 text-sm outline-none focus:border-gold-500" />
                <input required minLength={2} maxLength={120} value={customer.city} onChange={(event) => setCustomer({ ...customer, city: event.target.value })} placeholder="Quartier / adresse à Ouagadougou" aria-label="Quartier ou adresse de livraison à Ouagadougou" autoComplete="street-address" className="h-10 rounded-md border border-neutral-800/20 px-3 text-sm outline-none focus:border-gold-500" />
                <select value={customer.delivery_mode} onChange={(event) => setCustomer({ ...customer, delivery_mode: event.target.value as OrderCustomer['delivery_mode'] })} aria-label="Mode de réception" className="h-10 rounded-md border border-neutral-800/20 bg-white px-3 text-sm outline-none focus:border-gold-500">
                  <option value="pickup">Retrait</option>
                  <option value="delivery">Livraison</option>
                </select>
              </div>
              {checkoutError && <p role="alert" className="mt-3 text-sm text-neutral-950">{checkoutError}</p>}
              <button type="submit" disabled={isSubmitting || hasMissingPrice} className="mt-3 flex h-12 w-full items-center justify-center rounded-lg border border-gold-bright bg-gold-metallic px-4 text-sm font-bold text-obsidian transition hover:bg-gold-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-bright focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60">
                {isSubmitting ? 'Enregistrement…' : 'Enregistrer et commander sur WhatsApp'}
              </button>
              {!hasMissingPrice && (
                <p className="mt-2 text-center text-xs text-neutral-800">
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
