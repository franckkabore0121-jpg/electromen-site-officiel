import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  applySecurityHeaders,
  getAdminAppSupabaseAdmin,
  getSupabaseAdmin,
  getSupabaseConfigError,
  isPgrst205Error,
  resolveGestionActor,
  sendJson,
} from './_shared.js'

const GESTION_FINANCE_AUDIT_ENTITIES = [
  'finance_operation',
  'finance_lot',
  'finance_coefficient_snapshot',
  'finance_payment',
  'finance_ledger',
  'finance_ledger_entry',
  'stock_movement',
  'stock',
  'sale',
  'treasury_entry',
  'investment',
  'investor',
  'payment',
  'dividend',
  'order',
] as const

const ALLOWED_ENTITY_SET = new Set<string>(GESTION_FINANCE_AUDIT_ENTITIES)
const EXCLUDED_ACTION_RE = /^(auth|login|logout|session|manager|role|account|user)_/i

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
    const siteSupabase = getSupabaseAdmin()
    const adminAppSupabase = getAdminAppSupabaseAdmin()
    const auditClient = adminAppSupabase ?? siteSupabase

    if (!auditClient) {
      sendJson(res, 503, {
        error:
          getSupabaseConfigError() ||
          'Variables serveur SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY non configurées.',
      })
      return
    }

    const auth = await resolveGestionActor(req, undefined, siteSupabase)
    if (auth.authorized === false) {
      sendJson(res, auth.status, { error: auth.error })
      return
    }

    const url = new URL(req.url ?? '/', 'http://localhost')
    const entity = (url.searchParams.get('entity') ?? url.searchParams.get('entity_type'))?.trim()
    const source = url.searchParams.get('source')?.trim()
    const rawLimit = Number(url.searchParams.get('limit') ?? '100')
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 200) : 100

    // Never expose global connection/account/role audit logs inside /gestion.
    if (entity && !ALLOWED_ENTITY_SET.has(entity)) {
      sendJson(res, 200, {
        ok: true,
        scope: 'gestion_finance',
        sourceDatabase: adminAppSupabase ? 'admin_app_supabase' : 'site_supabase',
        logs: [],
        missingTables: [],
      })
      return
    }

    let query = auditClient
      .from('audit_logs')
      .select('id, admin_email, action, entity, entity_id, details, created_at')
      .in('entity', entity ? [entity] : [...GESTION_FINANCE_AUDIT_ENTITIES])
      .order('created_at', { ascending: false })
      .limit(limit)

    if (source) query = query.filter('details->>source', 'eq', source)

    const { data, error } = await query
    if (error) {
      if (isPgrst205Error(error)) {
        sendJson(res, 200, {
          ok: true,
          scope: 'gestion_finance',
          sourceDatabase: adminAppSupabase ? 'admin_app_supabase' : 'site_supabase',
          logs: [],
          missingTables: [
            {
              table: 'audit_logs',
              code: error.code ?? 'PGRST205',
              message: error.message,
            },
          ],
        })
        return
      }
      sendJson(res, 502, {
        error: error.message,
        code: error.code ?? null,
        hint: error.code === '42501' ? 'Politique RLS manquante ou insuffisante sur public.audit_logs.' : null,
      })
      return
    }

    const scopedLogs = (data ?? []).filter((row) => {
      const action = typeof row.action === 'string' ? row.action : ''
      const ent = typeof row.entity === 'string' ? row.entity : ''
      return ALLOWED_ENTITY_SET.has(ent) && !EXCLUDED_ACTION_RE.test(action)
    })

    sendJson(res, 200, {
      ok: true,
      scope: 'gestion_finance',
      sourceDatabase: adminAppSupabase ? 'admin_app_supabase' : 'site_supabase',
      logs: scopedLogs,
      missingTables: [],
    })
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Erreur interne du journal d’audit.',
    })
  }
}
