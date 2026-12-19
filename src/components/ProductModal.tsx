import {
  Check,
  CheckCircle2,
  Copy,
  FileText,
  MessageCircle,
  Minus,
  Package,
  Plus,
  Share2,
  ShoppingBag,
  X,
  XCircle,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { getProductImageUrl, isDirectVideoUrl } from '../lib/media'
import { logSupabaseError, supabase } from '../lib/supabase'
import type { Product } from '../types/product'
import { createProductOrderUrl, shareProduct } from '../lib/whatsapp'

interface ProductModalProps {
  product: Product
  onClose: () => void
  onAdd: (product: Product, quantity: number) => void
  onQuickOrder: (product: Product, quantity: number) => void
}

function validResourceUrl(...values: (string | null)[]): string | null {
  for (const value of values) {
    const trimmed = value?.trim()
    if (!trimmed) continue
    if (
      !trimmed.startsWith('http://') &&
      !trimmed.startsWith('https://') &&
      !trimmed.startsWith('/')
    ) {
      continue
    }
    try {
      const url = new URL(trimmed, window.location.origin)
      if (url.protocol === 'http:' || url.protocol === 'https:') return url.href
    } catch {
      continue
    }
  }
  return null
}

export default function ProductModal({
  product,
  onClose,
  onAdd,
  onQuickOrder,
}: ProductModalProps) {
  const [quantity, setQuantity] = useState(1)
  const [availableStock, setAvailableStock] = useState(product.stock)
  const [isMarkedInStock, setIsMarkedInStock] = useState(product.inStock)
  const [refCopyState, setRefCopyState] = useState<'idle' | 'copied' | 'error'>('idle')
  const [shareFeedback, setShareFeedback] = useState('')
  const [imageFailed, setImageFailed] = useState(false)

  useEffect(() => {
    setAvailableStock(product.stock)
    setIsMarkedInStock(product.inStock)
  }, [product.id, product.inStock, product.stock])

  const imageUrl = getProductImageUrl(product)

  useEffect(() => {
    setImageFailed(false)
  }, [imageUrl])

  useEffect(() => {
    const client = supabase
    if (!client) return

    let isMounted = true

    const refreshStock = async () => {
      const { data, error } = await client
        .from('products')
        .select('stock')
        .eq('id', product.id)
        .maybeSingle()

      if (error) {
        logSupabaseError(`actualisation du stock du produit ${product.id}`, error)
        return
      }

      if (
        isMounted &&
        typeof data?.stock === 'number' &&
        Number.isInteger(data.stock) &&
        data.stock >= 0
      ) {
        setAvailableStock(data.stock)
        setIsMarkedInStock(data.stock > 0)
      }
    }

    const channel = client
      .channel(`product-stock-${product.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'products',
          filter: `id=eq.${product.id}`,
        },
        (payload) => {
          if (!isMounted) return
          const nextStock = payload.new.stock
          if (
            typeof nextStock === 'number' &&
            Number.isInteger(nextStock) &&
            nextStock >= 0
          ) {
            setAvailableStock(nextStock)
          }
          const nextInStock = payload.new.inStock ?? payload.new.in_stock
          if (typeof nextInStock === 'boolean') {
            setIsMarkedInStock(nextInStock)
          } else if (
            typeof nextStock === 'number' &&
            Number.isInteger(nextStock) &&
            nextStock >= 0
          ) {
            setIsMarkedInStock(nextStock > 0)
          }
        },
      )
      .subscribe((status, error) => {
        if (isMounted && (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT')) {
          console.error(`La mise à jour en temps réel du stock ${product.id} a échoué.`, error)
        }
      })

    void refreshStock().catch((error: unknown) => {
      if (isMounted) {
        console.error(`Impossible d’actualiser le stock du produit ${product.id}.`, error)
      }
    })
    return () => {
      isMounted = false
      void client.removeChannel(channel).catch((error: unknown) => {
        console.error(`Impossible de fermer l’abonnement au stock ${product.id}.`, error)
      })
    }
  }, [product.id])

  useEffect(() => {
    if (availableStock > 0) {
      setQuantity((current) => Math.min(current, availableStock))
    }
  }, [availableStock])

  const datasheetUrl = validResourceUrl(product.datasheetUrl)
  const rawPdfUrl = validResourceUrl(product.pdfUrl)
  const pdfUrl = rawPdfUrl && rawPdfUrl !== datasheetUrl ? rawPdfUrl : null
  const detailItems = product.details.filter(
    (item): item is string => typeof item === 'string' && item.trim().length > 0,
  )
  const directVideoUrl = isDirectVideoUrl(product.videoUrl)
  const productVideoUrl = validResourceUrl(product.videoUrl, product.youtubeUrl)
  const categoryBadge = (product.categoryLabel || product.category || '').trim()

  const copyRef = async () => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API indisponible')
      }
      await navigator.clipboard.writeText(product.ref)
      setRefCopyState('copied')
    } catch (error) {
      console.error(`Impossible de copier la référence ${product.id}.`, error)
      setRefCopyState('error')
    }
  }

  const handleShare = async () => {
    try {
      const result = await shareProduct(product)
      setShareFeedback(
        result === 'copied'
          ? 'Lien copié'
          : result === 'shared'
            ? 'Produit partagé'
            : '',
      )
    } catch (error) {
      console.error(`Impossible de partager le produit ${product.id}.`, error)
      setShareFeedback('Partage indisponible')
    }
  }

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

  const isInStock = isMarkedInStock && availableStock > 0

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-dialog-title"
        className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl"
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4 sm:px-7">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {categoryBadge && (
                <span className="inline-flex items-center rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
                  {categoryBadge}
                </span>
              )}
              {product.ref && (
                <button
                  type="button"
                  onClick={copyRef}
                  aria-label={`Copier la référence ${product.ref}`}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 transition-colors hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700"
                >
                  <span>SKU</span>
                  <span className="font-mono font-semibold tabular-nums">{product.ref}</span>
                  {refCopyState === 'copied' ? <Check size={12} /> : <Copy size={12} />}
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleShare()}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600 transition-colors hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700"
              >
                <Share2 size={12} />
                Partager
              </button>
              {(refCopyState !== 'idle' || shareFeedback) && (
                <span aria-live="polite" className="text-[11px] font-medium text-sky-700">
                  {refCopyState === 'copied'
                    ? 'Réf. copiée'
                    : refCopyState === 'error'
                      ? 'Copie impossible'
                      : shareFeedback}
                </span>
              )}
            </div>
            <h2
              id="product-dialog-title"
              className="mt-2 text-lg font-bold leading-snug text-slate-900 sm:text-xl"
            >
              {product.name}
            </h2>
            {product.brand && (
              <p className="mt-0.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                {product.brand}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            aria-label="Fermer les détails du produit"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid gap-6 p-5 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] sm:p-7">
          <div className="space-y-4">
            <div className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-4">
              {imageUrl && !imageFailed ? (
                <img
                  src={imageUrl}
                  alt={product.name}
                  loading="eager"
                  decoding="sync"
                  referrerPolicy="no-referrer"
                  onError={() => setImageFailed(true)}
                  className="h-auto max-h-full w-auto max-w-full select-none object-contain"
                />
              ) : (
                <span className="flex flex-col items-center justify-center gap-2 text-slate-400">
                  <Package size={32} strokeWidth={1.5} />
                  <span className="text-xs font-medium text-slate-500">
                    Visuel non disponible
                  </span>
                </span>
              )}
            </div>

            {directVideoUrl ? (
              <video
                src={directVideoUrl}
                poster={imageUrl || undefined}
                controls
                muted
                playsInline
                preload="metadata"
                className="w-full rounded-xl border border-slate-200 bg-white"
              />
            ) : (
              productVideoUrl && (
                <a
                  href={productVideoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex text-sm font-semibold text-sky-700 underline underline-offset-4 hover:text-sky-800"
                >
                  Voir la vidéo du produit
                </a>
              )
            )}

            {(datasheetUrl || pdfUrl) && (
              <div className="flex flex-wrap gap-2">
                {datasheetUrl && (
                  <a
                    href={datasheetUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 transition-colors hover:border-sky-500 hover:bg-sky-50 hover:text-sky-700"
                  >
                    <FileText size={14} />
                    Fiche technique
                  </a>
                )}
                {pdfUrl && (
                  <a
                    href={pdfUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 transition-colors hover:border-sky-500 hover:bg-sky-50 hover:text-sky-700"
                  >
                    <FileText size={14} />
                    Document PDF
                  </a>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                {product.price > 0 ? (
                  <div>
                    <p className="text-2xl font-bold tracking-tight tabular-nums text-slate-900">
                      {product.price.toLocaleString('fr-FR')}{' '}
                      <span className="text-sm font-semibold text-slate-500">FCFA</span>
                    </p>
                    {product.oldPrice !== null && product.oldPrice > product.price && (
                      <p className="mt-0.5 text-sm font-medium tabular-nums text-slate-400 line-through">
                        {product.oldPrice.toLocaleString('fr-FR')} FCFA
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-base font-semibold text-slate-700">Prix sur demande</p>
                )}

                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums ${
                    isInStock ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                >
                  {isInStock ? (
                    <>
                      <CheckCircle2 size={15} />
                      En stock ({availableStock})
                    </>
                  ) : (
                    <>
                      <XCircle size={15} />
                      Rupture de stock
                    </>
                  )}
                </span>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <div className="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white">
                  <button
                    type="button"
                    disabled={!isInStock || quantity <= 1}
                    onClick={() => setQuantity((current) => Math.max(1, current - 1))}
                    className="flex size-10 items-center justify-center text-slate-700 hover:text-sky-700 disabled:text-slate-300"
                    aria-label="Diminuer la quantité"
                  >
                    <Minus size={15} />
                  </button>
                  <span className="min-w-8 text-center text-sm font-semibold tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    disabled={!isInStock || quantity >= availableStock}
                    onClick={() => setQuantity((current) => Math.min(availableStock, current + 1))}
                    className="flex size-10 items-center justify-center text-slate-700 hover:text-sky-700 disabled:text-slate-300"
                    aria-label="Augmenter la quantité"
                  >
                    <Plus size={15} />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!isInStock}
                  onClick={() => {
                    onAdd({ ...product, stock: availableStock }, quantity)
                    onClose()
                  }}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-900 transition-[border-color,color,background-color,transform] duration-150 hover:border-sky-500 hover:bg-sky-50 hover:text-sky-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
                >
                  <ShoppingBag size={15} />
                  Ajouter au panier
                </button>
              </div>

              <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                <a
                  href={isInStock ? createProductOrderUrl(product) : 'https://wa.me/22650656417'}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-emerald-700 active:scale-[0.98]"
                >
                  <MessageCircle size={16} />
                  WhatsApp direct
                </a>
                <button
                  type="button"
                  disabled={!isInStock}
                  onClick={() => onQuickOrder({ ...product, stock: availableStock }, quantity)}
                  className="inline-flex h-11 items-center justify-center rounded-lg bg-sky-600 px-4 text-sm font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-sky-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Commander
                </button>
              </div>
            </div>

            {product.description && (
              <div>
                <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Description
                </h3>
                <p className="text-sm leading-relaxed text-slate-700">{product.description}</p>
              </div>
            )}

            {detailItems.length > 0 && (
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Détails
                </h3>
                <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
                  {detailItems.map((detail, index) => (
                    <li key={`${detail}-${index}`}>{detail}</li>
                  ))}
                </ul>
              </div>
            )}

            {product.specs.length > 0 && (
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Caractéristiques techniques
                </h3>
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <table className="w-full table-fixed border-collapse text-sm">
                    <tbody>
                      {product.specs.map((spec, index) => (
                        <tr
                          key={`${spec.key}-${index}`}
                          className={index % 2 === 0 ? 'bg-slate-50' : 'bg-white'}
                        >
                          <th
                            scope="row"
                            className="w-[42%] break-words border-b border-r border-slate-200 px-3 py-2.5 text-left align-top font-semibold text-slate-800"
                          >
                            {spec.key}
                          </th>
                          <td className="break-words border-b border-slate-200 px-3 py-2.5 align-top tabular-nums text-slate-700">
                            {spec.value}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
