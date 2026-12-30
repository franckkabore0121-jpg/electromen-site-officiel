import type { Product } from '../types/product'
import { resolveSupabasePublicImageUrl } from './supabase'

const safeRasterDataUriPattern =
  /^data:image\/(?:png|jpe?g|webp|gif|avif);base64,[a-z0-9+/=\s]+$/i
const blockedSchemesPattern = /^(blob:|data:|javascript:|vbscript:|file:)/i
const localHostPattern = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|::1|\[::1\])(\b|$)/i

function isValidMediaUrl(value: string | null | undefined): string | null {
  const resolved = resolveSupabasePublicImageUrl(value)
  if (!resolved) return null
  if (safeRasterDataUriPattern.test(resolved)) return resolved.replace(/\s+/g, '')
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
  if (!version || url.startsWith('data:')) return url
  // Never mutate signed URLs or URLs that already carry a query token.
  if (url.includes('/sign/') || /[?&](token|sig|signature)=/i.test(url)) return url
  const shouldVersion =
    url.includes('/uploads/') || url.includes('/storage/v1/object/public/')
  if (!shouldVersion) return url
  const separator = url.includes('?') ? '&' : '?'
  return `${url}${separator}v=${encodeURIComponent(version)}`
}

type ProductImageSource = Pick<Product, 'image' | 'images'> & {
  image_url?: string | null
  hasRealPhoto?: boolean
  updatedAt?: string | null
}

export function getProductImageCandidates(product: ProductImageSource): string[] {
  const rawCandidates: Array<string | null | undefined> = [
    product.image,
    product.image_url,
    ...(Array.isArray(product.images) ? product.images : []),
  ]
  const seen = new Set<string>()
  const result: string[] = []
  for (const candidate of rawCandidates) {
    const valid = isValidMediaUrl(candidate)
    if (!valid) continue
    const versioned = appendMediaVersion(valid, product.updatedAt)
    if (!seen.has(versioned)) {
      seen.add(versioned)
      result.push(versioned)
    }
  }
  return result
}

export function getProductImageUrl(product: ProductImageSource): string {
  return getProductImageCandidates(product)[0] ?? ''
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
