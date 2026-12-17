import { createClient } from '@supabase/supabase-js'
import type {
  Order,
  OrderInput,
  Product,
  ProductSpec,
} from '../types/product'

const supabaseUrl = import.meta.env.VITE_SITE_SUPABASE_URL?.trim() ?? ''
const supabaseAnonKey = import.meta.env.VITE_SITE_SUPABASE_ANON_KEY?.trim() ?? ''
const hasSupabaseCredentials =
  supabaseUrl.length > 0 &&
  supabaseAnonKey.length > 0 &&
  !supabaseUrl.startsWith('COLLE_ICI_') &&
  !supabaseAnonKey.startsWith('COLLE_ICI_')

export const supabase =
  hasSupabaseCredentials ? createClient(supabaseUrl, supabaseAnonKey) : null

type ProductRow = Record<string, unknown>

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

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.flatMap((item) =>
        typeof item === 'string' && item.trim() ? [item.trim()] : [],
      )
    : []
}

function mapSpecs(value: unknown): ProductSpec[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const spec = item as Record<string, unknown>
    return typeof spec.key === 'string' &&
      spec.key.trim() &&
      typeof spec.value === 'string' &&
      spec.value.trim()
      ? [{ key: spec.key.trim(), value: spec.value.trim() }]
      : []
  })
}

function mapProduct(row: ProductRow): Product {
  const stock = Math.max(0, Math.trunc(numberValue(row.stock)))
  const images = stringArray(row.images)
  const category = stringValue(row.category)
  const details = Array.isArray(row.details) ? row.details : []
  const specs = mapSpecs(row.specs)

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
    specs: specs.length > 0 ? specs : mapSpecs(details),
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
  if (error) throw new Error(`Impossible de charger les produits : ${error.message}`)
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
  if (error) throw new Error(`Enregistrement impossible : ${error.message}`)
  return order
}
