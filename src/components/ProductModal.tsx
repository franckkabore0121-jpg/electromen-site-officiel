import { Check, Copy, ImageOff, Minus, Plus, Share2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { logSupabaseError, supabase } from '../lib/supabase'
import type { Product } from '../types/product'
import { shareProduct } from '../lib/whatsapp'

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
  const productVideoUrl = validResourceUrl(product.videoUrl, product.youtubeUrl)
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
  const stockStatusLabel =
    product.stockStatus === 'in_stock'
      ? 'En stock'
      : product.stockStatus === 'out_of_stock'
        ? 'Rupture'
        : product.stockStatus

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-neutral-950/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-dialog-title"
        className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-2xl border border-gold-200 bg-white shadow-2xl sm:rounded-2xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gold-200 bg-white px-5 py-4 sm:px-7">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-neutral-800">
              Détails du produit
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              {product.ref && (
                <>
                  <button
                    type="button"
                    onClick={copyRef}
                    aria-label={`Copier la référence ${product.ref}`}
                    className="inline-flex items-center gap-2 rounded-md border border-gold-200 bg-gold-50 px-2.5 py-1 text-xs font-bold text-gold-800 transition hover:bg-gold-100"
                  >
                    <span>Réf.</span>
                    <span className="font-mono">{product.ref}</span>
                    {refCopyState === 'copied' ? <Check size={14} /> : <Copy size={14} />}
                  </button>
                  <span className="text-xs text-neutral-800" aria-live="polite">
                    {refCopyState === 'copied'
                      ? 'Copié'
                      : refCopyState === 'error'
                        ? 'Copie impossible'
                        : ''}
                  </span>
                </>
              )}
              <button
                type="button"
                onClick={() => void handleShare()}
                className="inline-flex items-center gap-1.5 rounded-md border border-gold-200 px-2.5 py-1 text-xs font-semibold text-gold-800 transition hover:border-gold-400 hover:bg-gold-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-bright focus-visible:ring-offset-2"
              >
                <Share2 size={14} />
                Partager
              </button>
              <span aria-live="polite" className="text-xs text-slate-500">
                {shareFeedback}
              </span>
            </div>
            <h2 id="product-dialog-title" className="mt-1 pr-3 text-lg font-bold text-neutral-950">
              {product.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-neutral-800 hover:bg-off-white hover:text-neutral-950"
            aria-label="Fermer les détails du produit"
          >
            <X size={20} />
          </button>
        </div>

        <div className="grid gap-6 p-5 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] sm:p-7">
          <div>
            {product.hasRealPhoto && product.image && (
              <div className="product-image-stage overflow-hidden rounded-xl border border-gold-100">
                {imageFailed ? (
                  <span className="flex aspect-[4/3] flex-col items-center justify-center gap-2 text-slate-400">
                    <ImageOff size={28} strokeWidth={1.5} />
                    <span className="text-xs">Image indisponible</span>
                  </span>
                ) : (
                  <img
                    src={product.image}
                    alt=""
                    onError={() => setImageFailed(true)}
                    className="aspect-[4/3] w-full object-contain p-5 sm:p-7"
                  />
                )}
              </div>
            )}
            {(product.brand || product.categoryLabel) && (
              <div className="mt-4 flex items-center justify-between gap-3">
                {product.brand && (
                  <span className="text-sm font-medium text-neutral-800">{product.brand}</span>
                )}
                {product.categoryLabel && (
                  <span className="rounded-full border border-gold-500/40 bg-gold-50 px-3 py-1 text-xs font-semibold text-gold-800">
                    {product.categoryLabel}
                  </span>
                )}
              </div>
            )}
            {product.description && (
              <p className="mt-3 text-sm leading-relaxed text-neutral-800">{product.description}</p>
            )}
            {product.price > 0 && (
              <p className="mt-5 text-2xl font-bold text-neutral-950">
                {product.price.toLocaleString('fr-FR')}{' '}
                <span className="text-sm font-semibold text-neutral-800">FCFA</span>
                {product.oldPrice !== null && product.oldPrice > product.price && (
                  <span className="ml-2 text-base font-medium text-slate-400 line-through">
                    {product.oldPrice.toLocaleString('fr-FR')} FCFA
                  </span>
                )}
              </p>
            )}
            {product.stockStatus && (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                {stockStatusLabel}
              </p>
            )}
            {(datasheetUrl || pdfUrl) && (
              <div className="mt-4 flex flex-wrap gap-2">
                {datasheetUrl && (
                  <a
                    href={datasheetUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex rounded-lg border border-gold-500 px-4 py-2 text-sm font-semibold text-gold-800 transition hover:bg-gold-50"
                  >
                    Fiche technique
                  </a>
                )}
                {pdfUrl && (
                  <a
                    href={pdfUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex rounded-lg border border-gold-500 px-4 py-2 text-sm font-semibold text-gold-800 transition hover:bg-gold-50"
                  >
                    Document PDF
                  </a>
                )}
              </div>
            )}
            {productVideoUrl && (
              <a
                href={productVideoUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-3 block text-sm font-semibold text-gold-800 underline"
              >
                Vidéo du produit
              </a>
            )}
          </div>

          <div>
            {detailItems.length > 0 && (
              <div className="mb-5">
                <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-neutral-800">
                  Détails
                </h3>
                <ul className="list-disc space-y-1.5 pl-5 text-sm text-neutral-800">
                  {detailItems.map((detail, index) => (
                    <li key={`${detail}-${index}`}>{detail}</li>
                  ))}
                </ul>
              </div>
            )}
            {product.specs.length > 0 && (
              <>
                <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-neutral-800">
                  Caractéristiques techniques
                </h3>
                <div className="overflow-hidden rounded-lg border border-gold-200">
                  <table className="w-full table-fixed border-collapse text-sm">
                    <tbody>
                      {product.specs.map((spec, index) => (
                        <tr
                          key={`${spec.key}-${index}`}
                          className={index % 2 === 0 ? 'bg-off-white' : 'bg-white'}
                        >
                          <th
                            scope="row"
                            className="w-[40%] break-words border-b border-r border-gold-100 px-3 py-3 text-left align-top font-semibold text-neutral-800"
                          >
                            {spec.key}
                          </th>
                          <td className="break-words border-b border-gold-100 px-3 py-3 align-top text-neutral-800">
                            {spec.value}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <div className="inline-flex h-10 items-center rounded-lg border border-neutral-800/15">
                <button
                  type="button"
                  disabled={!isInStock || quantity <= 1}
                  onClick={() => setQuantity((current) => Math.max(1, current - 1))}
                  className="flex size-10 items-center justify-center text-neutral-800 hover:text-gold-600 disabled:text-neutral-800/40"
                  aria-label="Diminuer la quantité"
                >
                  <Minus size={16} />
                </button>
                <span className="min-w-8 text-center text-sm font-semibold">{quantity}</span>
                <button
                  type="button"
                  disabled={!isInStock || quantity >= availableStock}
                  onClick={() => setQuantity((current) => Math.min(availableStock, current + 1))}
                  className="flex size-10 items-center justify-center text-neutral-800 hover:text-gold-600 disabled:text-neutral-800/40"
                  aria-label="Augmenter la quantité"
                >
                  <Plus size={16} />
                </button>
              </div>
              <button
                type="button"
                disabled={!isInStock}
                onClick={() => {
                  onAdd({ ...product, stock: availableStock }, quantity)
                  onClose()
                }}
                className="h-10 flex-1 rounded-lg bg-gold-500 px-4 text-sm font-semibold text-obsidian transition hover:bg-gold-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-bright focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-off-white disabled:text-neutral-800/50"
              >
                Panier
              </button>
              <button
                type="button"
                disabled={!isInStock}
                onClick={() => onQuickOrder({ ...product, stock: availableStock }, quantity)}
                className="h-10 w-full rounded-lg border border-gold-500 px-4 text-sm font-semibold text-gold-800 transition hover:border-gold-bright hover:bg-gold-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-bright focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Commander
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
