import {
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export interface ApiResponse extends ServerResponse {
  status(code: number): ApiResponse
  json(body: unknown): ApiResponse
}

export interface GestionPermissions {
  view_investments: boolean
  confirm_investments: boolean
  view_investors: boolean
  view_orders: boolean
  manage_orders: boolean
  view_payments: boolean
  confirm_training_payments: boolean
  confirm_client_payments: boolean
  confirm_investor_payments: boolean
  manage_dividends: boolean
  /** Strictement false par défaut : seul l'admin principal peut l'autoriser explicitement. */
  manage_products: boolean
}

export type PermissionKey = keyof GestionPermissions

export const PERMISSION_KEYS: readonly PermissionKey[] = [
  'view_investments',
  'confirm_investments',
  'view_investors',
  'view_orders',
  'manage_orders',
  'view_payments',
  'confirm_training_payments',
  'confirm_client_payments',
  'confirm_investor_payments',
  'manage_dividends',
  'manage_products',
]

export const DEFAULT_GESTION_PERMISSIONS: GestionPermissions = {
  view_investments: true,
  confirm_investments: true,
  view_investors: true,
  view_orders: true,
  manage_orders: true,
  view_payments: true,
  confirm_training_payments: true,
  confirm_client_payments: true,
  confirm_investor_payments: true,
  manage_dividends: true,
  manage_products: false,
}

export const AVAILABLE_EXTRA_ROLES = [
  'admin_support',
  'stock_manager',
  'academy_editor',
  'finance_auditor',
  'investor_manager',
  'training_manager',
  'dividend_manager',
] as const

export const INVESTMENT_TABLES_ALLOWLIST = [
  'investments',
  'investment_operations',
  'share_subscriptions',
  'fund_requests',
] as const

export type AllowedInvestmentTable = (typeof INVESTMENT_TABLES_ALLOWLIST)[number]

export const PAYMENT_TABLES_ALLOWLIST = [
  'orders',
  'payments',
  'client_payments',
  'training_payments',
  'formation_payments',
  'investments',
  'investment_operations',
  'share_subscriptions',
  'fund_requests',
  'dividend_distributions',
  'dividends',
] as const

export type AllowedPaymentTable = (typeof PAYMENT_TABLES_ALLOWLIST)[number]

export const PAYMENT_CATEGORIES_ALLOWLIST = [
  'training',
  'client',
  'investor',
  'dividend',
] as const

export type AllowedPaymentCategory = (typeof PAYMENT_CATEGORIES_ALLOWLIST)[number]

export const PAYMENT_ACTIONS_ALLOWLIST = [
  'confirm_payment',
  'approve_payment',
  'reject_payment',
  'share_dividend',
] as const

export type AllowedPaymentAction = (typeof PAYMENT_ACTIONS_ALLOWLIST)[number]

export const CATEGORY_REQUIRED_PERMISSION: Record<AllowedPaymentCategory, PermissionKey> = {
  training: 'confirm_training_payments',
  client: 'confirm_client_payments',
  investor: 'confirm_investor_payments',
  dividend: 'manage_dividends',
}

export const CATEGORY_TABLES_ALLOWLIST: Record<AllowedPaymentCategory, readonly AllowedPaymentTable[]> = {
  training: ['training_payments', 'formation_payments', 'payments'],
  client: ['orders', 'client_payments', 'payments'],
  investor: ['investments', 'investment_operations', 'share_subscriptions', 'fund_requests', 'payments'],
  dividend: ['dividend_distributions', 'dividends', 'payments'],
}

export const ORDER_STATUS_ALLOWLIST = [
  'pending',
  'confirmed',
  'completed',
  'cancelled',
] as const

export type AllowedOrderStatus = (typeof ORDER_STATUS_ALLOWLIST)[number]

export interface SessionPayload {
  sub: string
  email: string
  fullName: string | null
  role: string
  extraRoles: string[]
  permissions: GestionPermissions
  exp: number
}

const EPHEMERAL_SESSION_SECRET = randomBytes(32).toString('hex')

export function isAuthRequired(): boolean {
  return process.env.GESTION_AUTH_REQUIRED === 'true'
}

function getSessionSecret(): string {
  const configured = process.env.GESTION_SESSION_SECRET?.trim()
  return configured && configured.length >= 16 ? configured : EPHEMERAL_SESSION_SECRET
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(password, salt, 64).toString('hex')
  return `scrypt$${salt}$${derived}`
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !password) return false
  const parts = storedHash.split('$')
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false
  const [, salt, expectedHex] = parts
  if (!salt || !expectedHex) return false

  try {
    const derived = scryptSync(password, salt, 64)
    const expected = Buffer.from(expectedHex, 'hex')
    return derived.length === expected.length && timingSafeEqual(derived, expected)
  } catch {
    return false
  }
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 12,
  }
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url')
  const sig = createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url')
  return `${encoded}.${sig}`
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [encoded, providedSig] = parts
  if (!encoded || !providedSig) return null

  const expectedSig = createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url')
  const providedBuf = Buffer.from(providedSig)
  const expectedBuf = Buffer.from(expectedSig)
  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
    return null
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload
    if (!parsed || typeof parsed.sub !== 'string' || typeof parsed.exp !== 'number') {
      return null
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null
    return parsed
  } catch {
    return null
  }
}

function extractBearer(req: IncomingMessage): string | null {
  const header = req.headers.authorization
  if (typeof header !== 'string') return null
  const match = /^Bearer\s+([^\s]+)$/i.exec(header.trim())
  return match ? match[1] : null
}

export function constantTimeMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

export function isMasterCodeConfigured(): boolean {
  const expected = process.env.GESTION_MASTER_CODE?.trim() ?? ''
  return expected.length >= 4
}

export function verifyMasterCode(provided: string): boolean {
  const expected = process.env.GESTION_MASTER_CODE?.trim() ?? ''
  if (expected.length < 4 || !provided.trim()) return false
  return constantTimeMatch(provided.trim(), expected)
}

export function isPrimaryAdminPasswordConfigured(): boolean {
  const expected = process.env.GESTION_ADMIN_PASSWORD?.trim() ?? ''
  return expected.length >= 6
}

export function verifyPrimaryAdminPassword(provided: string): boolean {
  const expected = process.env.GESTION_ADMIN_PASSWORD?.trim() ?? ''
  if (expected.length < 6 || !provided) return false
  return constantTimeMatch(provided, expected)
}

export function getAdminApiKeyStatus(): 'configured' | 'missing' | 'too_short' {
  const expected = process.env.GESTION_ADMIN_API_KEY?.trim() ?? ''
  if (!expected) return 'missing'
  if (expected.length < 16) return 'too_short'
  return 'configured'
}

export function isAdminApiKeyAuthorized(req: IncomingMessage): boolean {
  const expected = process.env.GESTION_ADMIN_API_KEY?.trim()
  if (!expected || expected.length < 16) return false
  const bearer = extractBearer(req)
  if (!bearer) return false
  return constantTimeMatch(bearer, expected)
}

export function getAuthenticatedSession(req: IncomingMessage): SessionPayload | null {
  const bearer = extractBearer(req)
  if (!bearer) return null
  return verifySessionToken(bearer)
}

export function normalizePermissions(raw: unknown): GestionPermissions {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const readBool = (key: PermissionKey): boolean =>
    typeof source[key] === 'boolean' ? (source[key] as boolean) : DEFAULT_GESTION_PERMISSIONS[key]

  return {
    view_investments: readBool('view_investments'),
    confirm_investments: readBool('confirm_investments'),
    view_investors: readBool('view_investors'),
    view_orders: readBool('view_orders'),
    manage_orders: readBool('manage_orders'),
    view_payments: readBool('view_payments'),
    confirm_training_payments: readBool('confirm_training_payments'),
    confirm_client_payments: readBool('confirm_client_payments'),
    confirm_investor_payments: readBool('confirm_investor_payments'),
    manage_dividends: readBool('manage_dividends'),
    // Catalog editing is strictly forbidden unless explicitly true.
    manage_products: source.manage_products === true,
  }
}

export function getAdminPermissions(): GestionPermissions {
  return {
    view_investments: true,
    confirm_investments: true,
    view_investors: true,
    view_orders: true,
    manage_orders: true,
    view_payments: true,
    confirm_training_payments: true,
    confirm_client_payments: true,
    confirm_investor_payments: true,
    manage_dividends: true,
    manage_products: true,
  }
}

export async function resolveGestionActor(
  req: IncomingMessage,
  requiredPermission?: PermissionKey,
  supabase?: SupabaseClient | null,
): Promise<{ authorized: true; actor: SessionPayload } | { authorized: false; status: number; error: string }> {
  if (isAdminApiKeyAuthorized(req)) {
    return {
      authorized: true,
      actor: {
        sub: 'admin_api',
        email: 'admin@electromen',
        fullName: 'Administrateur principal',
        role: 'super_admin',
        extraRoles: [],
        permissions: getAdminPermissions(),
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
    }
  }

  const session = getAuthenticatedSession(req)
  if (session) {
    let liveActor: SessionPayload = {
      ...session,
      permissions: normalizePermissions(session.permissions),
    }

    // Re-read live role, active flag & permissions pushed by the main admin from mobile.
    if (supabase && isValidUuid(session.sub)) {
      const { data, error } = await supabase
        .from('gestion_managers')
        .select('id, email, full_name, role, extra_roles, permissions, is_active')
        .eq('id', session.sub)
        .maybeSingle()

      if (!error) {
        if (!data || data.is_active === false) {
          return {
            authorized: false,
            status: 401,
            error: 'Ce compte gestionnaire a été désactivé par l’administrateur principal.',
          }
        }
        liveActor = {
          ...liveActor,
          email: String(data.email ?? liveActor.email),
          fullName: typeof data.full_name === 'string' ? data.full_name : null,
          role: typeof data.role === 'string' ? data.role : 'gestion',
          extraRoles: Array.isArray(data.extra_roles)
            ? data.extra_roles.filter((r): r is string => typeof r === 'string')
            : [],
          permissions: normalizePermissions(data.permissions),
        }
      }
    }

    const isSuperAdmin = liveActor.role === 'super_admin' || liveActor.role === 'admin'
    if (requiredPermission && !isSuperAdmin && !liveActor.permissions[requiredPermission]) {
      return {
        authorized: false,
        status: 403,
        error:
          requiredPermission === 'manage_products'
            ? 'Action bloquée : un gestionnaire ne peut pas créer, publier ou modifier le catalogue produits sans autorisation explicite de l’administrateur principal.'
            : `Permission manquante (${requiredPermission}) : contactez l’administrateur principal.`,
      }
    }
    return { authorized: true, actor: liveActor }
  }

  if (!isAuthRequired()) {
    const testPermissions: GestionPermissions = { ...DEFAULT_GESTION_PERMISSIONS }
    if (requiredPermission && !testPermissions[requiredPermission]) {
      return {
        authorized: false,
        status: 403,
        error:
          requiredPermission === 'manage_products'
            ? 'Action bloquée : un gestionnaire ne peut pas créer, publier ou modifier le catalogue produits sans autorisation explicite de l’administrateur principal.'
            : `Permission manquante (${requiredPermission}).`,
      }
    }
    return {
      authorized: true,
      actor: {
        sub: 'gestion_test_mode',
        email: 'gestion-test@electromen',
        fullName: 'Gestionnaire (Mode test)',
        role: 'gestion',
        extraRoles: [],
        permissions: testPermissions,
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
    }
  }

  return {
    authorized: false,
    status: 401,
    error: 'Authentification requise pour accéder à /gestion.',
  }
}

export function getSupabaseConfigError(): string | null {
  const url =
    process.env.SUPABASE_URL?.trim() ||
    process.env.VITE_SITE_SUPABASE_URL?.trim() ||
    ''
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || ''

  if (!url) {
    return 'Variable serveur SUPABASE_URL manquante.'
  }
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return 'Variable serveur SUPABASE_URL invalide (protocole http/https requis).'
    }
  } catch {
    return 'Variable serveur SUPABASE_URL malformée.'
  }
  if (!serviceKey) {
    return 'Variable serveur SUPABASE_SERVICE_ROLE_KEY manquante.'
  }
  return null
}

export function getSupabaseAdmin(): SupabaseClient | null {
  if (getSupabaseConfigError() !== null) return null
  const url =
    process.env.SUPABASE_URL?.trim() ||
    process.env.VITE_SITE_SUPABASE_URL?.trim() ||
    ''
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || ''
  try {
    return createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  } catch {
    return null
  }
}

export function sanitizeManagerRow(row: Record<string, unknown>) {
  return {
    id: String(row.id ?? ''),
    email: String(row.email ?? ''),
    full_name: typeof row.full_name === 'string' ? row.full_name : null,
    role: typeof row.role === 'string' ? row.role : 'gestion',
    extra_roles: Array.isArray(row.extra_roles)
      ? row.extra_roles.filter((r): r is string => typeof r === 'string')
      : [],
    permissions: normalizePermissions(row.permissions),
    is_active: row.is_active !== false,
    created_at: typeof row.created_at === 'string' ? row.created_at : null,
    updated_at: typeof row.updated_at === 'string' ? row.updated_at : null,
  }
}

export function applySecurityHeaders(req: IncomingMessage, res: ServerResponse): void {
  if (!res.headersSent) {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('X-Content-Type-Options', 'nosniff')
  }
  const allowedOrigin = process.env.GESTION_ALLOWED_ORIGIN?.trim()
  const origin = req.headers.origin
  if (allowedOrigin && origin === allowedOrigin && !res.headersSent) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS')
  }
}

export function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  if (res.writableEnded) return
  if (!res.headersSent) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.statusCode = status
  }
  res.end(JSON.stringify(payload))
}

export async function readJsonBody(req: IncomingMessage, maxBytes = 65536): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > maxBytes) {
        reject(new Error('Requête trop volumineuse.'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim()
      if (!raw) {
        resolve({})
        return
      }
      try {
        const parsed = JSON.parse(raw) as unknown
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new Error('Corps JSON invalide.'))
          return
        }
        resolve(parsed as Record<string, unknown>)
      } catch {
        reject(new Error('Format JSON invalide.'))
      }
    })
    req.on('error', (err) => reject(err))
  })
}

export async function writeAuditLog(
  client: SupabaseClient,
  entry: {
    actor_id?: string | null
    actor_email?: string | null
    actor_role?: string | null
    action: string
    entity_type: string
    entity_id?: string | null
    source: 'gestion_web' | 'admin_mobile' | 'system'
    summary: string
    metadata?: Record<string, unknown>
  },
): Promise<void> {
  const { error } = await client.from('gestion_audit_logs').insert({
    actor_id: entry.actor_id ?? null,
    actor_email: entry.actor_email ?? null,
    actor_role: entry.actor_role ?? 'gestion',
    action: entry.action,
    entity_type: entry.entity_type,
    entity_id: entry.entity_id ?? null,
    source: entry.source,
    summary: entry.summary,
    metadata: entry.metadata ?? {},
  })
  if (error) {
    console.error('Échec d’écriture du journal gestion_audit_logs:', error.message)
  }
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 180
}

export function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}
