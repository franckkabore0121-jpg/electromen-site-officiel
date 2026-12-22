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
import { resolveCountryInfo } from '../lib/countries'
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
  const removeTimersRef = useRef<Record<string, number>>({})

  const handleRequestClose = useCallback(() => {
    if (isClosing) return
    if (prefersReducedMotion) {
      onClose()
      return
    }
    setIsClosing(true)
    closeTimerRef.current = window.setTimeout(() => {
      onClose()
    }, 200)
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
      Object.values(removeTimersRef.current).forEach((timerId) => window.clearTimeout(timerId))
      removeTimersRef.current = {}
    }
  }, [handleRequestClose])

  const triggerQuantityChange = (productId: string, nextQty: number) => {
    if (nextQty <= 0) {
      triggerRemove(productId)
      return
    }
    onQuantityChange(productId, nextQty)
    if (!prefersReducedMotion) {
      setBumpedId(null)
      if (bumpTimerRef.current !== undefined) window.clearTimeout(bumpTimerRef.current)
      requestAnimationFrame(() => {
        setBumpedId(productId)
        bumpTimerRef.current = window.setTimeout(() => setBumpedId(null), 220)
      })
    }
  }

  const triggerRemove = (productId: string) => {
    if (removeTimersRef.current[productId] !== undefined) return
    if (prefersReducedMotion) {
      onRemove(productId)
      return
    }
    setRemovingIds((prev) => ({ ...prev, [productId]: true }))
    // Remove definitively after short exit transition; timer cleared only on unmount.
    removeTimersRef.current[productId] = window.setTimeout(() => {
      delete removeTimersRef.current[productId]
      onRemove(productId)
      setRemovingIds((prev) => {
        const next = { ...prev }
        delete next[productId]
        return next
      })
    }, 180)
  }

  const totalCount = items.reduce((count, item) => count + item.quantity, 0)
  const subtotal = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0)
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
        totalFcfa: subtotal,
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
        ...items.map(({ product, quantity }) => {
          const country = resolveCountryInfo(product.countryCode)
          return [
            product.ref ? `${product.ref} | ` : '',
            `${product.name}${country ? ` (${country.code})` : ''} | Qté : ${quantity}`,
            product.price > 0
              ? ` | Sous-total : ${(product.price * quantity).toLocaleString('fr-FR')} FCFA`
              : '',
          ].join('')
        }),
        ...(subtotal > 0 ? [`TOTAL GÉNÉRAL : ${subtotal.toLocaleString('fr-FR')} FCFA`] : []),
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
      className={`fixed inset-0 z-50 flex justify-end bg-stone-900/20 backdrop-blur-[2px] ${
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
        className={`relative flex h-full w-full max-w-[420px] flex-col border-l border-[#E6DEC8] bg-[#FFFFFF] shadow-[-20px_0_50px_-24px_rgba(143,101,24,0.2)] ${
          isClosing ? 'cart-panel-out' : 'cart-panel-in'
        }`}
      >
        {/* Subtle top gold hairline accent */}
        <div
          aria-hidden="true"
          className="h-[2px] w-full shrink-0 bg-gradient-to-r from-[#FFF6D6] via-[#E5BE53] to-[#FFF6D6]"
        />

        {/* Minimalist luminous header */}
        <header className="flex items-center justify-between border-b border-[#E6DEC8]/85 bg-[#FFFFFF] px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-[#E6DEC8] bg-[#FAF7EE] text-[#8F6518]">
              <ShoppingBag size={17} strokeWidth={1.85} />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2
                  id="cart-title"
                  className="text-[15px] font-semibold tracking-tight text-stone-900"
                >
                  Panier
                </h2>
                <span className="inline-flex min-w-5 items-center justify-center rounded-md border border-[#E6BE53]/60 bg-[#FFF8E1] px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#8F6518]">
                  {totalCount}
                </span>
              </div>
              <p className="text-[11px] text-stone-500">
                {totalCount === 0
                  ? 'Aucun article'
                  : `${totalCount} ${totalCount > 1 ? 'articles' : 'article'}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRequestClose}
            aria-label="Fermer le panier"
            className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#E6DEC8] bg-[#FFFFFF] text-stone-500 transition-colors hover:border-[#D4BE83] hover:bg-[#FAF7EE] hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53]"
          >
            <X size={16} />
          </button>
        </header>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
            <span className="flex size-16 items-center justify-center rounded-2xl border border-[#E6DEC8] bg-[#FAF7EE] text-[#B8902F]">
              <ShoppingBag size={26} strokeWidth={1.4} />
            </span>
            <h3 className="mt-5 text-base font-semibold text-stone-900">Votre panier est vide</h3>
            <p className="mt-1.5 max-w-[260px] text-xs leading-relaxed text-stone-500">
              Ajoutez vos équipements depuis le catalogue ou les boutiques pour préparer votre commande.
            </p>
            <button
              type="button"
              onClick={handleRequestClose}
              className="btn-gold-bright mt-6 inline-flex h-10 items-center justify-center rounded-xl px-5 text-xs font-semibold tracking-wide focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53] focus-visible:ring-offset-2"
            >
              Continuer les achats
            </button>
          </div>
        ) : (
          <>
            {/* Clean item list */}
            <div className="flex-1 divide-y divide-[#E6DEC8]/65 overflow-y-auto px-5">
              {items.map(({ product, quantity }) => {
                const imageUrl = getProductImageUrl(product)
                const showImage = Boolean(imageUrl && !failedImages[product.id])
                const isRemoving = Boolean(removingIds[product.id])
                const isBumped = bumpedId === product.id
                const country = resolveCountryInfo(product.countryCode)
                const lineTotal = product.price * quantity

                return (
                  <article
                    key={product.id}
                    className={`flex gap-3.5 py-4 transition-[opacity,transform] duration-200 ${
                      isRemoving ? 'pointer-events-none translate-x-5 opacity-0' : ''
                    }`}
                  >
                    <div className="flex size-[68px] shrink-0 items-center justify-center rounded-xl border border-[#E6DEC8]/70 bg-[#FFFFFF] p-1.5">
                      {showImage ? (
                        <img
                          src={imageUrl}
                          alt={product.name}
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [product.id]: true }))
                          }
                          className="size-full select-none object-contain"
                        />
                      ) : (
                        <Package size={20} strokeWidth={1.5} className="text-[#B8902F]" />
                      )}
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="line-clamp-2 text-[13px] font-semibold leading-snug text-stone-900">
                            {product.name}
                          </h3>
                          {(country || product.ref) && (
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-stone-500">
                              {country && (
                                <span
                                  className="inline-flex items-center gap-1 font-medium text-stone-600"
                                  title={country.name}
                                >
                                  <span aria-hidden="true" className="text-xs leading-none">
                                    {country.flag}
                                  </span>
                                  <span>{country.code}</span>
                                </span>
                              )}
                              {product.ref && (
                                <span className="font-mono text-[10px] uppercase tracking-wide text-stone-400">
                                  {product.ref}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => triggerRemove(product.id)}
                          aria-label={`Supprimer définitivement ${product.name}`}
                          title="Supprimer"
                          className="flex size-7 shrink-0 items-center justify-center rounded-lg text-stone-400 transition-colors hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-200"
                        >
                          <Trash2 size={14} strokeWidth={1.8} />
                        </button>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <div className="inline-flex h-8 items-center rounded-lg border border-[#E6DEC8] bg-[#FAF7EE]/70 p-0.5">
                          <button
                            type="button"
                            disabled={quantity <= 1}
                            onClick={() => triggerQuantityChange(product.id, quantity - 1)}
                            aria-label={`Diminuer la quantité de ${product.name}`}
                            className="flex size-6.5 items-center justify-center rounded-md text-stone-700 transition-colors hover:bg-[#FFF6D6] hover:text-stone-900 disabled:cursor-not-allowed disabled:text-stone-300"
                          >
                            <Minus size={12} />
                          </button>
                          <span
                            className={`min-w-7 text-center font-mono text-xs font-semibold tabular-nums text-stone-900 ${
                              isBumped ? 'cart-qty-bump text-[#8F6518]' : ''
                            }`}
                          >
                            {quantity}
                          </span>
                          <button
                            type="button"
                            disabled={product.stock > 0 && quantity >= product.stock}
                            onClick={() => triggerQuantityChange(product.id, quantity + 1)}
                            aria-label={`Augmenter la quantité de ${product.name}`}
                            className="flex size-6.5 items-center justify-center rounded-md text-stone-700 transition-colors hover:bg-[#FFF6D6] hover:text-stone-900 disabled:cursor-not-allowed disabled:text-stone-300"
                          >
                            <Plus size={12} />
                          </button>
                        </div>

                        {product.price > 0 && (
                          <div className="text-right">
                            <p
                              className={`font-mono text-[13px] font-semibold tabular-nums text-stone-900 ${
                                isBumped ? 'cart-qty-bump text-[#8F6518]' : ''
                              }`}
                            >
                              {lineTotal.toLocaleString('fr-FR')} FCFA
                            </p>
                            {quantity > 1 && (
                              <p className="font-mono text-[10px] tabular-nums text-stone-400">
                                {product.price.toLocaleString('fr-FR')} / u
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>

            {/* Minimalist luminous summary & validation form */}
            <form
              onSubmit={checkout}
              className="border-t border-[#E6DEC8] bg-[#FFFFFF] px-5 py-4 shadow-[0_-10px_28px_-24px_rgba(88,70,22,0.2)]"
            >
              {!hasMissingPrice && subtotal > 0 ? (
                <div className="mb-3.5 rounded-xl border border-[#E6DEC8] bg-gradient-to-br from-[#FFFFFF] via-[#FAF7EE]/85 to-[#FFF7DF] px-4 py-3">
                  <div className="flex items-center justify-between text-xs text-stone-500">
                    <span>Sous-total ({totalCount} article{totalCount > 1 ? 's' : ''})</span>
                    <span className="font-mono font-medium tabular-nums text-stone-800">
                      {subtotal.toLocaleString('fr-FR')} FCFA
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between border-t border-[#E6DEC8]/75 pt-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-stone-600">
                      Total
                    </span>
                    <span className="font-mono text-base font-bold tabular-nums text-stone-900">
                      {subtotal.toLocaleString('fr-FR')} FCFA
                    </span>
                  </div>
                </div>
              ) : (
                <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Un prix doit être renseigné pour chaque produit avant de valider la commande.
                </p>
              )}

              <div className="grid gap-2">
                <label className="relative block">
                  <User
                    size={13}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#B8902F]"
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
                    className="h-9 w-full rounded-lg border border-[#E6DEC8] bg-[#FAF7EE]/45 pl-8.5 pr-3 text-[13px] text-stone-900 outline-none transition placeholder:text-stone-400 focus:border-[#D4B45A] focus:bg-[#FFFFFF] focus:ring-2 focus:ring-[#F2CB57]/20"
                  />
                </label>

                <label className="relative block">
                  <Phone
                    size={13}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#B8902F]"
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
                    className="h-9 w-full rounded-lg border border-[#E6DEC8] bg-[#FAF7EE]/45 pl-8.5 pr-3 text-[13px] text-stone-900 outline-none transition placeholder:text-stone-400 focus:border-[#D4B45A] focus:bg-[#FFFFFF] focus:ring-2 focus:ring-[#F2CB57]/20"
                  />
                </label>

                <label className="relative block">
                  <MapPin
                    size={13}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#B8902F]"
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
                    className="h-9 w-full rounded-lg border border-[#E6DEC8] bg-[#FAF7EE]/45 pl-8.5 pr-3 text-[13px] text-stone-900 outline-none transition placeholder:text-stone-400 focus:border-[#D4B45A] focus:bg-[#FFFFFF] focus:ring-2 focus:ring-[#F2CB57]/20"
                  />
                </label>

                <label className="relative block">
                  <Truck
                    size={13}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#B8902F]"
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
                    className="h-9 w-full rounded-lg border border-[#E6DEC8] bg-[#FAF7EE]/45 pl-8.5 pr-3 text-[13px] font-medium text-stone-900 outline-none transition focus:border-[#D4B45A] focus:bg-[#FFFFFF] focus:ring-2 focus:ring-[#F2CB57]/20"
                  >
                    <option value="pickup">Retrait en boutique</option>
                    <option value="delivery">Livraison — À négocier avec le vendeur</option>
                  </select>
                </label>
              </div>

              {checkoutError && (
                <p
                  role="alert"
                  className="mt-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
                >
                  {checkoutError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting || hasMissingPrice}
                className="btn-gold-bright mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold uppercase tracking-wider focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6BE53] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-55"
              >
                <MessageCircle size={16} className="text-emerald-700" />
                <span>{isSubmitting ? 'Enregistrement…' : 'Commander sur WhatsApp'}</span>
              </button>
            </form>
          </>
        )}
      </aside>
    </div>
  )
}
