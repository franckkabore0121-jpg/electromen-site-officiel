import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  applySecurityHeaders,
  getSupabaseAdmin,
  getSupabaseConfigError,
  resolveGestionActor,
  sendJson,
} from './_shared'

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
    if (!auth.authorized) {
      sendJson(res, auth.status, { error: auth.error })
      return
    }

    for (const table of INVESTOR_TABLES) {
      const { data, error } = await supabase
        .from(table)
        .select('id, full_name, name, email, phone, telephone, status, balance_fcfa, wallet_balance_fcfa, invested_fcfa, total_invested_fcfa, shares_count, shares, created_at')
        .limit(200)

      if (error) {
        if (error.code === '42P01' || error.code === 'PGRST205') continue
        const retry = await supabase.from(table).select('*').limit(200)
        if (!retry.error && Array.isArray(retry.data)) {
          sendJson(res, 200, {
            source_table: table,
            investors: retry.data.map((row) =>
              sanitizeInvestorRow(row as unknown as Record<string, unknown>),
            ),
          })
          return
        }
        continue
      }

      sendJson(res, 200, {
        source_table: table,
        investors: (data ?? []).map((row) =>
          sanitizeInvestorRow(row as unknown as Record<string, unknown>),
        ),
      })
      return
    }

    sendJson(res, 200, { source_table: null, investors: [] })
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Erreur interne investisseurs.',
    })
  }
}
