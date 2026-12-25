import type { Product } from '../types/product'
import { resolveSupabasePublicImageUrl } from './supabase'

const blockedSchemesPattern = /^(blob:|data:|javascript:|vbscript:|file:)/i
const localHostPattern = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|::1|\[::1\])(\b|$)/i

function isValidMediaUrl(value: string | null | undefined): string | null {
  const resolved = resolveSupabasePublicImageUrl(value)
  if (!resolved) return null
  if (blockedSchemesPattern.test(resolved)) return null
  if (resolved.startsWith('/')) return resolved

  try {
    const parsed = new URL(resolved)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    if (localHostPattern.test(parsed.hostname) || parsed.hostname.endsWith('.local')) {
      return null
    }
    return parsed.href
  } catch {
    return null
  }
}

function appendMediaVersion(url: string, updatedAt?: string | null): string {
  const version = updatedAt?.trim()
  if (!version) return url
  // Never mutate signed URLs or URLs that already carry a query token.
  if (url.includes('/sign/') || /[?&](token|sig|signature)=/i.test(url)) return url
  const shouldVersion =
    url.includes('/uploads/') || url.includes('/storage/v1/object/public/')
  if (!shouldVersion) return url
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
  const candidates: Array<string | null | undefined> = [
    product.image,
    product.image_url,
    ...(Array.isArray(product.images) ? product.images : []),
  ]
  for (const candidate of candidates) {
    const valid = isValidMediaUrl(candidate)
    if (valid) return appendMediaVersion(valid, product.updatedAt)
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
