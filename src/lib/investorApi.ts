import type { Product } from '../types/product'
import { mapProduct } from './supabase'

export const OFFICIAL_RULES_FILE = 'Note_Regle_f4d3053f.pdf'
export const OFFICIAL_RULES_META = {
  filename: OFFICIAL_RULES_FILE,
  pages: 11,
  sizeLabel: '~178 Ko',
  baseSharePriceFcfa: 2500,
}

export const WALLET_LIMITS = {
  minAmountFcfa: 500,
  maxTransactionFcfa: 5_000_000,
  maxWalletBalanceFcfa: 50_000_000,
}

export const OFFICIAL_CLAUSE_VERSION = 'Note_Regle_f4d3053f-v1'
export const OFFICIAL_CLAUSE_TEXT = [
  'Règles officielles ELECTRO-MEN (Note_Regle_f4d3053f.pdf — 11 pages, ~178 Ko).',
  'Avertissement : toute participation comporte des risques opérationnels et de perte partielle ou totale. Aucune garantie absolue de rendement ni de liquidité immédiate n’est accordée.',
  'En acceptant cette clause, je reconnais avoir lu et accepté les règles officielles.',
].join('\n\n')

export interface InvestmentOffer {
  id: string
  reference?: string | null
  title: string
  sector: string
  description: string
  sharePriceFcfa: number
  availableShares: number | null
  status: 'open' | 'closed' | 'suspended'
  publishedOnWebsite?: boolean
}

export interface ActivityMedia {
  id: string
  title: string
  summary: string
  date: string | null
  imageUrl: string | null
}

export interface OperationsState {
  isInvestmentsOpen: boolean
  statusLabel: string
  sharePriceFcfa: number
  rulesDocumentName: string
  rulesUrl: string
  message: string | null
  updatedAt: string | null
  offers: InvestmentOffer[]
  activities: ActivityMedia[]
}

export function areInvestmentsAvailable(operations: OperationsState | null): boolean {
  if (!operations) return false
  if (operations.offers.some((offer) => offer.status === 'open' && offer.publishedOnWebsite !== false)) {
    return true
  }
  return operations.isInvestmentsOpen && operations.offers.length === 0
}

export interface InvestorProfile {
  id: string
  fullName: string
  email: string
  phone: string | null
  status: string | null
}

export interface InvestorSession {
  sessionToken: string
  investor: InvestorProfile
}

export interface InvestorWallet {
  balanceFcfa: number
  availableFcfa: number
  investedFcfa: number
  pendingDepositsFcfa: number
  pendingWithdrawalsFcfa: number
  sharesCount: number
  sharePriceFcfa: number
  currency: string
}

export interface FundRequestRecord {
  id: string
  type: 'deposit' | 'withdrawal'
  amountFcfa: number
  channel: string
  reference: string
  status: string
  createdAt: string | null
}

export interface ClauseAcceptance {
  id: string
  clauseVersion: string
  clauseDigest: string
  acceptedAt: string
}

export interface ShareSubscription {
  id: string
  offerId?: string | null
  offerTitle?: string | null
  shares: number
  unitPriceFcfa: number
  totalFcfa: number
  status: string
  createdAt: string | null
}

export interface InvestorMessage {
  id: string
  subject: string
  content: string
  kind: 'message' | 'custom_order'
  status: string
  createdAt: string | null
}

export interface InvestorStatusLookup {
  id: string | null
  fullName: string | null
  email: string | null
  status: string | null
  sharesCount: number | null
  updatedAt: string | null
}

const DEFAULT_API_BASE_URL = 'https://electro-men-six.vercel.app'

export function normalizeApiBaseUrl(raw?: string | null): string {
  const value = (raw ?? '').trim()
  const base = value.length > 0 ? value : DEFAULT_API_BASE_URL
  const cleaned = base.replace(/\/+$/, '').replace(/\/api$/i, '')

  try {
    const parsed = new URL(cleaned)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return DEFAULT_API_BASE_URL
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '')
  } catch {
    return DEFAULT_API_BASE_URL
  }
}

export const API_BASE_URL = normalizeApiBaseUrl(
  import.meta.env.VITE_API_BASE_URL as string | undefined,
)

export function getOfficialRulesUrl(): string {
  return `${API_BASE_URL}/${OFFICIAL_RULES_FILE}`
}

let inMemorySessionToken: string | null = null

export function setSessionToken(token: string | null): void {
  inMemorySessionToken = token && token.trim().length > 0 ? token.trim() : null
}

export function getSessionToken(): string | null {
  return inMemorySessionToken
}

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `em-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

export async function computeSha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function readString(obj: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const val = obj[key]
    if (typeof val === 'string' && val.trim().length > 0) return val.trim()
  }
  return ''
}

function readNullableString(obj: Record<string, unknown>, ...keys: string[]): string | null {
  const val = readString(obj, ...keys)
  return val.length > 0 ? val : null
}

function readNumber(obj: Record<string, unknown>, fallback: number, ...keys: string[]): number {
  for (const key of keys) {
    const val = obj[key]
    if (val === null || val === undefined || val === '') continue
    const num = typeof val === 'number' ? val : Number(val)
    if (Number.isFinite(num)) return num
  }
  return fallback
}

function readBoolean(obj: Record<string, unknown>, ...keys: string[]): boolean | null {
  for (const key of keys) {
    if (typeof obj[key] === 'boolean') return obj[key] as boolean
  }
  return null
}

function mapOfferStatus(raw: string): InvestmentOffer['status'] {
  const value = raw.toLowerCase()
  if (value.includes('clos') || value.includes('clot') || value.includes('ferm')) return 'closed'
  if (value.includes('susp') || value.includes('pause') || value.includes('veille')) return 'suspended'
  return 'open'
}

async function apiRequest<T = unknown>(
  path: string,
  options: {
    method?: 'GET' | 'POST'
    body?: Record<string, unknown>
    auth?: boolean
    idempotent?: boolean
    keepalive?: boolean
    signal?: AbortSignal
  } = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }
  if (options.auth && inMemorySessionToken) {
    headers.Authorization = `Bearer ${inMemorySessionToken}`
  }
  if (options.idempotent) {
    headers['X-Idempotency-Key'] = createIdempotencyKey()
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    keepalive: options.keepalive,
    signal: options.signal,
  })

  const rawText = await response.text()
  let parsed: unknown = null
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as unknown
    } catch {
      parsed = null
    }
  }

  if (!response.ok) {
    const err = asRecord(parsed)
    if (response.status === 401 && options.auth) {
      setSessionToken(null)
    }
    throw new Error(
      readString(err, 'error', 'message', 'detail') || `Erreur serveur (${response.status}).`,
    )
  }

  return parsed as T
}

function mapSession(payload: unknown): InvestorSession {
  const root = asRecord(payload)
  const data = Object.keys(asRecord(root.data)).length > 0 ? asRecord(root.data) : root
  const token = readString(
    data,
    'sessionToken',
    'session_token',
    'token',
    'accessToken',
    'access_token',
  )
  if (!token) {
    throw new Error('Jeton de session manquant dans la réponse du serveur.')
  }
  setSessionToken(token)
  const inv =
    Object.keys(asRecord(data.investor)).length > 0
      ? asRecord(data.investor)
      : Object.keys(asRecord(data.user)).length > 0
        ? asRecord(data.user)
        : data
  return {
    sessionToken: token,
    investor: {
      id: readString(inv, 'id', 'investorId', 'investor_id'),
      fullName: readString(inv, 'fullName', 'full_name', 'name'),
      email: readString(inv, 'email'),
      phone: readNullableString(inv, 'phone', 'telephone'),
      status: readNullableString(inv, 'status', 'accountStatus', 'account_status'),
    },
  }
}

export async function submitCartOrderKeepalive(payload: {
  orderCode: string
  customerName: string
  customerPhone: string
  address: string
  deliveryMode: 'pickup' | 'delivery'
  items: Array<{ ref: string; name: string; quantity: number; priceFcfa: number }>
  totalFcfa: number
}): Promise<void> {
  await apiRequest('/api/cart-orders', {
    method: 'POST',
    idempotent: true,
    keepalive: true,
    body: {
      orderCode: payload.orderCode,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      address: payload.address,
      deliveryMode: payload.deliveryMode,
      deliveryNote: 'À négocier avec le vendeur',
      items: payload.items,
      totalFcfa: payload.totalFcfa,
    },
  })
}

export async function fetchOperations(signal?: AbortSignal): Promise<OperationsState> {
  const payload = await apiRequest<unknown>('/api/operations', { signal })
  const root = asRecord(payload)
  const data =
    Object.keys(asRecord(root.operations)).length > 0
      ? asRecord(root.operations)
      : Object.keys(asRecord(root.data)).length > 0
        ? asRecord(root.data)
        : root

  const boolOpen = readBoolean(
    data,
    'isInvestmentsOpen',
    'investmentsOpen',
    'investments_open',
    'isOpen',
    'is_open',
    'open',
  )
  const stateStr = readString(
    data,
    'status',
    'investmentStatus',
    'investment_status',
    'state',
  ).toLowerCase()
  const isInvestmentsOpen =
    boolOpen !== null
      ? boolOpen
      : stateStr === 'open' || stateStr === 'ouvert' || stateStr === 'active' || stateStr === 'actif'

  const sharePrice = readNumber(
    data,
    OFFICIAL_RULES_META.baseSharePriceFcfa,
    'sharePriceFcfa',
    'share_price_fcfa',
    'sharePrice',
  )
  const rawRulesUrl = readString(data, 'rulesUrl', 'rules_url', 'documentUrl')
  const rulesUrl =
    rawRulesUrl && (rawRulesUrl.startsWith('http://') || rawRulesUrl.startsWith('https://'))
      ? rawRulesUrl
      : getOfficialRulesUrl()

  const rawOffers = Array.isArray(data.offers)
    ? data.offers
    : Array.isArray(root.offers)
      ? root.offers
      : []
  const offers: InvestmentOffer[] = rawOffers.map((item, index) => {
    const r = asRecord(item)
    const avail = r.availableShares ?? r.available_shares
    const rawId = r.id ?? r.reference ?? r.ref ?? r.slug
    const id =
      typeof rawId === 'string' && rawId.trim().length > 0
        ? rawId.trim()
        : typeof rawId === 'number' && Number.isFinite(rawId)
          ? String(rawId)
          : `offer-${index}`
    const reference = readNullableString(r, 'reference', 'ref', 'slug', 'code')
    const explicitWebsite = readBoolean(
      r,
      'publishedOnWebsite',
      'published_on_website',
      'publishOnWebsite',
      'publish_on_website',
      'showOnWebsite',
      'show_on_website',
    )
    let publishedOnWebsite = explicitWebsite ?? true
    if (explicitWebsite === null) {
      const destList = Array.isArray(r.destinations)
        ? r.destinations
        : Array.isArray(r.channels)
          ? r.channels
          : null
      if (destList && destList.length > 0) {
        const tokens = destList
          .filter((entry): entry is string => typeof entry === 'string')
          .map((entry) => entry.toLowerCase().trim())
        publishedOnWebsite = tokens.some(
          (t) => t.includes('site') || t.includes('web') || t === 'all' || t === 'both' || t === 'public',
        )
      } else {
        const singleDest = readString(r, 'destination', 'publishTarget', 'publish_target', 'channel').toLowerCase()
        if (singleDest === 'mobile' || singleDest === 'app' || singleDest === 'internal') {
          publishedOnWebsite = false
        }
      }
    }
    return {
      id,
      reference,
      title: readString(r, 'title', 'name') || 'Offre d’investissement',
      sector: readString(r, 'sector', 'category') || 'Général',
      description: readString(r, 'description', 'summary'),
      sharePriceFcfa: readNumber(r, sharePrice, 'sharePriceFcfa', 'share_price_fcfa', 'unitPriceFcfa'),
      availableShares: typeof avail === 'number' && Number.isFinite(avail) ? Math.max(0, Math.trunc(avail)) : null,
      status: mapOfferStatus(readString(r, 'status', 'state') || (isInvestmentsOpen ? 'open' : 'closed')),
      publishedOnWebsite,
    }
  })

  const rawActivities = Array.isArray(data.activities)
    ? data.activities
    : Array.isArray(root.activities)
      ? root.activities
      : []
  const activities: ActivityMedia[] = rawActivities.map((item, index) => {
    const r = asRecord(item)
    const img = readNullableString(r, 'imageUrl', 'image_url', 'image', 'coverUrl')
    return {
      id: readString(r, 'id') || `act-${index}`,
      title: readString(r, 'title', 'name') || 'Activité',
      summary: readString(r, 'summary', 'description'),
      date: readNullableString(r, 'date', 'createdAt', 'created_at'),
      imageUrl: img && (img.startsWith('http://') || img.startsWith('https://')) ? img : null,
    }
  })

  return {
    isInvestmentsOpen,
    statusLabel: isInvestmentsOpen ? 'Ouvert' : 'En veille',
    sharePriceFcfa: sharePrice > 0 ? sharePrice : OFFICIAL_RULES_META.baseSharePriceFcfa,
    rulesDocumentName: readString(data, 'rulesDocumentName', 'rules_document_name') || OFFICIAL_RULES_FILE,
    rulesUrl,
    message: readNullableString(data, 'message', 'notice', 'note'),
    updatedAt: readNullableString(data, 'updatedAt', 'updated_at'),
    offers,
    activities,
  }
}

function extractProductRows(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload.filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === 'object' && !Array.isArray(item)),
    )
  }
  const root = asRecord(payload)
  const data = asRecord(root.data)
  const catalog = asRecord(root.catalog)
  const candidates = [
    root.products,
    data.products,
    catalog.products,
    root.items,
    data.items,
  ]
  for (const list of candidates) {
    if (Array.isArray(list)) {
      return list.filter((item): item is Record<string, unknown> =>
        Boolean(item && typeof item === 'object' && !Array.isArray(item)),
      )
    }
  }
  return []
}

async function fetchJsonCandidate(url: string, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  })
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`)
  }
  return (await response.json()) as unknown
}

export async function fetchCatalogProducts(signal?: AbortSignal): Promise<Product[]> {
  const endpoints = import.meta.env.DEV
    ? ['/api/catalog-bootstrap', '/api/operations']
    : [
        `${API_BASE_URL}/api/catalog-bootstrap`,
        `${API_BASE_URL}/api/operations`,
      ]

  const endpointErrors: string[] = []
  let hadSuccessfulResponse = false

  for (const url of endpoints) {
    try {
      const payload = await fetchJsonCandidate(url, signal)
      hadSuccessfulResponse = true
      const rows = extractProductRows(payload)
      const mapped = rows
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
      if (mapped.length > 0) return mapped
    } catch (error) {
      if (signal?.aborted) throw error
      const detail =
        error instanceof Error && error.message
          ? error.message
          : 'erreur réseau / CORS'
      endpointErrors.push(`${url} (${detail})`)
    }
  }

  if (!hadSuccessfulResponse && endpointErrors.length > 0) {
    throw new Error(`API catalogue injoignable : ${endpointErrors.join(' ; ')}`)
  }

  return []
}

export async function registerInvestor(input: {
  fullName: string
  email: string
  phone?: string
  password: string
}): Promise<InvestorSession> {
  const payload = await apiRequest<unknown>('/api/investor/register', {
    method: 'POST',
    idempotent: true,
    body: {
      fullName: input.fullName.trim(),
      full_name: input.fullName.trim(),
      email: input.email.trim().toLowerCase(),
      phone: input.phone?.trim() || undefined,
      password: input.password,
    },
  })
  return mapSession(payload)
}

export async function loginInvestor(input: {
  email: string
  password: string
}): Promise<InvestorSession> {
  const payload = await apiRequest<unknown>('/api/investor/login', {
    method: 'POST',
    body: {
      email: input.email.trim().toLowerCase(),
      password: input.password,
    },
  })
  return mapSession(payload)
}

export async function logoutInvestor(): Promise<void> {
  try {
    await apiRequest('/api/investor/logout', { method: 'POST', auth: true })
  } finally {
    setSessionToken(null)
  }
}

export async function changeInvestorPassword(input: {
  currentPassword: string
  newPassword: string
}): Promise<void> {
  await apiRequest('/api/investor/change-password', {
    method: 'POST',
    auth: true,
    body: {
      currentPassword: input.currentPassword,
      current_password: input.currentPassword,
      newPassword: input.newPassword,
      new_password: input.newPassword,
    },
  })
}

export async function requestPasswordReset(email: string): Promise<string> {
  const payload = await apiRequest<unknown>('/api/investor/password-reset/request', {
    method: 'POST',
    body: { email: email.trim().toLowerCase() },
  })
  return readString(asRecord(payload), 'message') || 'Code à 6 chiffres envoyé.'
}

export async function verifyPasswordResetOtp(input: {
  email: string
  otp: string
}): Promise<{ resetToken: string | null; message: string }> {
  const payload = await apiRequest<unknown>('/api/investor/password-reset/verify-otp', {
    method: 'POST',
    body: {
      email: input.email.trim().toLowerCase(),
      otp: input.otp.trim(),
      code: input.otp.trim(),
    },
  })
  const rec = asRecord(payload)
  return {
    resetToken: readNullableString(rec, 'resetToken', 'reset_token', 'token'),
    message: readString(rec, 'message') || 'Code OTP vérifié.',
  }
}

export async function confirmPasswordReset(input: {
  email: string
  otp: string
  resetToken: string | null
  newPassword: string
}): Promise<string> {
  const payload = await apiRequest<unknown>('/api/investor/password-reset/confirm', {
    method: 'POST',
    body: {
      email: input.email.trim().toLowerCase(),
      otp: input.otp.trim(),
      code: input.otp.trim(),
      resetToken: input.resetToken || undefined,
      reset_token: input.resetToken || undefined,
      newPassword: input.newPassword,
      new_password: input.newPassword,
    },
  })
  return readString(asRecord(payload), 'message') || 'Mot de passe réinitialisé.'
}

export async function lookupInvestorStatus(idOrEmail: string): Promise<InvestorStatusLookup> {
  const payload = await apiRequest<unknown>(
    `/api/investor/status/${encodeURIComponent(idOrEmail.trim())}`,
  )
  const root = asRecord(payload)
  const data = Object.keys(asRecord(root.data)).length > 0 ? asRecord(root.data) : root
  const sharesRaw = data.sharesCount ?? data.shares_count ?? data.shares
  return {
    id: readNullableString(data, 'id', 'investorId', 'investor_id'),
    fullName: readNullableString(data, 'fullName', 'full_name', 'name'),
    email: readNullableString(data, 'email'),
    status: readNullableString(data, 'status', 'accountStatus', 'account_status'),
    sharesCount:
      typeof sharesRaw === 'number' && Number.isFinite(sharesRaw) ? Math.trunc(sharesRaw) : null,
    updatedAt: readNullableString(data, 'updatedAt', 'updated_at'),
  }
}

export async function fetchInvestorWallet(): Promise<InvestorWallet> {
  const payload = await apiRequest<unknown>('/api/investor/wallet', { auth: true })
  const root = asRecord(payload)
  const data =
    Object.keys(asRecord(root.wallet)).length > 0
      ? asRecord(root.wallet)
      : Object.keys(asRecord(root.data)).length > 0
        ? asRecord(root.data)
        : root
  return {
    balanceFcfa: readNumber(data, 0, 'balanceFcfa', 'balance_fcfa', 'balance'),
    availableFcfa: readNumber(data, 0, 'availableFcfa', 'available_fcfa', 'available'),
    investedFcfa: readNumber(data, 0, 'investedFcfa', 'invested_fcfa', 'invested'),
    pendingDepositsFcfa: readNumber(data, 0, 'pendingDepositsFcfa', 'pending_deposits_fcfa'),
    pendingWithdrawalsFcfa: readNumber(data, 0, 'pendingWithdrawalsFcfa', 'pending_withdrawals_fcfa'),
    sharesCount: Math.max(0, Math.trunc(readNumber(data, 0, 'sharesCount', 'shares_count', 'shares'))),
    sharePriceFcfa: readNumber(
      data,
      OFFICIAL_RULES_META.baseSharePriceFcfa,
      'sharePriceFcfa',
      'share_price_fcfa',
    ),
    currency: readString(data, 'currency') || 'FCFA',
  }
}

export async function fetchClauseAcceptances(): Promise<ClauseAcceptance[]> {
  const payload = await apiRequest<unknown>('/api/investor/clause-acceptances', { auth: true })
  const root = asRecord(payload)
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray(root.acceptances)
      ? root.acceptances
      : Array.isArray(root.data)
        ? root.data
        : []
  return list.map((item) => {
    const r = asRecord(item)
    return {
      id: readString(r, 'id'),
      clauseVersion: readString(r, 'clauseVersion', 'clause_version', 'version'),
      clauseDigest: readString(r, 'clauseDigest', 'clause_digest', 'clauseHash', 'clause_hash', 'sha256'),
      acceptedAt: readString(r, 'acceptedAt', 'accepted_at', 'createdAt', 'created_at'),
    }
  })
}

export async function acceptOfficialClause(
  clauseVersion = OFFICIAL_CLAUSE_VERSION,
  clauseText = OFFICIAL_CLAUSE_TEXT,
): Promise<ClauseAcceptance> {
  const clauseDigest = await computeSha256Hex(clauseText)
  const payload = await apiRequest<unknown>('/api/investor/clause-acceptances', {
    method: 'POST',
    auth: true,
    idempotent: true,
    body: {
      clauseVersion,
      clause_version: clauseVersion,
      clauseDigest,
      clause_digest: clauseDigest,
      clauseHash: clauseDigest,
      sha256: clauseDigest,
      documentName: OFFICIAL_RULES_FILE,
    },
  })
  const root = asRecord(payload)
  const data = Object.keys(asRecord(root.acceptance)).length > 0 ? asRecord(root.acceptance) : root
  return {
    id: readString(data, 'id') || clauseDigest.slice(0, 12),
    clauseVersion: readString(data, 'clauseVersion', 'clause_version') || clauseVersion,
    clauseDigest: readString(data, 'clauseDigest', 'clause_digest', 'clauseHash', 'sha256') || clauseDigest,
    acceptedAt:
      readString(data, 'acceptedAt', 'accepted_at', 'createdAt', 'created_at') ||
      new Date().toISOString(),
  }
}

export async function fetchShareSubscriptions(): Promise<ShareSubscription[]> {
  const payload = await apiRequest<unknown>('/api/investor/subscriptions', { auth: true })
  const root = asRecord(payload)
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray(root.subscriptions)
      ? root.subscriptions
      : Array.isArray(root.data)
        ? root.data
        : []
  return list.map((item) => {
    const r = asRecord(item)
    const shares = Math.max(0, Math.trunc(readNumber(r, 0, 'shares', 'quantity', 'parts')))
    const unitPriceFcfa = readNumber(
      r,
      OFFICIAL_RULES_META.baseSharePriceFcfa,
      'unitPriceFcfa',
      'unit_price_fcfa',
    )
    return {
      id: readString(r, 'id'),
      offerId: readNullableString(r, 'offerId', 'offer_id'),
      offerTitle: readNullableString(r, 'offerTitle', 'offer_title'),
      shares,
      unitPriceFcfa,
      totalFcfa: readNumber(r, shares * unitPriceFcfa, 'totalFcfa', 'total_fcfa', 'amountFcfa'),
      status: readString(r, 'status') || 'pending_payment',
      createdAt: readNullableString(r, 'createdAt', 'created_at'),
    }
  })
}

export async function subscribeShares(input: {
  offerId?: string
  shares: number
  unitPriceFcfa: number
  paymentMethod?: 'wallet' | 'mobile_money'
  paymentReference?: string
}): Promise<ShareSubscription> {
  const shares = Math.max(1, Math.trunc(input.shares))
  const totalFcfa = shares * input.unitPriceFcfa
  const payload = await apiRequest<unknown>('/api/investor/subscribe-shares', {
    method: 'POST',
    auth: true,
    idempotent: true,
    body: {
      offerId: input.offerId || undefined,
      offer_id: input.offerId || undefined,
      shares,
      quantity: shares,
      unitPriceFcfa: input.unitPriceFcfa,
      unit_price_fcfa: input.unitPriceFcfa,
      totalFcfa,
      total_fcfa: totalFcfa,
      paymentMethod: input.paymentMethod || 'wallet',
      paymentReference: input.paymentReference?.trim() || undefined,
    },
  })
  const root = asRecord(payload)
  const data = Object.keys(asRecord(root.subscription)).length > 0 ? asRecord(root.subscription) : root
  return {
    id: readString(data, 'id') || createIdempotencyKey(),
    offerId: input.offerId ?? null,
    shares: Math.max(1, Math.trunc(readNumber(data, shares, 'shares', 'quantity'))),
    unitPriceFcfa: readNumber(data, input.unitPriceFcfa, 'unitPriceFcfa', 'unit_price_fcfa'),
    totalFcfa: readNumber(data, totalFcfa, 'totalFcfa', 'total_fcfa'),
    status: readString(data, 'status') || 'pending_payment',
    createdAt: readNullableString(data, 'createdAt', 'created_at'),
  }
}

export async function submitFundRequest(input: {
  type: 'deposit' | 'withdrawal'
  amountFcfa: number
  channel: string
  reference: string
  note?: string
}): Promise<FundRequestRecord> {
  const payload = await apiRequest<unknown>('/api/investor/fund-requests', {
    method: 'POST',
    auth: true,
    idempotent: true,
    body: {
      type: input.type,
      amountFcfa: input.amountFcfa,
      amount_fcfa: input.amountFcfa,
      channel: input.channel.trim(),
      reference: input.reference.trim(),
      note: input.note?.trim() || undefined,
    },
  })
  const root = asRecord(payload)
  const data = Object.keys(asRecord(root.request)).length > 0 ? asRecord(root.request) : root
  return {
    id: readString(data, 'id') || createIdempotencyKey(),
    type: input.type,
    amountFcfa: readNumber(data, input.amountFcfa, 'amountFcfa', 'amount_fcfa'),
    channel: readString(data, 'channel') || input.channel,
    reference: readString(data, 'reference') || input.reference,
    status: readString(data, 'status') || 'pending',
    createdAt: readNullableString(data, 'createdAt', 'created_at'),
  }
}

export async function fetchMessages(): Promise<InvestorMessage[]> {
  const payload = await apiRequest<unknown>('/api/messages', { auth: true })
  const root = asRecord(payload)
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray(root.messages)
      ? root.messages
      : Array.isArray(root.data)
        ? root.data
        : []
  return list.map((item, idx) => {
    const r = asRecord(item)
    return {
      id: readString(r, 'id') || `msg-${idx}`,
      subject: readString(r, 'subject', 'title') || 'Message',
      content: readString(r, 'content', 'body', 'message'),
      kind: readString(r, 'kind', 'type') === 'custom_order' ? 'custom_order' : 'message',
      status: readString(r, 'status') || 'pending',
      createdAt: readNullableString(r, 'createdAt', 'created_at'),
    }
  })
}

export async function sendMessage(input: {
  subject: string
  content: string
  kind: 'message' | 'custom_order'
}): Promise<InvestorMessage> {
  const payload = await apiRequest<unknown>('/api/messages', {
    method: 'POST',
    auth: true,
    idempotent: true,
    body: {
      subject: input.subject.trim(),
      content: input.content.trim(),
      kind: input.kind,
    },
  })
  const root = asRecord(payload)
  const data = Object.keys(asRecord(root.message)).length > 0 ? asRecord(root.message) : root
  return {
    id: readString(data, 'id') || createIdempotencyKey(),
    subject: readString(data, 'subject') || input.subject.trim(),
    content: readString(data, 'content', 'message') || input.content.trim(),
    kind: input.kind,
    status: readString(data, 'status') || 'pending',
    createdAt: readNullableString(data, 'createdAt', 'created_at') || new Date().toISOString(),
  }
}
