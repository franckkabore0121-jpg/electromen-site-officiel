import type { Product } from '../types/product'

const blockedSchemesPattern = /^(blob:|data:|javascript:|vbscript:|file:)/i
const localHostPattern = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|::1|\[::1\])(\b|$)/i

function isValidRemoteMediaUrl(value: string | null | undefined): string | null {
  const trimmed = value?.trim()
  if (!trimmed) return null
  if (blockedSchemesPattern.test(trimmed)) return null
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    return null
  }

  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    if (localHostPattern.test(parsed.hostname) || parsed.hostname.endsWith('.local')) {
      return null
    }
    return parsed.href
  } catch {
    return null
  }
}

function appendUploadsVersion(url: string, updatedAt?: string | null): string {
  const version = updatedAt?.trim()
  if (!version || !url.includes('/uploads/')) return url
  const separator = url.includes('?') ? '&' : '?'
  return `${url}${separator}v=${encodeURIComponent(version)}`
}

export function getProductImageUrl(
  product: Pick<Product, 'image' | 'images'> & {
    image_url?: string | null
    hasRealPhoto?: boolean
    updatedAt?: string | null
  },
): string {
  if (product.hasRealPhoto === false) return ''
  const candidates = [
    product.image,
    product.image_url,
    Array.isArray(product.images) ? product.images[0] : null,
  ]
  for (const candidate of candidates) {
    const valid = isValidRemoteMediaUrl(candidate)
    if (valid) return appendUploadsVersion(valid, product.updatedAt)
  }
  return ''
}

export function pickFeaturedProduct(products: Product[]): Product | null {
  if (products.length === 0) return null

  return (
    products.find((product) => product.isPremium) ??
    products.find((product) => product.isFlashSale) ??
    products.find((product) => product.isNew || product.isNewArrival) ??
    products.find((product) => product.isPromo) ??
    products.find((product) => product.isFeaturedOnHome) ??
    products[0]
  )
}
