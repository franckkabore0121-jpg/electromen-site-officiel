import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  applySecurityHeaders,
  getBridgeKeyStatus,
  getSupabaseAdmin,
  getSupabaseConfigError,
  isDualBridgeAuthorized,
  isPgrst205Error,
  readJsonBody,
  sendJson,
  writeAuditLog,
} from '../_shared.js'

const INVESTOR_TABLES = ['investors', 'investor_profiles'] as const

/**
 * Dual-base authenticated investor synchronization bridge (Admin App -> siteSupabase).
 * Immediately reflects zeroing or deletion of shares, invested amount, or dividends
 * with Cache-Control: no-store and full old_values/new_values audit in public.audit_logs.
 */
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  applySecurityHeaders(req, res)

  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS')
    sendJson(res, 405, { error: 'Méthode non autorisée.' })
    return
  }

  try {
    const keyStatus = getBridgeKeyStatus()
    if (keyStatus !== 'configured') {
      sendJson(res, 503, {
        error:
          keyStatus === 'missing'
            ? 'Variables serveur GESTION_ADMIN_API_KEY / DUAL_DB_SYNC_KEY manquantes.'
            : 'Clé serveur de synchronisation trop courte (16 caractères minimum).',
      })
      return
    }

    if (!isDualBridgeAuthorized(req)) {
      sendJson(res, 401, {
        error: 'Clé de pont dual-base invalide ou absente.',
      })
      return
    }

    const supabase = getSupabaseAdmin()
    if (!supabase) {
      sendJson(res, 503, {
        error:
          getSupabaseConfigError() ||
          'Variables serveur SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY non configurées.',
      })
      return
    }

    const body = await readJsonBody(req)
    const investorId = typeof body.investor_id === 'string' ? body.investor_id.trim() : ''
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const reason =
      typeof body.reason === 'string' && body.reason.trim()
        ? body.reason.trim().slice(0, 400)
        : 'Synchronisation immédiate depuis l’espace Administrateur'

    if (!investorId && !email) {
      sendJson(res, 400, { error: 'investor_id ou email requis pour la synchronisation.' })
      return
    }

    const isDeleted = body.deleted === true || body.is_deleted === true
    const zeroAll = body.zero_all === true

    const missingTables: Array<{ table: string; code: string; message: string }> = []
    const syncedTables: string[] = []
    const auditDiffs: Array<{
      table: string
      old_values: Record<string, unknown> | null
      new_values: Record<string, unknown>
    }> = []

    for (const table of INVESTOR_TABLES) {
      const selectQuery = supabase.from(table).select('*')
      const { data: existing, error: fetchErr } = investorId
        ? await selectQuery.eq('id', investorId).maybeSingle()
        : await selectQuery.eq('email', email).maybeSingle()

      if (fetchErr) {
        if (isPgrst205Error(fetchErr)) {
          missingTables.push({
            table,
            code: fetchErr.code ?? 'PGRST205',
            message: fetchErr.message,
          })
          continue
        }
        continue
      }

      if (!existing) continue
      const existingRec = existing as Record<string, unknown>

      const patch: Record<string, unknown> = {}
      const setIfColumnExists = (keys: string[], value: unknown) => {
        for (const k of keys) {
          if (Object.prototype.hasOwnProperty.call(existingRec, k)) {
            patch[k] = value
          }
        }
      }

      if (isDeleted) {
        setIfColumnExists(['is_deleted'], true)
        setIfColumnExists(['status'], 'deleted')
        setIfColumnExists(['shares_count', 'shares'], 0)
        setIfColumnExists(['invested_fcfa', 'total_invested_fcfa'], 0)
        setIfColumnExists(['dividends_fcfa', 'total_dividends_fcfa'], 0)
        setIfColumnExists(['balance_fcfa', 'wallet_balance_fcfa'], 0)
      } else if (zeroAll) {
        setIfColumnExists(['shares_count', 'shares'], 0)
        setIfColumnExists(['invested_fcfa', 'total_invested_fcfa'], 0)
        setIfColumnExists(['dividends_fcfa', 'total_dividends_fcfa'], 0)
        setIfColumnExists(['balance_fcfa', 'wallet_balance_fcfa'], 0)
      } else {
        if (body.shares_count !== undefined && Number.isFinite(Number(body.shares_count))) {
          setIfColumnExists(['shares_count', 'shares'], Math.max(0, Number(body.shares_count)))
        }
        if (body.invested_fcfa !== undefined && Number.isFinite(Number(body.invested_fcfa))) {
          setIfColumnExists(['invested_fcfa', 'total_invested_fcfa'], Math.max(0, Number(body.invested_fcfa)))
        }
        if (body.dividends_fcfa !== undefined && Number.isFinite(Number(body.dividends_fcfa))) {
          setIfColumnExists(['dividends_fcfa', 'total_dividends_fcfa'], Math.max(0, Number(body.dividends_fcfa)))
        }
        if (body.balance_fcfa !== undefined && Number.isFinite(Number(body.balance_fcfa))) {
          setIfColumnExists(['balance_fcfa', 'wallet_balance_fcfa'], Math.max(0, Number(body.balance_fcfa)))
        }
        if (typeof body.status === 'string' && body.status.trim()) {
          setIfColumnExists(['status'], body.status.trim().slice(0, 40))
        }
      }

      if (Object.keys(patch).length === 0) continue

      const updateQuery = supabase.from(table).update(patch)
      const { error: updErr } = investorId
        ? await updateQuery.eq('id', investorId)
        : await updateQuery.eq('email', email)

      if (updErr) {
        sendJson(res, 502, {
          error: `Échec mise à jour ${table}: ${updErr.message}`,
          code: updErr.code ?? null,
          missingTables,
        })
        return
      }

      syncedTables.push(table)
      auditDiffs.push({
        table,
        old_values: Object.fromEntries(Object.keys(patch).map((k) => [k, existingRec[k] ?? null])),
        new_values: patch,
      })
    }

    await writeAuditLog(supabase, {
      actor_id: 'admin_bridge',
      actor_email: 'admin@electromen.bf',
      actor_role: 'super_admin',
      action: isDeleted ? 'investor_sync_deleted' : zeroAll ? 'investor_sync_zeroed' : 'investor_sync_updated',
      entity_type: 'investor',
      entity_id: investorId || email,
      source: 'admin_mobile',
      summary: isDeleted
        ? `Synchronisation suppression investisseur (${investorId || email})`
        : zeroAll
          ? `Remise à zéro complète parts/investi/dividendes (${investorId || email})`
          : `Synchronisation compte investisseur (${investorId || email})`,
      reason,
      old_values: { tables: auditDiffs.map((d) => ({ table: d.table, old_values: d.old_values })) },
      new_values: { tables: auditDiffs.map((d) => ({ table: d.table, new_values: d.new_values })) },
      metadata: { syncedTables, missingTables },
    })

    sendJson(res, 200, {
      ok: true,
      syncedAt: new Date().toISOString(),
      investorId: investorId || null,
      email: email || null,
      syncedTables,
      auditDiffs,
      missingTables,
      cacheCleared: true,
    })
  } catch (err) {
    sendJson(res, 500, {
      error:
        err instanceof Error
          ? err.message
          : 'Erreur interne du pont de synchronisation investisseur.',
    })
  }
}
