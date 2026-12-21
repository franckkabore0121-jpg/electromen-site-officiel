import type { Product } from '../types/product'

const whatsappNumber = '22650656417'

export function createProductOrderUrl(product: Product): string {
  const message = [
    'Bonjour ELECTRO-MEN, je souhaite commander :',
    ...(product.ref ? [`Référence : ${product.ref}`] : []),
    `Produit : ${product.name}`,
    'Quantité : 1',
    ...(product.price > 0
      ? [
          `Prix unitaire : ${product.price.toLocaleString('fr-FR')} FCFA`,
          `Total : ${product.price.toLocaleString('fr-FR')} FCFA`,
        ]
      : []),
  ].join('\n')

  return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`
}

export function createProductShareUrl(product: Product): string {
  const url = new URL(window.location.pathname, window.location.origin)
  url.searchParams.set('product', product.ref || product.id)
  url.hash = 'accueil'
  return url.toString()
}

export async function shareProduct(
  product: Product,
): Promise<'shared' | 'copied' | 'cancelled'> {
  const url = createProductShareUrl(product)
  const shareData = {
    title: product.name,
    text:
      product.price > 0
        ? `${product.name} · ${product.price.toLocaleString('fr-FR')} FCFA`
        : product.name,
    url,
  }

  if (navigator.share) {
    try {
      await navigator.share(shareData)
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
      console.error('Le partage natif du produit a échoué.', error)
    }
  }

  if (!navigator.clipboard?.writeText) {
    throw new Error('Le partage et la copie du lien ne sont pas disponibles sur cet appareil.')
  }

  await navigator.clipboard.writeText(url)
  return 'copied'
}
