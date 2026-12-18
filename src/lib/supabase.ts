import { createClient, type PostgrestError } from '@supabase/supabase-js'
import type {
  Order,
  OrderInput,
  Product,
  ProductSpec,
} from '../types/product'

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

const supabaseUrl = import.meta.env.VITE_SITE_SUPABASE_URL?.trim() ?? ''
const supabaseAnonKey = import.meta.env.VITE_SITE_SUPABASE_ANON_KEY?.trim() ?? ''
const hasSupabaseCredentials =
  supabaseUrl.length > 0 &&
  supabaseAnonKey.length > 0 &&
  !supabaseUrl.startsWith('COLLE_ICI_') &&
  !supabaseAnonKey.startsWith('COLLE_ICI_') &&
  isValidHttpUrl(supabaseUrl)

export const supabase =
  hasSupabaseCredentials ? createClient(supabaseUrl, supabaseAnonKey) : null

type ProductRow = Record<string, unknown>

export function logSupabaseError(context: string, error: PostgrestError): void {
  const label =
    error.code === 'PGRST204'
      ? 'Erreur PostgREST PGRST204 (colonne absente du cache de schéma)'
      : error.code === '42501'
        ? 'Erreur RLS 42501 (accès refusé par la politique de sécurité)'
        : 'Erreur PostgREST/Supabase'

  console.error(`[siteSupabase] ${label} — ${context}`, {
    code: error.code,
    message: error.message,
    details: error.details,
    hint: error.hint,
  })
}

function requireSupabase() {
  if (!supabase) {
    throw new Error(
      'Supabase n’est pas configuré. Vérifiez VITE_SITE_SUPABASE_URL et VITE_SITE_SUPABASE_ANON_KEY.',
    )
  }
  return supabase
}

function stringValue(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback
}

function nullableString(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const normalized = value.trim()
  return normalized.length > 0 ? normalized : null
}

function numberValue(value: unknown, fallback = 0): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function nullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function booleanValue(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function parseJsonIfString(value: unknown): unknown {
  if (typeof value !== 'string') return value
  const trimmed = value.trim()
  if (!trimmed || (!trimmed.startsWith('[') && !trimmed.startsWith('{'))) {
    return value
  }
  try {
    return JSON.parse(trimmed) as unknown
  } catch {
    return value
  }
}

function stringArray(value: unknown): string[] {
  const parsed = parseJsonIfString(value)
  return Array.isArray(parsed)
    ? parsed.flatMap((item) =>
        typeof item === 'string' && item.trim() ? [item.trim()] : [],
      )
    : []
}

function scalarToString(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value === 'boolean') return value ? 'Oui' : 'Non'
  return ''
}

function mapSpecs(value: unknown): ProductSpec[] {
  const parsed = parseJsonIfString(value)

  if (Array.isArray(parsed)) {
    return parsed.flatMap((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return []
      const spec = item as Record<string, unknown>
      const rawKey = spec.key ?? spec.label ?? spec.name
      const key = typeof rawKey === 'string' ? rawKey.trim() : ''
      const val = scalarToString(spec.value)
      return key && val ? [{ key, value: val }] : []
    })
  }

  if (parsed && typeof parsed === 'object') {
    return Object.entries(parsed as Record<string, unknown>).flatMap(([rawKey, rawVal]) => {
      const key = rawKey.trim()
      const val = scalarToString(rawVal)
      return key && val ? [{ key, value: val }] : []
    })
  }

  return []
}

function mapDetails(value: unknown): string[] {
  const parsed = parseJsonIfString(value)
  if (!Array.isArray(parsed)) {
    return typeof parsed === 'string' && parsed.trim() ? [parsed.trim()] : []
  }

  return parsed.flatMap((item) => {
    if (typeof item === 'string') {
      const trimmed = item.trim()
      return trimmed ? [trimmed] : []
    }
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      const record = item as Record<string, unknown>
      const rawKey = record.key ?? record.label ?? record.name
      const rawVal = record.text ?? record.description ?? record.detail ?? record.value
      const key = typeof rawKey === 'string' ? rawKey.trim() : ''
      const val = scalarToString(rawVal)
      if (key && val) return [`${key} : ${val}`]
      if (val) return [val]
    }
    return []
  })
}

function mapProduct(row: ProductRow): Product {
  const stock = Math.max(0, Math.trunc(numberValue(row.stock)))
  const images = stringArray(row.images)
  const category = stringValue(row.category)
  const rawSpecs = mapSpecs(row.specs)
  const fallbackSpecsFromDetails = rawSpecs.length === 0 ? mapSpecs(row.details) : []
  const specs = rawSpecs.length > 0 ? rawSpecs : fallbackSpecsFromDetails
  const details =
    rawSpecs.length > 0
      ? mapDetails(row.details)
      : fallbackSpecsFromDetails.length > 0
        ? []
        : mapDetails(row.details)

  return {
    id: stringValue(row.id),
    ref: stringValue(row.ref),
    name: stringValue(row.name),
    brand: nullableString(row.brand),
    category,
    categoryLabel: stringValue(row.categoryLabel),
    domain: stringValue(row.domain),
    subGroup: nullableString(row.subGroup),
    subGroupLabel: nullableString(row.subGroupLabel),
    price: Math.max(0, numberValue(row.price)),
    oldPrice: nullableNumber(row.oldPrice),
    image: nullableString(row.image) ?? images[0] ?? '',
    hasRealPhoto: booleanValue(row.hasRealPhoto),
    description: stringValue(row.description),
    details,
    specs,
    stock,
    inStock: booleanValue(row.inStock),
    stockStatus: stringValue(row.stockStatus),
    videoUrl: nullableString(row.videoUrl),
    isPublished: booleanValue(row.isPublished),
    isDraft: booleanValue(row.isDraft),
    isFeaturedOnHome: booleanValue(row.isFeaturedOnHome),
    isPremium: booleanValue(row.isPremium),
    isPromo: booleanValue(row.isPromo),
    isNew: booleanValue(row.isNew),
    isNewArrival: booleanValue(row.isNewArrival),
    isFlashSale: booleanValue(row.isFlashSale),
    createdAt: stringValue(row.createdAt),
    updatedAt: stringValue(row.updatedAt),
    badge: nullableString(row.badge),
    badgeStyle: nullableString(row.badgeStyle),
    images,
    youtubeUrl: nullableString(row.youtubeUrl),
    datasheetUrl: nullableString(row.datasheetUrl),
    pdfUrl: nullableString(row.pdfUrl),
    homeOrder:
      row.homeOrder === null || row.homeOrder === undefined
        ? null
        : Math.trunc(numberValue(row.homeOrder)),
    flashSaleDiscountPercent: nullableNumber(row.flashSaleDiscountPercent),
    publishedOnMobile: booleanValue(row.publishedOnMobile),
    publishedOnWebsite: booleanValue(row.publishedOnWebsite),
  }
}

export async function fetchProducts(): Promise<Product[]> {
  const client = requireSupabase()

  const { data, error } = await client
    .from('products')
    .select('*')
    .order('name')
  if (error) {
    logSupabaseError('lecture de public.products', error)
    const codePrefix = error.code ? `[${error.code}] ` : ''
    throw new Error(`Impossible de charger les produits : ${codePrefix}${error.message}`)
  }
  if (!data?.length) return []

  return (data as unknown as ProductRow[])
    .map(mapProduct)
    .filter(
      (product) =>
        product.id.length > 0 &&
        product.name.trim().length > 0 &&
        product.isPublished &&
        !product.isDraft &&
        product.publishedOnWebsite,
    )
}

export async function createOrder(input: OrderInput): Promise<Order> {
  const client = requireSupabase()
  if (input.items.length === 0) throw new Error('La commande doit contenir au moins un article.')

  const order: Order = {
    ...input,
    order_code: `EM-${crypto.randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()}`,
    status: 'pending',
  }
  const { error } = await client.from('orders').insert(order)
  if (error) {
    logSupabaseError('création de commande dans public.orders', error)
    const codePrefix = error.code ? `[${error.code}] ` : ''
    throw new Error(`Enregistrement impossible : ${codePrefix}${error.message}`)
  }
  return order
}
