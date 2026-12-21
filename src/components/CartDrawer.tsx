import {
  MapPin,
  MessageCircle,
  Minus,
  Package,
  Phone,
  Plus,
  ShoppingBag,
  Trash2,
  Truck,
  User,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { submitCartOrderKeepalive } from '../lib/investorApi'
import { getProductImageUrl } from '../lib/media'
import { usePrefersReducedMotion } from '../lib/useScrollReveal'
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
  const prefersReducedMotion = usePrefersReducedMotion()
  const [customer, setCustomer] = useState<OrderCustomer>({
    customer_name: '',
    customer_phone: '',
    city: '',
    delivery_mode: 'delivery',
  })
  const [isClosing, setIsClosing] = useState(false)
  const [removingIds, setRemovingIds] = useState<Record<string, boolean>>({})
  const [bumpedId, setBumpedId] = useState<string | null>(null)
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')
  const closeTimerRef = useRef<number | undefined>(undefined)
  const bumpTimerRef = useRef<number | undefined>(undefined)

  const handleRequestClose = useCallback(() => {
    if (isClosing) return
    if (prefersReducedMotion) {
      onClose()
      return
    }
    setIsClosing(true)
    closeTimerRef.current = window.setTimeout(() => {
      onClose()
    }, 220)
  }, [isClosing, onClose, prefersReducedMotion])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') handleRequestClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = ''
      if (closeTimerRef.current !== undefined) window.clearTimeout(closeTimerRef.current)
      if (bumpTimerRef.current !== undefined) window.clearTimeout(bumpTimerRef.current)
    }
  }, [handleRequestClose])

  const triggerQuantityChange = (productId: string, nextQty: number) => {
    onQuantityChange(productId, nextQty)
    if (!prefersReducedMotion) {
      setBumpedId(null)
      if (bumpTimerRef.current !== undefined) window.clearTimeout(bumpTimerRef.current)
      requestAnimationFrame(() => {
        setBumpedId(productId)
        bumpTimerRef.current = window.setTimeout(() => setBumpedId(null), 260)
      })
    }
  }

  const triggerRemove = (productId: string) => {
    if (prefersReducedMotion) {
      onRemove(productId)
      return
    }
    setRemovingIds((prev) => ({ ...prev, [productId]: true }))
    window.setTimeout(() => {
      onRemove(productId)
      setRemovingIds((prev) => {
        const next = { ...prev }
        delete next[productId]
        return next
      })
    }, 200)
  }

  const totalCount = items.reduce((count, item) => count + item.quantity, 0)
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
      setCheckoutError(
        error instanceof Error ? error.message : 'La commande n’a pas pu être enregistrée.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      className={`fixed inset-0 z-50 flex justify-end bg-[#FFFFFF]/65 backdrop-blur-[3px] ${
        isClosing ? 'cart-backdrop-out' : 'cart-backdrop-in'
      }`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) handleRequestClose()
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-title"
        className={`flex h-full w-full max-w-md flex-col border-l border-[#E6DEC8] bg-[#FFFFFF] shadow-[-18px_0_48px_-20px_rgba(143,101,24,0.22)] ${
          isClosing ? 'cart-panel-out' : 'cart-panel-in'
        }`}
      >
        {/* Editorial luminous header */}
        <header className="flex items-center justify-between border-b border-[#E6DEC8] bg-[#FFFFFF] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#FCE694] bg-gradient-to-br from-[#FFF6D6] via-[#F9DA74] to-[#E5B842] text-[#1A1407] shadow-[0_4px_12px_-4px_rgba(217,167,58,0.45)]">
              <ShoppingBag size={18} strokeWidth={2} />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="cart-title" className="text-base font-extrabold tracking-tight text-[#1A1A1A]">
                  Votre panier
                </h2>
                <span className="inline-flex min-w-6 items-center justify-center rounded-full border border-[#E6BE53]/65 bg-[#FFF6D6] px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[#8F6518]">
                  {totalCount}
                </span>
              </div>
              <p className="text-[11px] font-medium text-stone-500">
                {totalCount === 0
                  ? 'Sélection vide'
                  : `${totalCount} ${totalCount > 1 ? 'articles sélectionnés' : 'article sélectionné'}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRequestClose}
            aria-label="Fermer le panier"
            className="btn-gold-outline flex size-9 shrink-0 items-center justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53]"
          >
            <X size={17} />
          </button>
        </header>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
            <span className="flex size-20 items-center justify-center rounded-2xl border border-[#E6DEC8] bg-[#FFFFFF] text-[#C8962E] shadow-[0_10px_28px_-14px_rgba(143,101,24,0.3)]">
              <ShoppingBag size={30} strokeWidth={1.5} />
            </span>
            <h3 className="mt-5 text-lg font-bold text-[#1A1A1A]">Votre panier est vide</h3>
            <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-stone-500">
              Parcourez nos équipements et ajoutez vos articles pour préparer votre commande.
            </p>
            <button
              type="button"
              onClick={handleRequestClose}
              className="btn-gold-bright mt-6 inline-flex h-11 items-center justify-center rounded-xl px-6 text-xs font-extrabold uppercase tracking-wider focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53] focus-visible:ring-offset-2"
            >
              Continuer les achats
            </button>
          </div>
        ) : (
          <>
            {/* Editorial item cards */}
            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-5">
              {items.map(({ product, quantity }, index) => {
                const imageUrl = getProductImageUrl(product)
                const showImage = Boolean(imageUrl && !failedImages[product.id])
                const isRemoving = Boolean(removingIds[product.id])
                const isBumped = bumpedId === product.id

                return (
                  <article
                    key={product.id}
                    style={{ animationDelay: `${Math.min(index * 45, 180)}ms` }}
                    className={`cart-item-enter group flex gap-3.5 rounded-2xl border border-[#E6DEC8] bg-[#FFFFFF] p-3 shadow-[0_6px_20px_-14px_rgba(26,20,7,0.18)] transition-[opacity,transform,border-color] duration-200 hover:border-[#F2CB57] ${
                      isRemoving ? 'pointer-events-none translate-x-6 opacity-0' : ''
                    }`}
                  >
                    <span className="flex size-[76px] shrink-0 items-center justify-center bg-[#FFFFFF] p-1">
                      {showImage ? (
                        <img
                          src={imageUrl}
                          alt={product.name}
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [product.id]: true }))
                          }
                          className="size-full select-none object-contain drop-shadow-[0_8px_12px_rgba(143,101,24,0.14)] transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <Package size={24} strokeWidth={1.5} className="text-[#C8962E]" />
                      )}
                    </span>

                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          {product.ref && (
                            <p className="inline-flex rounded-md border border-[#E6DEC8] bg-[#FAF7EE] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-[#8F6518]">
                              {product.ref}
                            </p>
                          )}
                          <h3 className="mt-1 line-clamp-2 text-[13px] font-bold leading-snug text-[#1A1A1A]">
                            {product.name}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => triggerRemove(product.id)}
                          aria-label={`Supprimer ${product.name} du panier`}
                          className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-transparent text-stone-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      {product.price > 0 && (
                        <p className="mt-0.5 font-mono text-[11px] tabular-nums text-stone-500">
                          {product.price.toLocaleString('fr-FR')} FCFA / unité
                        </p>
                      )}

                      <div className="mt-auto flex items-center justify-between gap-2 pt-2.5">
                        <div className="inline-flex h-8 items-center rounded-lg border border-[#E6DEC8] bg-[#FAF7EE] p-0.5">
                          <button
                            type="button"
                            disabled={quantity <= 1}
                            onClick={() => triggerQuantityChange(product.id, quantity - 1)}
                            aria-label={`Diminuer la quantité de ${product.name}`}
                            className="flex size-7 items-center justify-center rounded-md text-[#1A1A1A] transition hover:bg-[#FFF3BF] hover:text-[#1A1407] disabled:cursor-not-allowed disabled:text-stone-300"
                          >
                            <Minus size={13} />
                          </button>
                          <span
                            className={`min-w-7 text-center font-mono text-xs font-bold tabular-nums text-[#1A1A1A] ${
                              isBumped ? 'cart-qty-bump text-[#8F6518]' : ''
                            }`}
                          >
                            {quantity}
                          </span>
                          <button
                            type="button"
                            disabled={quantity >= product.stock}
                            onClick={() => triggerQuantityChange(product.id, quantity + 1)}
                            aria-label={`Augmenter la quantité de ${product.name}`}
                            className="flex size-7 items-center justify-center rounded-md text-[#1A1A1A] transition hover:bg-[#FFF3BF] hover:text-[#1A1407] disabled:cursor-not-allowed disabled:text-stone-300"
                          >
                            <Plus size={13} />
                          </button>
                        </div>

                        {product.price > 0 && (
                          <span
                            className={`font-mono text-sm font-extrabold tabular-nums text-[#1A1A1A] ${
                              isBumped ? 'cart-qty-bump text-[#8F6518]' : ''
                            }`}
                          >
                            {(product.price * quantity).toLocaleString('fr-FR')} FCFA
                          </span>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>

            {/* Editorial checkout footer */}
            <form
              onSubmit={checkout}
              className="border-t border-[#E6DEC8] bg-[#FFFFFF] px-4 py-4 shadow-[0_-12px_30px_-22px_rgba(26,20,7,0.22)] sm:px-5"
            >
              {!hasMissingPrice && total > 0 ? (
                <div className="mb-3.5 space-y-1.5 rounded-xl border border-[#E6BE53]/55 bg-gradient-to-br from-[#FFFFFF] via-[#FAF7EE] to-[#FFF6D6] px-4 py-3">
                  <div className="flex items-center justify-between text-xs text-stone-600">
                    <span>Sous-total ({totalCount} article{totalCount > 1 ? 's' : ''})</span>
                    <span className="font-mono font-semibold tabular-nums text-[#1A1A1A]">
                      {total.toLocaleString('fr-FR')} FCFA
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-[#E6DEC8]/80 pt-1.5">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#5C420C]">
                      Total net
                    </span>
                    <span className="font-mono text-lg font-extrabold tabular-nums text-[#1A1407]">
                      {total.toLocaleString('fr-FR')} FCFA
                    </span>
                  </div>
                </div>
              ) : (
                <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                  Un prix doit être renseigné pour chaque produit avant de valider la commande.
                </p>
              )}

              <div className="grid gap-2">
                <label className="relative block">
                  <User
                    size={14}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#C8962E]"
                  />
                  <input
                    required
                    minLength={2}
                    maxLength={120}
                    value={customer.customer_name}
                    onChange={(event) =>
                      setCustomer({ ...customer, customer_name: event.target.value })
                    }
                    placeholder="Nom complet"
                    aria-label="Nom complet"
                    autoComplete="name"
                    className="h-10 w-full rounded-xl border border-[#E6DEC8] bg-[#FAF7EE]/70 pl-9 pr-3 text-sm text-[#1A1A1A] outline-none transition placeholder:text-stone-500 focus:border-[#E6BE53] focus:bg-[#FFFFFF] focus:ring-2 focus:ring-[#F2CB57]/25"
                  />
                </label>

                <label className="relative block">
                  <Phone
                    size={14}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#C8962E]"
                  />
                  <input
                    required
                    minLength={6}
                    maxLength={32}
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={customer.customer_phone}
                    onChange={(event) =>
                      setCustomer({ ...customer, customer_phone: event.target.value })
                    }
                    placeholder="Numéro de téléphone"
                    aria-label="Numéro de téléphone"
                    className="h-10 w-full rounded-xl border border-[#E6DEC8] bg-[#FAF7EE]/70 pl-9 pr-3 text-sm text-[#1A1A1A] outline-none transition placeholder:text-stone-500 focus:border-[#E6BE53] focus:bg-[#FFFFFF] focus:ring-2 focus:ring-[#F2CB57]/25"
                  />
                </label>

                <label className="relative block">
                  <MapPin
                    size={14}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#C8962E]"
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
                    className="h-10 w-full rounded-xl border border-[#E6DEC8] bg-[#FAF7EE]/70 pl-9 pr-3 text-sm text-[#1A1A1A] outline-none transition placeholder:text-stone-500 focus:border-[#E6BE53] focus:bg-[#FFFFFF] focus:ring-2 focus:ring-[#F2CB57]/25"
                  />
                </label>

                <label className="relative block">
                  <Truck
                    size={14}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#C8962E]"
                  />
                  <select
                    value={customer.delivery_mode}
                    onChange={(event) =>
                      setCustomer({
                        ...customer,
                        delivery_mode: event.target.value as OrderCustomer['delivery_mode'],
                      })
                    }
                    aria-label="Mode de réception"
                    className="h-10 w-full rounded-xl border border-[#E6DEC8] bg-[#FAF7EE]/70 pl-9 pr-3 text-sm font-medium text-[#1A1A1A] outline-none transition focus:border-[#E6BE53] focus:bg-[#FFFFFF] focus:ring-2 focus:ring-[#F2CB57]/25"
                  >
                    <option value="pickup">Retrait en boutique</option>
                    <option value="delivery">Livraison (À négocier avec le vendeur)</option>
                  </select>
                </label>
              </div>

              {checkoutError && (
                <p
                  role="alert"
                  className="mt-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                >
                  {checkoutError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting || hasMissingPrice}
                className="btn-gold-bright mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-extrabold uppercase tracking-wider focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-55"
              >
                <MessageCircle size={17} className="text-emerald-700" />
                {isSubmitting ? 'Enregistrement…' : 'Enregistrer et commander sur WhatsApp'}
              </button>

              {!hasMissingPrice && (
                <p className="mt-2 text-center text-[11px] font-medium text-stone-500">
                  Enregistrement automatique avant ouverture de WhatsApp · Livraison à négocier avec le vendeur
                </p>
              )}
            </form>
          </>
        )}
      </aside>
    </div>
  )
}
