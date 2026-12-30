import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  CATEGORY_REQUIRED_PERMISSION,
  CATEGORY_TABLES_ALLOWLIST,
  PAYMENT_ACTIONS_ALLOWLIST,
  PAYMENT_CATEGORIES_ALLOWLIST,
  applySecurityHeaders,
  getSupabaseAdmin,
  getSupabaseConfigError,
  readJsonBody,
  resolveGestionActor,
  sendJson,
  writeAuditLog,
  type AllowedPaymentAction,
  type AllowedPaymentCategory,
  type AllowedPaymentTable,
} from '../_shared.js'

const ACTION_TO_STATUS: Record<AllowedPaymentAction, string> = {
  confirm_payment: 'confirmed',
  approve_payment: 'approved',
  reject_payment: 'rejected',
  share_dividend: 'distributed',
}

const CATEGORY_LABEL: Record<AllowedPaymentCategory, string> = {
  training: 'Paiement formation',
  client: 'Paiement client',
  investor: 'Paiement investisseur',
  dividend: 'Dividende',
}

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

    const body = await readJsonBody(req)
    const id = typeof body.id === 'string' ? body.id.trim() : ''
    const orderCode = typeof body.order_code === 'string' ? body.order_code.trim() : ''
    const categoryRaw = typeof body.category === 'string' ? body.category.trim() : ''
    const actionRaw = typeof body.action === 'string' ? body.action.trim() : ''
    const tableRaw = typeof body.table === 'string' ? body.table.trim() : ''
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : null

    if (!(PAYMENT_CATEGORIES_ALLOWLIST as readonly string[]).includes(categoryRaw)) {
      sendJson(res, 400, { error: 'Catégorie de paiement invalide.' })
      return
    }
    if (!(PAYMENT_ACTIONS_ALLOWLIST as readonly string[]).includes(actionRaw)) {
      sendJson(res, 400, { error: 'Action de paiement invalide.' })
      return
    }

    const category = categoryRaw as AllowedPaymentCategory
    const action = actionRaw as AllowedPaymentAction
    const requiredPermission = CATEGORY_REQUIRED_PERMISSION[category]

    const auth = await resolveGestionActor(req, requiredPermission, supabase)
    if (auth.authorized === false) {
      sendJson(res, auth.status, { error: auth.error })
      return
    }

    if (!id && !orderCode) {
      sendJson(res, 400, { error: 'Identifiant de l’opération requis.' })
      return
    }

    const allowedTables = CATEGORY_TABLES_ALLOWLIST[category]
    if (!(allowedTables as readonly string[]).includes(tableRaw)) {
      sendJson(res, 400, { error: 'Table cible non autorisée pour cette catégorie.' })
      return
    }
    const table = tableRaw as AllowedPaymentTable

    const targetStatus = ACTION_TO_STATUS[action]
    const nowIso = new Date().toISOString()

    const oldQuery = supabase.from(table).select('*')
    const { data: oldRow } =
      table === 'orders' && orderCode
        ? await oldQuery.eq('order_code', orderCode).maybeSingle()
        : await oldQuery.eq('id', id).maybeSingle()

    const payload =
      table === 'orders'
        ? { status: targetStatus === 'approved' ? 'confirmed' : targetStatus }
        : {
            status: targetStatus,
            confirmed_by: auth.actor.email,
            confirmed_at: nowIso,
            source: 'gestion_web',
            ...(note !== null ? { decision_note: note } : {}),
          }

    const updateQuery = supabase.from(table).update(payload)
    const { error } =
      table === 'orders' && orderCode
        ? await updateQuery.eq('order_code', orderCode)
        : await updateQuery.eq('id', id)

    if (error) {
      sendJson(res, 502, { error: error.message, code: error.code ?? null })
      return
    }

    const summary = `${CATEGORY_LABEL[category]} → ${targetStatus} (${table} #${(id || orderCode).slice(0, 12)})`
    await writeAuditLog(supabase, {
      actor_id: auth.actor.sub,
      actor_email: auth.actor.email,
      actor_role: auth.actor.role,
      action,
      entity_type: category === 'dividend' ? 'dividend' : 'payment',
      entity_id: id || orderCode,
      source: 'gestion_web',
      summary,
      reason: note || `Action manuelle : ${action}`,
      old_values: oldRow ? { status: (oldRow as Record<string, unknown>).status ?? null } : null,
      new_values: payload,
      metadata: { category, table, status: payload.status, note },
    })

    sendJson(res, 200, {
      ok: true,
      id: id || orderCode,
      category,
      table,
      status: payload.status,
      confirmed_by: auth.actor.email,
      confirmed_at: nowIso,
      source: 'gestion_web',
    })
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Erreur lors de la validation du paiement.',
    })
  }
}
