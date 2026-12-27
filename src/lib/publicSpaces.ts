import { fallbackAcademicResources, fallbackInvestmentAxes, fallbackStores } from '../data/publicSpaces'
import { logSupabaseError, supabase } from './supabase'
import type {
  AcademicResource,
  AcademyHeroAnimation,
  AcademySettings,
  InvestmentAxis,
  SiteSettings,
  Store,
} from '../types/publicSpaces'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function mapStoreRow(value: unknown): Store | null {
  if (!isRecord(value) || isSoftDeleted(value)) return null
  if (value.is_published === false || value.published === false) return null
  const id =
    typeof value.id === 'string'
      ? value.id.trim()
      : typeof value.id === 'number'
        ? String(value.id)
        : pickStringValue(value, 'slug', 'reference') ?? ''
  const title = pickStringValue(value, 'title', 'name', 'label')
  if (!id || !title) return null

  return {
    id,
    title,
    description: pickStringValue(value, 'description', 'summary') ?? '',
    product_category: pickStringValue(value, 'product_category', 'category', 'domain', 'slug') ?? id,
    sort_order: pickNumberValue(value, 'sort_order', 'order_index') ?? 0,
    slug: pickStringValue(value, 'slug'),
    subtitle: pickStringValue(value, 'subtitle', 'tagline'),
    location: pickStringValue(value, 'location', 'city', 'address'),
    whatsapp: pickStringValue(value, 'whatsapp', 'whatsapp_number', 'whatsapp_phone'),
    phone: pickStringValue(value, 'phone', 'telephone', 'contact_phone'),
    country_code: pickStringValue(value, 'country_code', 'countryCode')?.toUpperCase() ?? null,
    dial_code: pickStringValue(value, 'dial_code', 'dialCode', 'phone_prefix'),
    status: pickStringValue(value, 'status', 'state'),
    is_open: pickBooleanValue(value, 'is_open', 'isOpen', 'is_active', 'open'),
    icon: pickStringValue(value, 'icon', 'icon_name'),
    image_url: resolveAcademyImageUrl(
      pickStringValue(value, 'image_url', 'logo_url', 'cover_url', 'image'),
    ),
  }
}

function isWebsiteDestinationAllowed(row: Record<string, unknown>, defaultWhenUnset = true): boolean {
  const explicitBool = pickBooleanValue(
    row,
    'published_on_website',
    'publishedOnWebsite',
    'publish_on_website',
    'publishOnWebsite',
    'show_on_website',
    'showOnWebsite',
    'website_enabled',
    'websiteEnabled',
    'is_website',
    'on_website',
  )
  if (explicitBool !== null) return explicitBool

  const rawList = row.destinations ?? row.channels ?? row.targets ?? row.publish_targets
  let parsedList: unknown = rawList
  if (typeof rawList === 'string') {
    const trimmed = rawList.trim()
    if (trimmed.startsWith('[')) {
      try {
        parsedList = JSON.parse(trimmed) as unknown
      } catch {
        parsedList = null
      }
    }
  }
  if (Array.isArray(parsedList) && parsedList.length > 0) {
    const tokens = parsedList
      .filter((item): item is string => typeof item === 'string')
      .map((item) =>
        item
          .toLocaleLowerCase('fr')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .trim(),
      )
    if (tokens.length > 0) {
      return tokens.some(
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

  const singleDest = pickStringValue(row, 'destination', 'publish_target', 'target', 'channel')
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

  return defaultWhenUnset
}

function pickStringValue(record: Record<string, unknown>, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'string') {
      const trimmed = value.trim()
      if (trimmed.length > 0) return trimmed
    }
  }
  return null
}

function pickNumberValue(record: Record<string, unknown>, ...keys: string[]): number | null {
  for (const key of keys) {
    const value = record[key]
    if (value === null || value === undefined || value === '') continue
    const num = typeof value === 'number' ? value : Number(value)
    if (Number.isFinite(num) && num >= 0) return num
  }
  return null
}

function pickBooleanValue(record: Record<string, unknown>, ...keys: string[]): boolean | null {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'boolean') return value
  }
  return null
}

const BLOCKED_MEDIA_SCHEME = /^(javascript|data|vbscript|file|blob):/i

export function resolveAcademyImageUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed || BLOCKED_MEDIA_SCHEME.test(trimmed)) return null

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed)
      return parsed.protocol === 'https:' || parsed.protocol === 'http:'
        ? parsed.toString()
        : null
    } catch {
      return null
    }
  }

  // Allow relative Supabase Storage object paths inside electromen-image bucket.
  if (supabase && !trimmed.startsWith('/')) {
    const cleanedPath = trimmed.replace(/^electromen-image\//i, '').replace(/^\/+/, '')
    if (!cleanedPath) return null
    const { data } = supabase.storage.from('electromen-image').getPublicUrl(cleanedPath)
    return data?.publicUrl || null
  }

  return trimmed.startsWith('/') ? trimmed : null
}

export function normalizeHeroAnimation(raw: string | null | undefined): AcademyHeroAnimation {
  if (!raw) return 'gold_shimmer'
  const normalized = raw
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s-]+/g, '_')
    .trim()

  if (
    normalized.includes('static') ||
    normalized.includes('statique') ||
    normalized.includes('fixe') ||
    normalized === 'none' ||
    normalized === 'aucune'
  ) {
    return 'static'
  }
  if (normalized.includes('float') || normalized.includes('flottement')) {
    return 'soft_float'
  }
  if (
    normalized.includes('parallax') ||
    normalized.includes('parallaxe') ||
    normalized.includes('breath') ||
    normalized.includes('respiration')
  ) {
    return 'parallax_breath'
  }
  return 'gold_shimmer'
}

function mapAcademicResourceRow(value: unknown): AcademicResource | null {
  if (!isRecord(value) || isSoftDeleted(value)) return null
  if (value.is_published === false || value.published === false) return null
  if (!isWebsiteDestinationAllowed(value, true)) return null
  const id = typeof value.id === 'string' ? value.id : typeof value.id === 'number' ? String(value.id) : ''
  const title = pickStringValue(value, 'title', 'name')
  if (!id || !title) return null

  const rawImage = pickStringValue(
    value,
    'image_url',
    'poster_url',
    'thumbnail_url',
    'cover_url',
    'banner_url',
    'image',
  )
  const rawPrice = pickNumberValue(value, 'price_fcfa', 'price', 'amount_fcfa', 'cost_fcfa')

  return {
    id,
    title,
    summary: pickStringValue(value, 'summary', 'description', 'subtitle') ?? '',
    subject: pickStringValue(value, 'subject', 'domain', 'category') ?? 'Informatique',
    format: pickStringValue(value, 'format', 'delivery_mode') ?? '',
    level: pickStringValue(value, 'level') ?? '',
    duration: pickStringValue(value, 'duration', 'duration_label') ?? '',
    sort_order: pickNumberValue(value, 'sort_order', 'order_index') ?? 0,
    image_url: resolveAcademyImageUrl(rawImage),
    price_fcfa: rawPrice,
    cta_url: resolveAcademyImageUrl(pickStringValue(value, 'cta_url', 'enrollment_url', 'url')),
  }
}

function isInvestmentAxis(value: unknown): value is InvestmentAxis {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.description === 'string' &&
    typeof value.signal === 'string' &&
    typeof value.sort_order === 'number'
  )
}

function isSoftDeleted(value: unknown): boolean {
  if (!isRecord(value)) return false
  if (value.is_deleted === true) return true
  return typeof value.deleted_at === 'string' && value.deleted_at.trim().length > 0
}

function readRows<T>(
  data: unknown,
  isRow: (value: unknown) => value is T,
  tableName: string,
): T[] {
  if (!Array.isArray(data)) {
    throw new Error(`Le contenu public de la table ${tableName} est invalide.`)
  }
  const activeData = data.filter((row) => !isSoftDeleted(row))
  const rows = activeData.filter(isRow)
  if (rows.length !== activeData.length) {
    throw new Error(`Certaines lignes de la table ${tableName} sont invalides.`)
  }
  return rows
}

export async function fetchPublicStores(): Promise<Store[]> {
  if (!supabase) return fallbackStores

  const { data, error } = await supabase
    .from('stores')
    .select('*')
    .order('sort_order', { ascending: true })
  if (error) {
    logSupabaseError('lecture de public.stores', error)
    throw new Error(`Impossible de charger les boutiques : ${error.message}`)
  }
  if (!Array.isArray(data)) {
    throw new Error('Le contenu public de la table stores est invalide.')
  }
  return data.flatMap((row) => {
    const mapped = mapStoreRow(row)
    return mapped ? [mapped] : []
  })
}

export async function fetchAcademicResources(): Promise<AcademicResource[]> {
  if (!supabase) return fallbackAcademicResources

  const { data, error } = await supabase
    .from('academic_resources')
    .select('*')
    .order('sort_order', { ascending: true })
  if (error) {
    logSupabaseError('lecture de public.academic_resources', error)
    throw new Error(`Impossible de charger les ressources académiques : ${error.message}`)
  }
  if (!Array.isArray(data)) {
    throw new Error('Le contenu public de la table academic_resources est invalide.')
  }
  return data.flatMap((row) => {
    const mapped = mapAcademicResourceRow(row)
    return mapped ? [mapped] : []
  })
}

function parseJsonObject(value: unknown): Record<string, unknown> | null {
  if (isRecord(value)) return value
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed.startsWith('{')) return null
  try {
    const parsed: unknown = JSON.parse(trimmed)
    return isRecord(parsed) ? parsed : null
  } catch {
    return null
  }
}

function isAcademyContentRow(row: Record<string, unknown>): boolean {
  const identifiers = [
    row.key,
    row.slug,
    row.type,
    row.section,
    row.name,
    row.id,
    row.page,
  ]
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.toLocaleLowerCase('fr'))
  return identifiers.some(
    (token) =>
      token.includes('academy') ||
      token.includes('academi') ||
      token.includes('formation'),
  )
}

function collectImageUrls(raw: unknown): string[] {
  if (!raw) return []
  let parsed: unknown = raw
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (trimmed.startsWith('[')) {
      try {
        parsed = JSON.parse(trimmed) as unknown
      } catch {
        return []
      }
    } else {
      const resolved = resolveAcademyImageUrl(trimmed)
      return resolved ? [resolved] : []
    }
  }
  if (!Array.isArray(parsed)) return []

  const results: string[] = []
  for (const item of parsed) {
    if (typeof item === 'string') {
      const resolved = resolveAcademyImageUrl(item)
      if (resolved) results.push(resolved)
    } else if (isRecord(item)) {
      const candidate = pickStringValue(
        item,
        'hero_image_url',
        'heroImageUrl',
        'image_url',
        'imageUrl',
        'poster_url',
        'posterUrl',
        'banner_url',
        'bannerUrl',
        'url',
        'src',
      )
      const resolved = resolveAcademyImageUrl(candidate)
      if (resolved) results.push(resolved)
    }
  }
  return results
}

function extractAcademySettingsFromRows(rows: Record<string, unknown>[]): AcademySettings | null {
  const activeRows = rows.filter((row) => !isSoftDeleted(row))
  if (activeRows.length === 0) return null

  const sortedRows = [...activeRows].sort((a, b) => {
    const aTime = Date.parse(pickStringValue(a, 'updated_at', 'updatedAt', 'created_at') ?? '') || 0
    const bTime = Date.parse(pickStringValue(b, 'updated_at', 'updatedAt', 'created_at') ?? '') || 0
    return bTime - aTime
  })

  const heroImagesSet = new Set<string>()
  let heroAnimationRaw: string | null = null
  let heroTitle: string | null = null
  let heroSubtitle: string | null = null
  let ctaLabel: string | null = null
  let ctaUrlRaw: string | null = null
  let hideCta: boolean | null = null
  let updatedAt: string | null = null

  const arrayKeys = [
    'hero_images',
    'heroImages',
    'hero_image_urls',
    'heroImageUrls',
    'carousel_images',
    'carouselImages',
    'posters',
    'banners',
    'slides',
    'gallery',
    'images',
  ]
  const singleImageKeys = [
    'hero_image_url',
    'heroImageUrl',
    'hero_poster_url',
    'heroPosterUrl',
    'banner_image_url',
    'banner_url',
    'poster_url',
    'cover_url',
    'image_url',
    'imageUrl',
  ]

  for (const row of sortedRows) {
    const sources: Record<string, unknown>[] = [row]
    for (const nestedKey of ['payload', 'settings', 'data', 'content', 'value']) {
      const parsed = parseJsonObject(row[nestedKey])
      if (parsed) sources.push(parsed)
    }

    for (const src of sources) {
      for (const key of arrayKeys) {
        for (const url of collectImageUrls(src[key])) {
          heroImagesSet.add(url)
        }
      }
      for (const url of collectImageUrls(pickStringValue(src, ...singleImageKeys))) {
        heroImagesSet.add(url)
      }

      heroAnimationRaw ??= pickStringValue(
        src,
        'hero_animation',
        'heroAnimation',
        'animation',
        'hero_motion',
        'hero_effect',
      )
      heroTitle ??= pickStringValue(src, 'hero_title', 'heroTitle', 'title')
      heroSubtitle ??= pickStringValue(src, 'hero_subtitle', 'heroSubtitle', 'subtitle', 'description')
      ctaLabel ??= pickStringValue(src, 'cta_label', 'ctaLabel', 'hero_cta_label', 'button_label')
      ctaUrlRaw ??= pickStringValue(src, 'cta_url', 'ctaUrl', 'hero_cta_url', 'button_url')

      if (hideCta === null) {
        const explicitHide = pickBooleanValue(
          src,
          'hide_cta',
          'hideCta',
          'cta_hidden',
          'ctaHidden',
          'hide_hero_cta',
        )
        if (explicitHide !== null) {
          hideCta = explicitHide
        } else {
          const explicitShow = pickBooleanValue(
            src,
            'show_cta',
            'showCta',
            'cta_visible',
            'ctaVisible',
            'show_hero_cta',
          )
          if (explicitShow !== null) hideCta = !explicitShow
        }
      }
    }

    updatedAt ??= pickStringValue(row, 'updated_at', 'updatedAt')
  }

  const heroImages = Array.from(heroImagesSet)

  return {
    heroImageUrl: heroImages[0] ?? null,
    heroImages,
    heroAnimation: normalizeHeroAnimation(heroAnimationRaw),
    heroTitle,
    heroSubtitle,
    ctaLabel,
    ctaUrl: resolveAcademyImageUrl(ctaUrlRaw),
    hideCta: hideCta ?? false,
    updatedAt,
  }
}

export async function fetchAcademySettings(): Promise<AcademySettings | null> {
  if (!supabase) return null

  const settingsRows: Record<string, unknown>[] = []

  // 1) Primary source: public.academy_settings
  const { data: settingsData, error: settingsError } = await supabase
    .from('academy_settings')
    .select('*')
    .limit(20)

  if (settingsError) {
    const code = typeof settingsError.code === 'string' ? settingsError.code : ''
    if (code !== '42P01' && code !== 'PGRST205') {
      logSupabaseError('lecture de public.academy_settings', settingsError)
    }
  } else if (Array.isArray(settingsData)) {
    for (const row of settingsData) {
      if (isRecord(row)) settingsRows.push(row)
    }
  }

  const primary = extractAcademySettingsFromRows(settingsRows)
  if (primary && primary.heroImages.length > 0) {
    return primary
  }

  // 2) Secondary source: public.app_contents (only when academy_settings has no images)
  const { data: contentData, error: contentError } = await supabase
    .from('app_contents')
    .select('*')
    .limit(50)

  if (contentError) {
    const code = typeof contentError.code === 'string' ? contentError.code : ''
    if (code !== '42P01' && code !== 'PGRST205') {
      logSupabaseError('lecture de public.app_contents (académie)', contentError)
    }
    return primary
  }

  if (Array.isArray(contentData)) {
    const academyRows = contentData.filter(
      (row): row is Record<string, unknown> => isRecord(row) && isAcademyContentRow(row),
    )
    if (academyRows.length > 0) {
      return extractAcademySettingsFromRows([...settingsRows, ...academyRows])
    }
  }

  return primary
}

export async function fetchInvestmentAxes(): Promise<InvestmentAxis[]> {
  if (!supabase) return fallbackInvestmentAxes

  const { data, error } = await supabase
    .from('investment_axes')
    .select('id, title, description, signal, sort_order')
    .eq('is_published', true)
    .order('sort_order')
  if (error) {
    logSupabaseError('lecture de public.investment_axes', error)
    throw new Error(`Impossible de charger les axes d’investissement : ${error.message}`)
  }
  return readRows(data, isInvestmentAxis, 'investment_axes')
}

function validateSafeHttpUrl(raw: string | null): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed || BLOCKED_MEDIA_SCHEME.test(trimmed)) return null
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  try {
    const parsed = new URL(candidate)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    if (!parsed.hostname.includes('.')) return null
    return parsed.toString()
  } catch {
    return null
  }
}

export async function fetchSiteSettings(): Promise<SiteSettings | null> {
  if (!supabase) return null

  const { data, error } = await supabase
    .from('site_settings')
    .select('*')
    .eq('id', 'global')
    .maybeSingle()

  if (error) {
    const code = typeof error.code === 'string' ? error.code : ''
    // Table not created yet or schema cache pending: stay silent and fall back gracefully.
    if (code === '42P01' || code === 'PGRST205') {
      return null
    }
    logSupabaseError('lecture de public.site_settings', error)
    return null
  }

  if (!data || !isRecord(data)) return null

  return {
    investmentsOpen: data.investments_open === true,
    investorDeepLink:
      typeof data.investor_deep_link === 'string' && data.investor_deep_link.trim()
        ? data.investor_deep_link.trim()
        : 'electromen://investor',
    latestApkUrl:
      typeof data.latest_apk_url === 'string' && data.latest_apk_url.trim()
        ? data.latest_apk_url.trim()
        : null,
    youtubeUrl: validateSafeHttpUrl(
      pickStringValue(data, 'youtube_url', 'youtubeUrl', 'youtube'),
    ),
    facebookUrl: validateSafeHttpUrl(
      pickStringValue(data, 'facebook_url', 'facebookUrl', 'facebook'),
    ),
    tiktokUrl: validateSafeHttpUrl(
      pickStringValue(data, 'tiktok_url', 'tiktokUrl', 'tiktok'),
    ),
    contactWhatsapp: pickStringValue(
      data,
      'contact_whatsapp',
      'contactWhatsapp',
      'whatsapp',
      'whatsapp_number',
      'phone',
      'contact_phone',
    ),
    contactLocation: pickStringValue(
      data,
      'contact_location',
      'contactLocation',
      'location',
      'address',
    ),
    contactHours: pickStringValue(
      data,
      'contact_hours',
      'contactHours',
      'opening_hours',
      'hours',
    ),
    updatedAt: typeof data.updated_at === 'string' ? data.updated_at : null,
  }
}

const INVESTMENT_OPERATION_TABLES = [
  'investment_offers',
  'investment_operations',
  'investments',
] as const

function isOpenInvestmentRow(row: Record<string, unknown>): boolean {
  if (isSoftDeleted(row)) return false
  if (row.is_published === false || row.published === false) return false
  if (row.is_active === false || row.active === false) return false
  if (row.is_open === false) return false

  // Only show the Investir button when the operation is published for the Website destination.
  if (!isWebsiteDestinationAllowed(row, true)) return false

  // Require a valid identifier or reference so stale/corrupt rows are ignored cleanly.
  const hasIdOrRef = Boolean(
    (typeof row.id === 'string' && row.id.trim().length > 0) ||
      (typeof row.id === 'number' && Number.isFinite(row.id)) ||
      pickStringValue(row, 'reference', 'ref', 'slug', 'code'),
  )
  if (!hasIdOrRef) return false

  const explicitOpen = pickBooleanValue(row, 'is_open', 'is_active', 'open', 'active')
  const status = (
    pickStringValue(row, 'status', 'state', 'operation_status', 'investment_status') ?? ''
  )
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()

  if (
    status.includes('clos') ||
    status.includes('clot') ||
    status.includes('ferm') ||
    status.includes('termin') ||
    status.includes('annul') ||
    status.includes('suspend') ||
    status.includes('pause') ||
    status.includes('draft') ||
    status.includes('brouillon') ||
    status.includes('veille')
  ) {
    return false
  }

  if (explicitOpen === true) return true
  if (row.is_published === true || row.published === true) return true

  return (
    status === 'open' ||
    status === 'ouvert' ||
    status === 'ouverte' ||
    status === 'active' ||
    status === 'actif' ||
    status === 'en_cours' ||
    status === 'en cours' ||
    status === 'published' ||
    status === 'publie' ||
    status === 'live'
  )
}

export async function fetchActiveInvestmentOperation(): Promise<{
  hasActiveOperation: boolean
  availableTables: string[]
}> {
  if (!supabase) return { hasActiveOperation: false, availableTables: [] }

  const availableTables: string[] = []
  let hasActiveOperation = false

  for (const table of INVESTMENT_OPERATION_TABLES) {
    const { data, error } = await supabase.from(table).select('*').limit(50)
    if (error) {
      const code = typeof error.code === 'string' ? error.code : ''
      if (code === '42P01' || code === 'PGRST205') {
        continue
      }
      logSupabaseError(`lecture de public.${table}`, error)
      continue
    }

    availableTables.push(table)
    if (Array.isArray(data) && data.some((row) => isRecord(row) && isOpenInvestmentRow(row))) {
      hasActiveOperation = true
    }
  }

  return { hasActiveOperation, availableTables }
}
