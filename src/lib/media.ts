import type { Product } from '../types/product'

const directVideoExtensionPattern = /\.(mp4|webm|ogg|mov|m4v)$/i
const externalVideoHostPattern = /(^|\.)(youtube\.com|youtu\.be|vimeo\.com)$/i

export function isDirectVideoUrl(value: string | null | undefined): string | null {
  const trimmed = value?.trim()
  if (!trimmed) return null
  if (
    !trimmed.startsWith('http://') &&
    !trimmed.startsWith('https://') &&
    !trimmed.startsWith('/')
  ) {
    return null
  }

  try {
    const parsed = new URL(trimmed, window.location.origin)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    if (externalVideoHostPattern.test(parsed.hostname)) return null
    if (!directVideoExtensionPattern.test(parsed.pathname)) return null
    return parsed.href
  } catch {
    return null
  }
}

export function getProductImageUrl(product: Product): string {
  if (!product.hasRealPhoto) return ''
  const candidate = (product.image || product.images[0] || '').trim()
  if (!candidate) return ''
  if (
    !candidate.startsWith('http://') &&
    !candidate.startsWith('https://') &&
    !candidate.startsWith('/')
  ) {
    return ''
  }
  return candidate
}

export function pickFeaturedProduct(products: Product[]): Product | null {
  if (products.length === 0) return null

  const withVideo = products.filter((product) => isDirectVideoUrl(product.videoUrl) !== null)
  if (withVideo.length > 0) {
    return withVideo.find((product) => product.isFeaturedOnHome) ?? withVideo[0]
  }

  return (
    products.find((product) => product.isPremium) ??
    products.find((product) => product.isFlashSale) ??
    products.find((product) => product.isNew || product.isNewArrival) ??
    products.find((product) => product.isPromo) ??
    products.find((product) => product.isFeaturedOnHome) ??
    products[0]
  )
}
