import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  applySecurityHeaders,
  getSupabaseAdmin,
  getSupabaseConfigError,
  resolveGestionActor,
  sendJson,
} from './_shared'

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
    const supabase = getSupabaseAdmin()
    if (!supabase) {
      sendJson(res, 503, {
        error:
          getSupabaseConfigError() ||
          'Variables serveur SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY non configurées.',
      })
      return
    }

    const auth = await resolveGestionActor(req, undefined, supabase)
    if (!auth.authorized) {
      sendJson(res, auth.status, { error: auth.error })
      return
    }

    const url = new URL(req.url ?? '/', 'http://localhost')
    const entityType = url.searchParams.get('entity_type')?.trim()
    const source = url.searchParams.get('source')?.trim()
    const rawLimit = Number(url.searchParams.get('limit') ?? '100')
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 200) : 100

    let query = supabase
      .from('gestion_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit)

    if (entityType) query = query.eq('entity_type', entityType)
    if (source) query = query.eq('source', source)

    const { data, error } = await query
    if (error) {
      sendJson(res, 502, { error: error.message })
      return
    }

    sendJson(res, 200, { logs: data ?? [] })
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Erreur interne du journal.',
    })
  }
}
