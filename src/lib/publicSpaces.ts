import { fallbackAcademicResources, fallbackInvestmentAxes, fallbackStores } from '../data/publicSpaces'
import { logSupabaseError, supabase } from './supabase'
import type { AcademicResource, InvestmentAxis, Store } from '../types/publicSpaces'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isStore(value: unknown): value is Store {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.description === 'string' &&
    typeof value.product_category === 'string' &&
    typeof value.sort_order === 'number'
  )
}

function isAcademicResource(value: unknown): value is AcademicResource {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.summary === 'string' &&
    typeof value.subject === 'string' &&
    typeof value.format === 'string' &&
    typeof value.level === 'string' &&
    typeof value.duration === 'string' &&
    typeof value.sort_order === 'number'
  )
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
    .select('id, title, description, product_category, sort_order')
    .eq('is_published', true)
    .order('sort_order')
  if (error) {
    logSupabaseError('lecture de public.stores', error)
    throw new Error(`Impossible de charger les boutiques : ${error.message}`)
  }
  return readRows(data, isStore, 'stores')
}

export async function fetchAcademicResources(): Promise<AcademicResource[]> {
  if (!supabase) return fallbackAcademicResources

  const { data, error } = await supabase
    .from('academic_resources')
    .select('id, title, summary, subject, format, level, duration, sort_order')
    .eq('is_published', true)
    .order('sort_order')
  if (error) {
    logSupabaseError('lecture de public.academic_resources', error)
    throw new Error(`Impossible de charger les ressources académiques : ${error.message}`)
  }
  return readRows(data, isAcademicResource, 'academic_resources')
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

export async function fetchSiteSettings(): Promise<import('../types/publicSpaces').SiteSettings | null> {
  if (!supabase) return null

  const { data, error } = await supabase
    .from('site_settings')
    .select('investments_open, investor_deep_link, latest_apk_url, updated_at')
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
    updatedAt: typeof data.updated_at === 'string' ? data.updated_at : null,
  }
}

