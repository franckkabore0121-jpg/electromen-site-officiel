import {
  ArrowLeft,
  ArrowRight,
  MapPin,
  MessageCircle,
  Minus,
  Package,
  Phone,
  Plus,
  ShoppingBag,
  Store,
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

type CheckoutStep = 'bag' | 'details'

export default function CartDrawer({
  items,
  onClose,
  onCheckout,
  onQuantityChange,
  onRemove,
}: CartDrawerProps) {
  const prefersReducedMotion = usePrefersReducedMotion()
  const [step, setStep] = useState<CheckoutStep>('bag')
  const [customer, setCustomer] = useState<OrderCustomer>({
    customer_name: '',
    customer_phone: '',
    city: '',
    delivery_mode: 'delivery',
  })
  const [isClosing, setIsClosing] = useState(false)
  const [removingIds, setRemovingIds] = useState<Record<string, boolean>>({})
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')
  const closeTimerRef = useRef<number | undefined>(undefined)
  const removeTimersRef = useRef<Record<string, number>>({})

  useEffect(() => {
    if (items.length === 0 && step === 'details') {
      setStep('bag')
    }
  }, [items.length, step])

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
      Object.values(removeTimersRef.current).forEach((id) => window.clearTimeout(id))
      removeTimersRef.current = {}
    }
  }, [handleRequestClose])

  const triggerRemove = (productId: string) => {
    if (removeTimersRef.current[productId] !== undefined) return
    if (prefersReducedMotion) {
      onRemove(productId)
      return
    }
    setRemovingIds((prev) => ({ ...prev, [productId]: true }))
    removeTimersRef.current[productId] = window.setTimeout(() => {
      delete removeTimersRef.current[productId]
      onRemove(productId)
      setRemovingIds((prev) => {
        const next = { ...prev }
        delete next[productId]
        return next
      })
    }, 170)
  }

  const totalCount = items.reduce((count, item) => count + item.quantity, 0)
  const subtotal = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0)
  const hasMissingPrice = items.some(({ product }) => product.price <= 0)

  const handleSubmitOrder = async (event: React.FormEvent<HTMLFormElement>) => {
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
        `Quartier / adresse (Ouagadougou) : ${customer.city.trim()}`,
        `Mode : ${customer.delivery_mode === 'pickup' ? 'Retrait en boutique' : 'Livraison — À négocier avec le vendeur'}`,
        'Récapitulatif :',
        ...items.map(({ product, quantity }) => {
          const country = resolveCountryInfo(product.countryCode)
          return [
            product.ref ? `${product.ref} | ` : '',
            `${product.name}${country ? ` (${country.code})` : ''} | Qté : ${quantity}`,
            product.price > 0
              ? ` | ${(product.price * quantity).toLocaleString('fr-FR')} FCFA`
              : '',
          ].join('')
        }),
        ...(subtotal > 0 ? [`TOTAL : ${subtotal.toLocaleString('fr-FR')} FCFA`] : []),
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
      className={`fixed inset-0 z-50 flex justify-end bg-stone-900/18 backdrop-blur-[2px] ${
        isClosing ? 'cart-backdrop-out' : 'cart-backdrop-in'
      }`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) handleRequestClose()
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-drawer-title"
        className={`flex h-full w-full max-w-[440px] flex-col border-l border-[#EAE7DF] bg-white shadow-[-24px_0_60px_-28px_rgba(28,25,23,0.18)] ${
          isClosing ? 'cart-panel-out' : 'cart-panel-in'
        }`}
      >
        {/* Top bar */}
        <header className="shrink-0 border-b border-[#F0EDE6] px-6 py-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <h2
                id="cart-drawer-title"
                className="text-[16px] font-semibold tracking-tight text-[#1C1917]"
              >
                {step === 'bag' ? 'Mon panier' : 'Finaliser la commande'}
              </h2>
              {totalCount > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-[#E6DFCE] bg-[#FCFAF3] px-1.5 font-mono text-[11px] font-semibold tabular-nums text-[#7A6126]">
                  {totalCount}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleRequestClose}
              aria-label="Fermer le panier"
              className="btn-gold-outline inline-flex size-8 items-center justify-center rounded-[9px]"
            >
              <X size={15} />
            </button>
          </div>

          {items.length > 0 && (
            <div className="mt-3.5 grid grid-cols-2 gap-2" aria-label="Étapes de commande">
              <button
                type="button"
                onClick={() => setStep('bag')}
                className={`flex items-center gap-2 border-b-2 pb-2 text-left text-xs font-medium transition-colors ${
                  step === 'bag'
                    ? 'border-[#C5A049] text-[#1C1917]'
                    : 'border-transparent text-stone-400 hover:text-stone-700'
                }`}
              >
                <span className="font-mono text-[10px]">01</span>
                <span>Sélection</span>
              </button>
              <button
                type="button"
                disabled={hasMissingPrice}
                onClick={() => setStep('details')}
                className={`flex items-center gap-2 border-b-2 pb-2 text-left text-xs font-medium transition-colors disabled:opacity-45 ${
                  step === 'details'
                    ? 'border-[#C5A049] text-[#1C1917]'
                    : 'border-transparent text-stone-400 hover:text-stone-700'
                }`}
              >
                <span className="font-mono text-[10px]">02</span>
                <span>Livraison &amp; WhatsApp</span>
              </button>
            </div>
          )}
        </header>

        {/* Empty state */}
        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
            <span className="flex size-16 items-center justify-center rounded-2xl border border-[#EAE7DF] bg-[#FCFCFB] text-[#B8923A]">
              <ShoppingBag size={24} strokeWidth={1.45} />
            </span>
            <h3 className="mt-5 text-[15px] font-semibold text-[#1C1917]">
              Votre panier est vide
            </h3>
            <p className="mt-1.5 max-w-[260px] text-xs leading-relaxed text-stone-500">
              Explorez nos boutiques pour sélectionner vos équipements et préparer votre commande.
            </p>
            <button
              type="button"
              onClick={handleRequestClose}
              className="btn-gold-bright mt-6 inline-flex h-10 items-center justify-center rounded-[10px] px-5 text-xs font-semibold"
            >
              Découvrir le catalogue
            </button>
          </div>
        ) : step === 'bag' ? (
          /* Step 1: Spacious pure-white item review */
          <>
            <div className="flex-1 divide-y divide-[#F0EDE6] overflow-y-auto px-6">
              {items.map(({ product, quantity }) => {
                const imageUrl = getProductImageUrl(product)
                const showImage = Boolean(imageUrl && !failedImages[product.id])
                const isRemoving = Boolean(removingIds[product.id])
                const country = resolveCountryInfo(product.countryCode)
                const lineTotal = product.price * quantity

                return (
                  <article
                    key={product.id}
                    className={`flex gap-4 py-5 transition-[opacity,transform] duration-150 ${
                      isRemoving ? 'pointer-events-none translate-x-4 opacity-0' : ''
                    }`}
                  >
                    <div className="flex size-[72px] shrink-0 items-center justify-center rounded-[12px] border border-[#EAE7DF] bg-white p-1.5">
                      {showImage ? (
                        <img
                          src={imageUrl}
                          alt={product.name}
                          width={64}
                          height={64}
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [product.id]: true }))
                          }
                          className="max-h-full max-w-full select-none object-contain"
                        />
                      ) : (
                        <Package size={19} strokeWidth={1.5} className="text-[#B8923A]" />
                      )}
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="line-clamp-2 text-[13.5px] font-medium leading-snug text-[#1C1917]">
                            {product.name}
                          </h3>
                          {(country || product.ref) && (
                            <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-stone-400">
                              {country && (
                                <span
                                  className="inline-flex items-center gap-1 text-stone-500"
                                  title={country.name}
                                >
                                  <span aria-hidden="true">{country.flag}</span>
                                  <span>{country.code}</span>
                                </span>
                              )}
                              {product.ref && (
                                <span className="font-mono text-[10px] uppercase tracking-wide">
                                  {product.ref}
                                </span>
                              )}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => triggerRemove(product.id)}
                          aria-label={`Supprimer ${product.name}`}
                          className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-stone-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 size={14} strokeWidth={1.7} />
                        </button>
                      </div>

                      <div className="mt-3.5 flex items-center justify-between gap-3">
                        <div className="inline-flex h-8 items-center rounded-[9px] border border-[#E5E2D9] bg-white">
                          <button
                            type="button"
                            disabled={quantity <= 1}
                            onClick={() => onQuantityChange(product.id, quantity - 1)}
                            aria-label={`Diminuer la quantité de ${product.name}`}
                            className="inline-flex size-8 items-center justify-center text-stone-600 transition-colors hover:text-[#1C1917] disabled:opacity-30"
                          >
                            <Minus size={12} />
                          </button>
                          <span className="min-w-7 border-x border-[#F0EDE6] text-center font-mono text-xs font-semibold tabular-nums text-[#1C1917]">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            disabled={product.stock > 0 && quantity >= product.stock}
                            onClick={() => onQuantityChange(product.id, quantity + 1)}
                            aria-label={`Augmenter la quantité de ${product.name}`}
                            className="inline-flex size-8 items-center justify-center text-stone-600 transition-colors hover:text-[#1C1917] disabled:opacity-30"
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                        {product.stock > 0 && quantity >= product.stock && (
                          <span className="text-[10px] font-medium text-amber-700">
                            Max ({product.stock})
                          </span>
                        )}

                        {product.price > 0 && (
                          <div className="text-right">
                            <p className="font-mono text-[13.5px] font-semibold tabular-nums text-[#1C1917]">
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

            <footer className="shrink-0 border-t border-[#EAE7DF] bg-[#FCFCFB] px-6 py-5">
              {!hasMissingPrice && subtotal > 0 ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-stone-500">
                    <span>Sous-total ({totalCount} article{totalCount > 1 ? 's' : ''})</span>
                    <span className="font-mono tabular-nums text-stone-700">
                      {subtotal.toLocaleString('fr-FR')} FCFA
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-stone-500">
                    <span>Livraison</span>
                    <span>À convenir avec le vendeur</span>
                  </div>
                  <div className="flex items-baseline justify-between border-t border-[#EAE7DF] pt-2.5">
                    <span className="text-xs font-semibold uppercase tracking-wider text-stone-600">
                      Total estimé
                    </span>
                    <span className="font-mono text-lg font-bold tabular-nums text-[#1C1917]">
                      {subtotal.toLocaleString('fr-FR')} FCFA
                    </span>
                  </div>
                </div>
              ) : (
                <p className="rounded-[10px] border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Un prix doit être renseigné pour chaque produit avant de commander.
                </p>
              )}

              <button
                type="button"
                disabled={hasMissingPrice}
                onClick={() => setStep('details')}
                className="btn-gold-bright mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-[10px] text-xs font-semibold tracking-wide disabled:opacity-50"
              >
                <span>Finaliser la commande</span>
                <ArrowRight size={15} />
              </button>
            </footer>
          </>
        ) : (
          /* Step 2: Clean express checkout form */
          <form onSubmit={handleSubmitOrder} className="flex flex-1 flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto px-6 py-5">
              <button
                type="button"
                onClick={() => setStep('bag')}
                className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 transition-colors hover:text-[#1C1917]"
              >
                <ArrowLeft size={13} />
                Modifier ma sélection ({totalCount})
              </button>

              <div className="mb-5 flex items-center justify-between rounded-[12px] border border-[#EAE7DF] bg-[#FCFCFB] px-4 py-3">
                <span className="text-xs text-stone-500">Total de la commande</span>
                <span className="font-mono text-[15px] font-bold tabular-nums text-[#1C1917]">
                  {subtotal.toLocaleString('fr-FR')} FCFA
                </span>
              </div>

              <div className="space-y-3.5">
                <div>
                  <label className="mb-1.5 block text-[11.5px] font-medium text-stone-700">
                    Nom complet
                  </label>
                  <div className="relative">
                    <User
                      size={14}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
                    />
                    <input
                      required
                      minLength={2}
                      maxLength={120}
                      value={customer.customer_name}
                      onChange={(e) =>
                        setCustomer({ ...customer, customer_name: e.target.value })
                      }
                      placeholder="Ex. : Ibrahim Ouédraogo"
                      autoComplete="name"
                      className="h-10 w-full rounded-[10px] border border-[#E5E2D9] bg-white pl-9 pr-3 text-sm text-[#1C1917] outline-none transition placeholder:text-stone-400 focus:border-[#C5A049] focus:ring-2 focus:ring-[#EEDBA4]/40"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[11.5px] font-medium text-stone-700">
                    Téléphone
                  </label>
                  <div className="relative">
                    <Phone
                      size={14}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
                    />
                    <input
                      required
                      minLength={6}
                      maxLength={32}
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={customer.customer_phone}
                      onChange={(e) =>
                        setCustomer({ ...customer, customer_phone: e.target.value })
                      }
                      placeholder="Ex. : +226 70 00 00 00"
                      className="h-10 w-full rounded-[10px] border border-[#E5E2D9] bg-white pl-9 pr-3 text-sm text-[#1C1917] outline-none transition placeholder:text-stone-400 focus:border-[#C5A049] focus:ring-2 focus:ring-[#EEDBA4]/40"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[11.5px] font-medium text-stone-700">
                    Quartier / adresse à Ouagadougou
                  </label>
                  <div className="relative">
                    <MapPin
                      size={14}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
                    />
                    <input
                      required
                      minLength={2}
                      maxLength={120}
                      value={customer.city}
                      onChange={(e) => setCustomer({ ...customer, city: e.target.value })}
                      placeholder="Ex. : Ouaga 2000, Patte d’Oie…"
                      autoComplete="street-address"
                      className="h-10 w-full rounded-[10px] border border-[#E5E2D9] bg-white pl-9 pr-3 text-sm text-[#1C1917] outline-none transition placeholder:text-stone-400 focus:border-[#C5A049] focus:ring-2 focus:ring-[#EEDBA4]/40"
                    />
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-[11.5px] font-medium text-stone-700">
                    Mode de réception
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setCustomer({ ...customer, delivery_mode: 'delivery' })}
                      className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-[10px] border text-xs font-medium transition-colors ${
                        customer.delivery_mode === 'delivery'
                          ? 'border-[#C5A049] bg-[#FBF6E6] text-[#1C1917]'
                          : 'border-[#E5E2D9] bg-white text-stone-600 hover:bg-[#FCFCFB]'
                      }`}
                    >
                      <Truck size={14} />
                      <span>Livraison</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomer({ ...customer, delivery_mode: 'pickup' })}
                      className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-[10px] border text-xs font-medium transition-colors ${
                        customer.delivery_mode === 'pickup'
                          ? 'border-[#C5A049] bg-[#FBF6E6] text-[#1C1917]'
                          : 'border-[#E5E2D9] bg-white text-stone-600 hover:bg-[#FCFCFB]'
                      }`}
                    >
                      <Store size={14} />
                      <span>Retrait</span>
                    </button>
                  </div>
                </div>
              </div>

              {checkoutError && (
                <p
                  role="alert"
                  className="mt-4 rounded-[10px] border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
                >
                  {checkoutError}
                </p>
              )}
            </div>

            <footer className="shrink-0 border-t border-[#EAE7DF] bg-[#FCFCFB] px-6 py-5">
              <button
                type="submit"
                disabled={isSubmitting || hasMissingPrice}
                className="btn-gold-bright flex h-11 w-full items-center justify-center gap-2 rounded-[10px] text-xs font-semibold tracking-wide disabled:opacity-55"
              >
                <MessageCircle size={16} />
                <span>
                  {isSubmitting ? 'Enregistrement…' : 'Valider et commander sur WhatsApp'}
                </span>
              </button>
              <p className="mt-2.5 text-center text-[11px] text-stone-400">
                La commande est enregistrée avant l’ouverture de WhatsApp.
              </p>
            </footer>
          </form>
        )}
      </aside>
    </div>
  )
}
