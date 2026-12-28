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
  view_orders: boolean
  manage_orders: boolean
  view_payments: boolean
}

export type PermissionKey = keyof GestionPermissions

export const PERMISSION_KEYS: readonly PermissionKey[] = [
  'view_investments',
  'confirm_investments',
  'view_orders',
  'manage_orders',
  'view_payments',
]

export const DEFAULT_GESTION_PERMISSIONS: GestionPermissions = {
  view_investments: true,
  confirm_investments: true,
  view_orders: true,
  manage_orders: true,
  view_payments: true,
}

export const AVAILABLE_EXTRA_ROLES = [
  'admin_support',
  'stock_manager',
  'academy_editor',
  'finance_auditor',
] as const

export const INVESTMENT_TABLES_ALLOWLIST = [
  'investments',
  'investment_operations',
  'share_subscriptions',
  'fund_requests',
] as const

export type AllowedInvestmentTable = (typeof INVESTMENT_TABLES_ALLOWLIST)[number]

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
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 12, // 12 hours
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

function constantTimeMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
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

export function resolveGestionActor(
  req: IncomingMessage,
  requiredPermission?: PermissionKey,
): { authorized: true; actor: SessionPayload } | { authorized: false; status: number; error: string } {
  if (isAdminApiKeyAuthorized(req)) {
    return {
      authorized: true,
      actor: {
        sub: 'admin_api',
        email: 'admin@electromen',
        fullName: 'Administrateur',
        role: 'admin',
        extraRoles: [],
        permissions: { ...DEFAULT_GESTION_PERMISSIONS },
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
    }
  }

  const session = getAuthenticatedSession(req)
  if (session) {
    if (
      requiredPermission &&
      session.role !== 'admin' &&
      !session.permissions[requiredPermission]
    ) {
      return {
        authorized: false,
        status: 403,
        error: `Permission manquante : ${requiredPermission}.`,
      }
    }
    return { authorized: true, actor: session }
  }

  if (!isAuthRequired()) {
    return {
      authorized: true,
      actor: {
        sub: 'gestion_test_mode',
        email: 'gestion-test@electromen',
        fullName: 'Gestionnaire (Mode test)',
        role: 'gestion',
        extraRoles: [],
        permissions: { ...DEFAULT_GESTION_PERMISSIONS },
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

export function getSupabaseAdmin(): SupabaseClient | null {
  const url =
    process.env.SUPABASE_URL?.trim() ||
    process.env.VITE_SITE_SUPABASE_URL?.trim() ||
    ''
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || ''
  if (!url || !serviceKey) return null
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export function normalizePermissions(raw: unknown): GestionPermissions {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  return {
    view_investments:
      typeof source.view_investments === 'boolean'
        ? source.view_investments
        : DEFAULT_GESTION_PERMISSIONS.view_investments,
    confirm_investments:
      typeof source.confirm_investments === 'boolean'
        ? source.confirm_investments
        : DEFAULT_GESTION_PERMISSIONS.confirm_investments,
    view_orders:
      typeof source.view_orders === 'boolean'
        ? source.view_orders
        : DEFAULT_GESTION_PERMISSIONS.view_orders,
    manage_orders:
      typeof source.manage_orders === 'boolean'
        ? source.manage_orders
        : DEFAULT_GESTION_PERMISSIONS.manage_orders,
    view_payments:
      typeof source.view_payments === 'boolean'
        ? source.view_payments
        : DEFAULT_GESTION_PERMISSIONS.view_payments,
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
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  const allowedOrigin = process.env.GESTION_ALLOWED_ORIGIN?.trim()
  const origin = req.headers.origin
  if (allowedOrigin && origin === allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS')
  }
}

export function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status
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
