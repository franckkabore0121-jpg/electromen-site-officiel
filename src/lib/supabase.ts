import { createClient, type PostgrestError } from '@supabase/supabase-js'
import { MOBILE_INSTALL_APP_URL } from './appConfig'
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

export const isSupabaseConfigured = hasSupabaseCredentials

export function getSupabaseDiagnostic(): string | null {
  if (hasSupabaseCredentials) return null
  const missing: string[] = []
  if (!supabaseUrl || supabaseUrl.startsWith('COLLE_ICI_') || !isValidHttpUrl(supabaseUrl)) {
    missing.push('VITE_SITE_SUPABASE_URL')
  }
  if (!supabaseAnonKey || supabaseAnonKey.startsWith('COLLE_ICI_')) {
    missing.push('VITE_SITE_SUPABASE_ANON_KEY')
  }
  return `Configuration Supabase absente ou invalide (${missing.join(', ')}).`
}

export const supabase = hasSupabaseCredentials
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'electromen-site-auth-v1',
      },
    })
  : null

const SAFE_RASTER_DATA_URI_RE =
  /^data:image\/(?:png|jpe?g|webp|gif|avif);base64,[a-z0-9+/=\s]+$/i

function getRemoteUploadsOrigin(): string {
  try {
    return new URL(MOBILE_INSTALL_APP_URL).origin
  } catch {
    return 'https://electro-men-six.vercel.app'
  }
}

export function resolveSupabasePublicImageUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (SAFE_RASTER_DATA_URI_RE.test(trimmed)) return trimmed.replace(/\s+/g, '')
  if (/^(blob:|data:|javascript:|vbscript:|file:)/i.test(trimmed)) return null

  const normalized = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed
  if (/^https?:\/\//i.test(normalized)) {
    return normalized.replace(/ /g, '%20')
  }

  // Relative /uploads/ paths belong to the app server origin (this storefront has no public/uploads).
  if (/^\/?uploads\//i.test(normalized)) {
    const cleanUploadPath = normalized.startsWith('/') ? normalized : `/${normalized}`
    if (supabase && !normalized.startsWith('/')) {
      const { data } = supabase.storage.from('electromen-image').getPublicUrl(normalized)
      if (data?.publicUrl) return data.publicUrl
    }
    return `${getRemoteUploadsOrigin()}${cleanUploadPath.replace(/ /g, '%20')}`
  }

  if (normalized.startsWith('/storage/v1/object/public/')) {
    if (!supabaseUrl) return null
    return `${supabaseUrl.replace(/\/+$/, '')}${normalized.replace(/ /g, '%20')}`
  }

  if (normalized.startsWith('/')) return normalized.replace(/ /g, '%20')
  if (!supabase) return null

  const cleanedPath = normalized.replace(/^electromen-image\//i, '').replace(/^\/+/, '')
  if (!cleanedPath) return null
  const { data } = supabase.storage.from('electromen-image').getPublicUrl(cleanedPath)
  return data?.publicUrl || null
}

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

function pickValue(row: ProductRow, ...keys: string[]): unknown {
  for (const key of keys) {
    const value = row[key]
    if (value !== undefined && value !== null) return value
  }
  return undefined
}

function pickString(row: ProductRow, ...keys: string[]): string {
  for (const key of keys) {
    const value = row[key]
    if (typeof value === 'string') {
      const normalized = value.trim()
      if (normalized.length > 0) return normalized
    }
  }
  return ''
}

function pickNullableString(row: ProductRow, ...keys: string[]): string | null {
  const value = pickString(row, ...keys)
  return value.length > 0 ? value : null
}

function pickNumber(row: ProductRow, fallback: number, ...keys: string[]): number {
  for (const key of keys) {
    const value = row[key]
    if (value === null || value === undefined || value === '') continue
    const parsed = typeof value === 'number' ? value : Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return fallback
}

function pickNullableNumber(row: ProductRow, ...keys: string[]): number | null {
  for (const key of keys) {
    const value = row[key]
    if (value === null || value === undefined || value === '') continue
    const parsed = typeof value === 'number' ? value : Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

function pickBoolean(row: ProductRow, fallback: boolean, ...keys: string[]): boolean {
  for (const key of keys) {
    const value = row[key]
    if (typeof value === 'boolean') return value
  }
  return fallback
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
  if (!Array.isArray(parsed)) return []
  return parsed.flatMap((item) => {
    if (typeof item === 'string' && item.trim()) return [item.trim()]
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      const record = item as Record<string, unknown>
      const candidate = record.url ?? record.publicUrl ?? record.public_url ?? record.src ?? record.path
      if (typeof candidate === 'string' && candidate.trim()) return [candidate.trim()]
    }
    return []
  })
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

function pickIdString(row: ProductRow, ...keys: string[]): string {
  for (const key of keys) {
    const value = row[key]
    if (typeof value === 'string') {
      const normalized = value.trim()
      if (normalized.length > 0) return normalized
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      return String(value)
    }
  }
  return ''
}

function isWebsiteDestinationEnabled(row: ProductRow, fallback: boolean): boolean {
  const explicitFlag = pickValue(
    row,
    'publishedOnWebsite',
    'published_on_website',
    'publish_on_website',
    'show_on_website',
    'is_website',
    'on_website',
  )
  if (typeof explicitFlag === 'boolean') return explicitFlag

  const rawDestinations = pickValue(row, 'destinations', 'channels', 'targets', 'publish_targets')
  const parsedDestinations = parseJsonIfString(rawDestinations)
  if (Array.isArray(parsedDestinations) && parsedDestinations.length > 0) {
    const normalized = parsedDestinations
      .filter((entry): entry is string => typeof entry === 'string')
      .map((entry) =>
        entry
          .toLocaleLowerCase('fr')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .trim(),
      )
    if (normalized.length > 0) {
      return normalized.some(
        (token) =>
          token.includes('site') ||
          token.includes('web') ||
          token === 'all' ||
          token === 'tous' ||
          token === 'both' ||
          token === 'public',
      )
    }
  }

  const singleDest = pickString(row, 'destination', 'publish_target', 'target', 'channel')
  if (singleDest) {
    const token = singleDest
      .toLocaleLowerCase('fr')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
    if (token === 'mobile' || token === 'app' || token === 'application' || token === 'internal') {
      return false
    }
    if (
      token.includes('site') ||
      token.includes('web') ||
      token === 'all' ||
      token === 'tous' ||
      token === 'both' ||
      token === 'public'
    ) {
      return true
    }
  }

  return pickBoolean(row, fallback, 'is_active')
}

export function mapProduct(row: ProductRow): Product {
  const id = pickIdString(row, 'id', 'sku', 'ref', 'reference')
  const ref = pickIdString(row, 'ref', 'reference', 'sku', 'id')
  const stock = Math.max(0, Math.trunc(pickNumber(row, 0, 'stock')))
  const rawImages = stringArray(pickValue(row, 'images', 'gallery', 'media'))
    .map((entry) => resolveSupabasePublicImageUrl(entry) ?? entry)
    .filter(Boolean)
  const rawDirectImage = pickString(row, 'image', 'image_url', 'photo_url', 'thumbnail_url', 'cover_url')
  const directImage = resolveSupabasePublicImageUrl(rawDirectImage) ?? rawDirectImage
  const image = directImage || rawImages[0] || ''
  const images = rawImages.length > 0 ? rawImages : image ? [image] : []
  const rawSpecsValue = pickValue(row, 'specs')
  const rawDetailsValue = pickValue(row, 'details')
  const rawSpecs = mapSpecs(rawSpecsValue)
  const fallbackSpecsFromDetails = rawSpecs.length === 0 ? mapSpecs(rawDetailsValue) : []
  const specs = rawSpecs.length > 0 ? rawSpecs : fallbackSpecsFromDetails
  const details =
    rawSpecs.length > 0
      ? mapDetails(rawDetailsValue)
      : fallbackSpecsFromDetails.length > 0
        ? []
        : mapDetails(rawDetailsValue)
  const homeOrder = pickNullableNumber(row, 'homeOrder', 'home_order')
  const category = pickString(row, 'category') || 'electronique'
  const categoryLabel =
    pickString(row, 'categoryLabel', 'category_label', 'category') || 'Électronique'
  const domain = pickString(row, 'domain', 'category') || 'electronique'

  return {
    id,
    ref,
    name: pickString(row, 'name', 'title'),
    brand: pickNullableString(row, 'brand'),
    category,
    categoryLabel,
    domain,
    subGroup: pickNullableString(row, 'subGroup', 'sub_group'),
    subGroupLabel: pickNullableString(row, 'subGroupLabel', 'sub_group_label'),
    price: Math.max(0, pickNumber(row, 0, 'price', 'price_fcfa')),
    oldPrice: pickNullableNumber(row, 'oldPrice', 'old_price'),
    image,
    hasRealPhoto: image.length > 0 || pickBoolean(row, false, 'hasRealPhoto', 'has_real_photo'),
    description: pickString(row, 'description', 'short_description'),
    details,
    specs,
    stock,
    inStock: pickBoolean(row, stock > 0, 'inStock', 'in_stock'),
    stockStatus: pickString(row, 'stockStatus', 'stock_status'),
    videoUrl: null,
    isPublished: pickBoolean(row, true, 'isPublished', 'is_published', 'is_active'),
    isDraft: pickBoolean(row, row.is_active === false, 'isDraft', 'is_draft'),
    isFeaturedOnHome: pickBoolean(row, false, 'isFeaturedOnHome', 'is_featured_on_home'),
    isPremium: pickBoolean(row, false, 'isPremium', 'is_premium'),
    isPromo: pickBoolean(row, false, 'isPromo', 'is_promo'),
    isNew: pickBoolean(row, false, 'isNew', 'is_new'),
    isNewArrival: pickBoolean(row, false, 'isNewArrival', 'is_new_arrival'),
    isFlashSale: pickBoolean(
      row,
      false,
      'isFlashSale',
      'is_flash_sale',
      'flashSale',
      'flash_sale',
    ),
    createdAt: pickString(row, 'createdAt', 'created_at'),
    updatedAt: pickString(row, 'updatedAt', 'updated_at'),
    badge: pickNullableString(row, 'badge'),
    badgeStyle: pickNullableString(row, 'badgeStyle', 'badge_style'),
    images,
    youtubeUrl: null,
    datasheetUrl: pickNullableString(row, 'datasheetUrl', 'datasheet_url'),
    pdfUrl: pickNullableString(row, 'pdfUrl', 'pdf_url'),
    homeOrder: homeOrder === null ? null : Math.trunc(homeOrder),
    flashSaleDiscountPercent: pickNullableNumber(
      row,
      'flashSaleDiscountPercent',
      'flash_sale_discount_percent',
    ),
    publishedOnMobile: pickBoolean(row, false, 'publishedOnMobile', 'published_on_mobile'),
    publishedOnWebsite: isWebsiteDestinationEnabled(row, true),
    countryCode: pickNullableString(row, 'countryCode', 'country_code')?.toUpperCase() ?? null,
    isDeleted: pickBoolean(row, false, 'isDeleted', 'is_deleted'),
    deletedAt: pickNullableString(row, 'deletedAt', 'deleted_at'),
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
    console.warn(`[siteSupabase] fetchProducts() erreur : ${codePrefix}${error.message}`)
    throw new Error(`Impossible de charger les produits : ${codePrefix}${error.message}`)
  }
  if (!data?.length) {
    console.warn('[siteSupabase] fetchProducts() a retourné un tableau vide depuis public.products.')
    return []
  }

  const products = (data as unknown as ProductRow[])
    .map(mapProduct)
    .filter(
      (product) =>
        product.id.length > 0 &&
        product.name.trim().length > 0 &&
        !product.isDeleted &&
        !product.deletedAt &&
        product.isPublished &&
        !product.isDraft &&
        product.publishedOnWebsite,
    )

  if (products.length === 0) {
    console.warn(
      `[siteSupabase] fetchProducts() : ${data.length} ligne(s) reçue(s), mais aucun produit actif/publié affichable.`,
    )
  }

  return products
}

export async function createOrder(input: OrderInput): Promise<Order> {
  const client = requireSupabase()
  if (input.items.length === 0) throw new Error('La commande doit contenir au moins un article.')

  const customer_name = input.customer_name.trim()
  const customer_phone = input.customer_phone.trim()
  const city = input.city.trim()
  if (customer_name.length < 2 || customer_name.length > 120) {
    throw new Error('Le nom complet doit contenir entre 2 et 120 caractères.')
  }
  if (customer_phone.length < 6 || customer_phone.length > 32) {
    throw new Error('Le numéro de téléphone doit contenir entre 6 et 32 caractères.')
  }
  if (city.length < 2 || city.length > 120) {
    throw new Error('L’adresse de livraison doit contenir entre 2 et 120 caractères.')
  }
  if (input.delivery_mode !== 'pickup' && input.delivery_mode !== 'delivery') {
    throw new Error('Le mode de réception est invalide.')
  }

  const seenSkus = new Set<string>()
  let expectedTotal = 0
  const sanitizedItems = input.items.map((item) => {
    const sku = item.sku.trim()
    if (!sku) {
      throw new Error('Chaque article de la commande doit avoir une référence (ref ou id).')
    }
    if (seenSkus.has(sku)) {
      throw new Error(`Référence en double dans la commande : ${sku}.`)
    }
    seenSkus.add(sku)

    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      throw new Error(`Quantité invalide pour l’article : ${sku}.`)
    }
    if (!Number.isFinite(item.price_fcfa) || item.price_fcfa < 0) {
      throw new Error(`Prix invalide pour l’article : ${sku}.`)
    }

    expectedTotal += item.price_fcfa * item.quantity
    return { sku, quantity: item.quantity, price_fcfa: item.price_fcfa }
  })

  if (!Number.isFinite(expectedTotal) || expectedTotal <= 0) {
    throw new Error('Le total de la commande doit être supérieur à zéro.')
  }
  if (expectedTotal !== input.total_fcfa) {
    throw new Error('Le total de la commande ne correspond pas aux articles sélectionnés.')
  }

  const order: Order = {
    order_code: `EM-${crypto.randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()}`,
    customer_name,
    customer_phone,
    city,
    delivery_mode: input.delivery_mode,
    items: sanitizedItems,
    total_fcfa: expectedTotal,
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
