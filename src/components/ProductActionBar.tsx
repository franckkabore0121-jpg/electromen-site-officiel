import { MessageCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createProductOrderUrl } from '../lib/whatsapp'
import type { Product } from '../types/product'
import CartPlusIcon from './CartPlusIcon'

interface ProductActionBarProps {
  product: Product
  onAdd: (product: Product, quantity?: number) => void
  quantity?: number
  whatsappNumber?: string
  whatsappLabel?: string
  size?: 'sm' | 'md' | 'lg'
  fullWidth?: boolean
  stopPropagation?: boolean
  className?: string
}

export default function ProductActionBar({
  product,
  onAdd,
  quantity = 1,
  whatsappNumber,
  whatsappLabel = 'Acheter',
  size = 'sm',
  fullWidth = true,
  stopPropagation = false,
  className = '',
}: ProductActionBarProps) {
  const [addedFeedback, setAddedFeedback] = useState(false)
  const isAvailable = product.inStock && product.stock > 0

  useEffect(() => {
    if (!addedFeedback) return
    const timer = window.setTimeout(() => setAddedFeedback(false), 1400)
    return () => window.clearTimeout(timer)
  }, [addedFeedback])

  const defaultOrderUrl = createProductOrderUrl(product)
  const whatsappUrl = whatsappNumber
    ? `https://wa.me/${whatsappNumber.replace(/\D/g, '')}?text=${encodeURIComponent(
        [
          `Bonjour ELECTRO-MEN, je souhaite commander :`,
          ...(product.ref ? [`Référence : ${product.ref}`] : []),
          `Produit : ${product.name}`,
          `Quantité : ${quantity}`,
          ...(product.price > 0
            ? [
                `Prix unitaire : ${product.price.toLocaleString('fr-FR')} FCFA`,
                `Total : ${(product.price * quantity).toLocaleString('fr-FR')} FCFA`,
              ]
            : []),
        ].join('\n'),
      )}`
    : isAvailable
      ? defaultOrderUrl
      : `https://wa.me/22650656417?text=${encodeURIComponent(
          `Bonjour ELECTRO-MEN, je souhaite commander sur demande : ${product.name}${product.ref ? ` (${product.ref})` : ''}`,
        )}`

  const heightClass = size === 'lg' ? 'h-11' : size === 'md' ? 'h-10' : 'h-9'
  const cartSizeClass = size === 'lg' ? 'size-11' : size === 'md' ? 'size-10' : 'size-9'
  const iconSize = size === 'lg' ? 17 : size === 'md' ? 16 : 15
  const textClass =
    size === 'lg'
      ? 'text-[13.5px]'
      : size === 'md'
        ? 'text-[12.5px]'
        : 'text-[12px]'

  const handleAddClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (stopPropagation) {
      event.preventDefault()
      event.stopPropagation()
    }
    if (!isAvailable) return
    onAdd(product, quantity)
    setAddedFeedback(true)
  }

  const handleWhatsAppClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (stopPropagation) {
      event.stopPropagation()
    }
  }

  return (
    <div className={`flex items-center gap-1.5 ${fullWidth ? 'w-full' : ''} ${className}`}>
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={handleWhatsAppClick}
        aria-label={`Acheter ${product.name}`}
        className={`btn-wa-priority inline-flex ${heightClass} ${
          fullWidth ? 'min-w-0 flex-1' : 'shrink-0'
        } items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 font-semibold tracking-[-0.01em] ${textClass}`}
      >
        <MessageCircle size={iconSize} strokeWidth={2.1} className="shrink-0" />
        <span>{whatsappLabel}</span>
      </a>

      <button
        type="button"
        disabled={!isAvailable}
        onClick={handleAddClick}
        aria-label={
          addedFeedback
            ? `${product.name} ajouté au panier`
            : `Ajouter ${product.name} au panier`
        }
        title={
          !isAvailable
            ? 'Indisponible'
            : addedFeedback
              ? 'Ajouté au panier'
              : 'Ajouter au panier'
        }
        className={`inline-flex ${cartSizeClass} shrink-0 items-center justify-center rounded-[10px] ${
          addedFeedback ? 'btn-gold-bright' : 'btn-gold-compact'
        }`}
      >
        <CartPlusIcon added={addedFeedback} size={iconSize - 1} />
      </button>
    </div>
  )
}
