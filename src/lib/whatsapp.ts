import type { Product } from '../types/product'

const whatsappNumber = '22650656417'

export function createProductOrderUrl(product: Product): string {
  const message = [
    'Bonjour ELECTRO-MEN, je souhaite commander :',
    `Référence : ${product.sku}`,
    `Produit : ${product.name}`,
    'Quantité : 1',
    `Prix unitaire : ${product.price.toLocaleString('fr-FR')} FCFA`,
    `Total : ${product.price.toLocaleString('fr-FR')} FCFA`,
  ].join('\n')

  return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`
}
