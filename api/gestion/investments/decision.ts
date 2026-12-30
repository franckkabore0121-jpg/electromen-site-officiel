import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  INVESTMENT_TABLES_ALLOWLIST,
  applySecurityHeaders,
  getSupabaseAdmin,
  getSupabaseConfigError,
  readJsonBody,
  resolveGestionActor,
  sendJson,
  writeAuditLog,
  type AllowedInvestmentTable,
} from '../_shared.js'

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
    const supabase = getSupabaseAdmin()
    if (!supabase) {
      sendJson(res, 503, {
        error:
          getSupabaseConfigError() ||
          'Variables serveur SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY non configurées.',
      })
      return
    }

    const auth = await resolveGestionActor(req, 'confirm_investments', supabase)
    if (auth.authorized === false) {
      sendJson(res, auth.status, { error: auth.error })
      return
    }

    const body = await readJsonBody(req)
    const id = typeof body.id === 'string' ? body.id.trim() : ''
    const tableRaw = typeof body.table === 'string' ? body.table.trim() : ''
    const decision =
      body.decision === 'confirmed' || body.decision === 'rejected'
        ? body.decision
        : null
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : null

    if (!id || !decision) {
      sendJson(res, 400, { error: 'Identifiant et décision (confirmed/rejected) requis.' })
      return
    }

    if (!(INVESTMENT_TABLES_ALLOWLIST as readonly string[]).includes(tableRaw)) {
      sendJson(res, 400, { error: 'Table cible non autorisée.' })
      return
    }
    const table = tableRaw as AllowedInvestmentTable
    const nowIso = new Date().toISOString()

    const { data: oldRow } = await supabase.from(table).select('*').eq('id', id).maybeSingle()
    const newFields = {
      status: decision,
      confirmed_by: auth.actor.email,
      confirmed_at: nowIso,
      source: 'gestion_web',
      ...(note !== null ? { decision_note: note } : {}),
    }

    const { error } = await supabase.from(table).update(newFields).eq('id', id)

    if (error) {
      sendJson(res, 502, { error: error.message, code: error.code ?? null })
      return
    }

    await writeAuditLog(supabase, {
      actor_id: auth.actor.sub,
      actor_email: auth.actor.email,
      actor_role: auth.actor.role,
      action: decision === 'confirmed' ? 'investment_confirmed' : 'investment_rejected',
      entity_type: 'investment',
      entity_id: id,
      source: 'gestion_web',
      summary: `Investissement ${decision === 'confirmed' ? 'confirmé' : 'refusé'} (${table} #${id.slice(0, 8)})`,
      reason: note || `Décision manuelle : ${decision}`,
      old_values: oldRow ? { status: (oldRow as Record<string, unknown>).status ?? null } : null,
      new_values: newFields,
      metadata: { table, decision, note },
    })

    sendJson(res, 200, {
      ok: true,
      id,
      table,
      status: decision,
      confirmed_by: auth.actor.email,
      confirmed_at: nowIso,
      source: 'gestion_web',
    })
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Erreur de mise à jour.',
    })
  }
}
