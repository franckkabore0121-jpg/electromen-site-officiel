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

    let query = auditClient
      .from('audit_logs')
      .select('id, admin_email, action, entity, entity_id, details, created_at')
      .order('created_at', { ascending: false })
      .limit(limit)

    if (entity) query = query.eq('entity', entity)
    if (source) query = query.filter('details->>source', 'eq', source)

    const { data, error } = await query
    if (error) {
      if (isPgrst205Error(error)) {
        sendJson(res, 200, {
          ok: true,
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
      sendJson(res, 502, { error: error.message, code: error.code ?? null })
      return
    }

    sendJson(res, 200, {
      ok: true,
      sourceDatabase: adminAppSupabase ? 'admin_app_supabase' : 'site_supabase',
      logs: data ?? [],
      missingTables: [],
    })
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Erreur interne du journal d’audit.',
    })
  }
}
