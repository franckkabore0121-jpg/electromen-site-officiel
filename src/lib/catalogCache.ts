import type { Category, Product } from '../types/product'
import type { AcademicResource, SiteSettings, Store } from '../types/publicSpaces'

const CATALOG_CACHE_KEY = 'electromen-catalog-swr-v1'
const PUBLIC_SPACES_CACHE_KEY = 'electromen-spaces-swr-v1'
const MAX_CACHED_PRODUCTS = 240
const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7 // 7 days (always revalidated in background)

export interface CachedCatalogPayload {
  products: Product[]
  categories: Category[]
  updatedAt: number
}

export interface CachedPublicSpacesPayload {
  stores: Store[]
  academicResources: AcademicResource[]
  siteSettings: SiteSettings | null
  updatedAt: number
}

let memoryCatalog: CachedCatalogPayload | null = null
let memorySpaces: CachedPublicSpacesPayload | null = null

function isValidProductShape(value: unknown): value is Product {
  if (!value || typeof value !== 'object') return false
  const p = value as Partial<Product>
  return (
    typeof p.id === 'string' &&
    typeof p.name === 'string' &&
    typeof p.price === 'number' &&
    typeof p.stock === 'number' &&
    p.isDeleted !== true &&
    !p.deletedAt
  )
}

export function buildCategoriesFromProducts(products: Product[]): Category[] {
  return [
    ...new Map(
      products
        .filter((product) => product.category && product.categoryLabel)
        .map((product) => [
          product.category,
          { name: product.categoryLabel, slug: product.category },
        ]),
    ).values(),
  ]
}

export function readCachedCatalog(): CachedCatalogPayload | null {
  if (memoryCatalog) return memoryCatalog
  if (typeof window === 'undefined') return null

  try {
    const raw = window.localStorage.getItem(CATALOG_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CachedCatalogPayload>
    if (!Array.isArray(parsed.products) || typeof parsed.updatedAt !== 'number') {
      return null
    }
    if (Date.now() - parsed.updatedAt > CACHE_TTL_MS) {
      window.localStorage.removeItem(CATALOG_CACHE_KEY)
      return null
    }
    const products = parsed.products.filter(isValidProductShape)
    if (products.length === 0) return null
    const payload: CachedCatalogPayload = {
      products,
      categories: Array.isArray(parsed.categories)
        ? parsed.categories
        : buildCategoriesFromProducts(products),
      updatedAt: parsed.updatedAt,
    }
    memoryCatalog = payload
    return payload
  } catch {
    return null
  }
}

export function writeCachedCatalog(products: Product[], categories?: Category[]): void {
  const active = products
    .filter((product) => !product.isDeleted && !product.deletedAt)
    .slice(0, MAX_CACHED_PRODUCTS)
  const payload: CachedCatalogPayload = {
    products: active,
    categories: categories ?? buildCategoriesFromProducts(active),
    updatedAt: Date.now(),
  }
  memoryCatalog = payload

  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(payload))
  } catch {
    // Quota exceeded or private browsing: keep in-memory cache only.
  }
}

export function readCachedPublicSpaces(): CachedPublicSpacesPayload | null {
  if (memorySpaces) return memorySpaces
  if (typeof window === 'undefined') return null

  try {
    const raw = window.localStorage.getItem(PUBLIC_SPACES_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CachedPublicSpacesPayload>
    if (typeof parsed.updatedAt !== 'number' || Date.now() - parsed.updatedAt > CACHE_TTL_MS) {
      return null
    }
    const payload: CachedPublicSpacesPayload = {
      stores: Array.isArray(parsed.stores) ? parsed.stores : [],
      academicResources: Array.isArray(parsed.academicResources) ? parsed.academicResources : [],
      siteSettings: parsed.siteSettings ?? null,
      updatedAt: parsed.updatedAt,
    }
    memorySpaces = payload
    return payload
  } catch {
    return null
  }
}

export function writeCachedPublicSpaces(partial: Partial<CachedPublicSpacesPayload>): void {
  const prev = memorySpaces ?? {
    stores: [],
    academicResources: [],
    siteSettings: null,
    updatedAt: Date.now(),
  }
  const next: CachedPublicSpacesPayload = {
    stores: partial.stores ?? prev.stores,
    academicResources: partial.academicResources ?? prev.academicResources,
    siteSettings:
      partial.siteSettings !== undefined ? partial.siteSettings : prev.siteSettings,
    updatedAt: Date.now(),
  }
  memorySpaces = next

  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(PUBLIC_SPACES_CACHE_KEY, JSON.stringify(next))
  } catch {
    // Keep in-memory cache if storage is unavailable.
  }
}
