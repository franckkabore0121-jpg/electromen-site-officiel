import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  applySecurityHeaders,
  getSupabaseAdmin,
  getSupabaseConfigError,
  isPgrst205Error,
  resolveGestionActor,
  sendJson,
} from './_shared.js'

const INVESTOR_TABLES = ['investors', 'investor_profiles'] as const

function sanitizeInvestorRow(row: Record<string, unknown>) {
  return {
    id: String(row.id ?? ''),
    full_name:
      typeof row.full_name === 'string'
        ? row.full_name
        : typeof row.name === 'string'
          ? row.name
          : 'Investisseur',
    email: typeof row.email === 'string' ? row.email : null,
    phone:
      typeof row.phone === 'string'
        ? row.phone
        : typeof row.telephone === 'string'
          ? row.telephone
          : null,
    status: typeof row.status === 'string' ? row.status : 'active',
    balance_fcfa: Number(row.balance_fcfa ?? row.wallet_balance_fcfa ?? 0) || 0,
    invested_fcfa: Number(row.invested_fcfa ?? row.total_invested_fcfa ?? 0) || 0,
    dividends_fcfa: Number(row.dividends_fcfa ?? row.total_dividends_fcfa ?? 0) || 0,
    shares_count: Number(row.shares_count ?? row.shares ?? 0) || 0,
    created_at: typeof row.created_at === 'string' ? row.created_at : null,
  }
}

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

    const auth = await resolveGestionActor(req, 'view_investors', supabase)
    if (auth.authorized === false) {
      sendJson(res, auth.status, { error: auth.error })
      return
    }

    const missingTables: Array<{ table: string; code: string; message: string }> = []

    // Explicit PGRST205 checks for monitored investor companion tables.
    for (const optionalTable of ['investor_activities', 'investor_documents'] as const) {
      const probe = await supabase.from(optionalTable).select('*', { head: true, count: 'exact' })
      if (probe.error && isPgrst205Error(probe.error)) {
        missingTables.push({
          table: optionalTable,
          code: probe.error.code ?? 'PGRST205',
          message: probe.error.message,
        })
      }
    }

    for (const table of INVESTOR_TABLES) {
      const { data, error } = await supabase
        .from(table)
        .select('*')
        .limit(200)

      if (error) {
        if (isPgrst205Error(error)) {
          missingTables.push({
            table,
            code: error.code ?? 'PGRST205',
            message: error.message,
          })
        }
        continue
      }

      sendJson(res, 200, {
        source_table: table,
        investors: (data ?? [])
          .filter((row) => (row as Record<string, unknown>).is_deleted !== true)
          .map((row) => sanitizeInvestorRow(row as unknown as Record<string, unknown>)),
        missingTables,
      })
      return
    }

    sendJson(res, 200, { source_table: null, investors: [], missingTables })
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Erreur interne investisseurs.',
    })
  }
}
