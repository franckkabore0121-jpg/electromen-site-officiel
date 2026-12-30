import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  MONITORED_OPTIONAL_TABLES,
  REAL_BOUTIQUES_ALLOWLIST,
  applySecurityHeaders,
  getAdminApiKeyStatus,
  getAdminAppSupabaseAdmin,
  getAdminAppSupabaseConfigError,
  getAdminWebhookConfig,
  getBridgeKeyStatus,
  getSupabaseAdmin,
  getSupabaseConfigError,
  isAdminApiKeyAuthorized,
  isAuthRequired,
  isDualBridgeAuthorized,
  isMasterCodeConfigured,
  isPgrst205Error,
  isPrimaryAdminPasswordConfigured,
  sendJson,
} from './_shared.js'

const ACTIVE_ENDPOINTS = [
  '/api/gestion/health',
  '/api/gestion/decisions',
  '/api/gestion/managers',
  '/api/gestion/logs',
  '/api/gestion/investors',
  '/api/gestion/products',
  '/api/gestion/finance',
  '/api/gestion/stocks',
  '/api/gestion/treasury',
  '/api/gestion/sync/investor',
  '/api/gestion/auth/status',
  '/api/gestion/auth/login',
  '/api/gestion/auth/me',
  '/api/gestion/investments/decision',
  '/api/gestion/orders/status',
  '/api/gestion/payments/action',
] as const

const PROBED_CORE_TABLES = [
  ...MONITORED_OPTIONAL_TABLES,
  'audit_logs',
  'finance_operations',
  'finance_lots',
  'finance_coefficient_snapshots',
  'finance_payments',
  'finance_ledger_entries',
  'gestion_stock_movements',
  'gestion_treasury_entries',
] as const

/**
 * Diagnostic JSON endpoint to verify Vercel serverless deployment,
 * dual-base key bridge, single public.audit_logs table, and explicit PGRST205 status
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
    const bridgeKeyStatus = getBridgeKeyStatus()
    const hasAuthHeader =
      typeof req.headers.authorization === 'string' && req.headers.authorization.trim().length > 0
    const adminApiKeyValid = hasAuthHeader ? isAdminApiKeyAuthorized(req) : null
    const bridgeKeyValid = hasAuthHeader ? isDualBridgeAuthorized(req) : null

    const siteSupabaseError = getSupabaseConfigError()
    const siteSupabase = getSupabaseAdmin()
    const adminAppSupabaseError = getAdminAppSupabaseConfigError()
    const adminAppSupabase = getAdminAppSupabaseAdmin()
    const adminWebhookConfigured = getAdminWebhookConfig() !== null

    let supabaseReachable = false
    let supabaseCheckError: string | null = siteSupabaseError
    const missingTables: Array<{ table: string; code: string; message: string }> = []
    const tableStatus: Record<string, 'ok' | 'missing_pgrst205' | 'error'> = {}

    if (siteSupabase) {
      const probe = await siteSupabase
        .from('orders')
        .select('id', { head: true, count: 'exact' })
      if (!probe.error) {
        supabaseReachable = true
        supabaseCheckError = null
      } else {
        supabaseCheckError = probe.error.message
      }

      for (const table of PROBED_CORE_TABLES) {
        const resProbe = await siteSupabase
          .from(table)
          .select('*', { head: true, count: 'exact' })
        if (!resProbe.error) {
          tableStatus[table] = 'ok'
        } else if (isPgrst205Error(resProbe.error)) {
          tableStatus[table] = 'missing_pgrst205'
          missingTables.push({
            table,
            code: resProbe.error.code ?? 'PGRST205',
            message: resProbe.error.message,
          })
        } else {
          tableStatus[table] = 'error'
        }
      }
    }

    let adminAppReachable: boolean | null = null
    if (adminAppSupabase) {
      const adminProbe = await adminAppSupabase
        .from('audit_logs')
        .select('id', { head: true, count: 'exact' })
      adminAppReachable = !adminProbe.error
    }

    const ok = adminApiKeyStatus === 'configured' && supabaseReachable
    sendJson(res, ok ? 200 : 503, {
      ok,
      authRequired: isAuthRequired(),
      boutiquesScope: REAL_BOUTIQUES_ALLOWLIST,
      adminApiKeyStatus,
      bridgeKeyStatus,
      ...(adminApiKeyValid !== null ? { adminApiKeyValid } : {}),
      ...(bridgeKeyValid !== null ? { bridgeKeyValid } : {}),
      masterCodeConfigured: isMasterCodeConfigured(),
      primaryAdminPasswordConfigured: isPrimaryAdminPasswordConfigured(),
      supabaseConfigured: siteSupabaseError === null,
      supabaseReachable,
      ...(supabaseCheckError ? { supabaseError: supabaseCheckError } : {}),
      dualBaseBridge: {
        adminAppSupabaseConfigured: adminAppSupabase !== null,
        adminAppSupabaseError,
        adminAppReachable,
        adminWebhookConfigured,
        auditTable: 'public.audit_logs',
      },
      tableStatus,
      missingTables,
      endpoints: ACTIVE_ENDPOINTS,
    })
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error: err instanceof Error ? err.message : 'Erreur interne du diagnostic.',
    })
  }
}
