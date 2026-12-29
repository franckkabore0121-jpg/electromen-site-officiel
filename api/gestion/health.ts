import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  applySecurityHeaders,
  getAdminApiKeyStatus,
  getSupabaseAdmin,
  getSupabaseConfigError,
  isAdminApiKeyAuthorized,
  isAuthRequired,
  isMasterCodeConfigured,
  isPrimaryAdminPasswordConfigured,
  sendJson,
} from './_shared'

const ACTIVE_ENDPOINTS = [
  '/api/gestion/health',
  '/api/gestion/decisions',
  '/api/gestion/managers',
  '/api/gestion/logs',
  '/api/gestion/investors',
  '/api/gestion/products',
  '/api/gestion/auth/status',
  '/api/gestion/auth/login',
  '/api/gestion/auth/me',
  '/api/gestion/investments/decision',
  '/api/gestion/orders/status',
  '/api/gestion/payments/action',
] as const

/**
 * Diagnostic JSON endpoint to verify Vercel serverless deployment,
 * GESTION_ADMIN_API_KEY configuration, and Supabase connectivity
 * without exposing any secret value.
 */
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  applySecurityHeaders(req, res)

  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS')
    sendJson(res, 405, { error: 'Méthode non autorisée.' })
    return
  }

  try {
    const adminApiKeyStatus = getAdminApiKeyStatus()
    const hasAuthHeader = typeof req.headers.authorization === 'string' && req.headers.authorization.trim().length > 0
    const adminApiKeyValid = hasAuthHeader ? isAdminApiKeyAuthorized(req) : null

    const supabaseError = getSupabaseConfigError()
    const supabase = getSupabaseAdmin()
    let supabaseReachable = false
    let supabaseCheckError: string | null = supabaseError

    if (supabase) {
      const probe = await supabase
        .from('orders')
        .select('id', { head: true, count: 'exact' })
      if (!probe.error) {
        supabaseReachable = true
        supabaseCheckError = null
      } else {
        supabaseCheckError = probe.error.message
      }
    }

    const ok = adminApiKeyStatus === 'configured' && supabaseReachable
    sendJson(res, ok ? 200 : 503, {
      ok,
      authRequired: isAuthRequired(),
      adminApiKeyStatus,
      ...(adminApiKeyValid !== null ? { adminApiKeyValid } : {}),
      masterCodeConfigured: isMasterCodeConfigured(),
      primaryAdminPasswordConfigured: isPrimaryAdminPasswordConfigured(),
      supabaseConfigured: supabaseError === null,
      supabaseReachable,
      ...(supabaseCheckError ? { supabaseError: supabaseCheckError } : {}),
      endpoints: ACTIVE_ENDPOINTS,
    })
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error: err instanceof Error ? err.message : 'Erreur interne du diagnostic.',
    })
  }
}
