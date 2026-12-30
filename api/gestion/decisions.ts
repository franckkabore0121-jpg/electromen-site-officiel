import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  CATEGORY_REQUIRED_PERMISSION,
  CATEGORY_TABLES_ALLOWLIST,
  INVESTMENT_TABLES_ALLOWLIST,
  ORDER_STATUS_ALLOWLIST,
  PAYMENT_ACTIONS_ALLOWLIST,
  PAYMENT_CATEGORIES_ALLOWLIST,
  applySecurityHeaders,
  getAdminAppSupabaseAdmin,
  getSupabaseAdmin,
  getSupabaseConfigError,
  isPgrst205Error,
  readJsonBody,
  resolveGestionActor,
  sendJson,
  writeAuditLog,
  type AllowedInvestmentTable,
  type AllowedOrderStatus,
  type AllowedPaymentAction,
  type AllowedPaymentCategory,
  type AllowedPaymentTable,
} from './_shared.js'

const DECISION_ACTIONS = [
  'investment_confirmed',
  'investment_rejected',
  'confirm_payment',
  'approve_payment',
  'reject_payment',
  'share_dividend',
  'order_status_updated',
] as const

const ACTION_TO_STATUS: Record<AllowedPaymentAction, string> = {
  confirm_payment: 'confirmed',
  approve_payment: 'approved',
  reject_payment: 'rejected',
  share_dividend: 'distributed',
}

/**
 * Unified decisions endpoint for both /gestion and the mobile admin app.
 * - GET  /api/gestion/decisions : lists recent validated/rejected decisions from public.audit_logs.
 * - POST /api/gestion/decisions : records an investment, payment, dividend, or order decision.
 * Always returns structured JSON (never a silent 404 or plain-text 500).
 */
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  applySecurityHeaders(req, res)

  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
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

    if (req.method === 'GET') {
      const auth = await resolveGestionActor(req, undefined, supabase)
      if (auth.authorized === false) {
        sendJson(res, auth.status, { error: auth.error })
        return
      }

      const url = new URL(req.url ?? '/', 'http://localhost')
      const entity = (url.searchParams.get('entity') ?? url.searchParams.get('entity_type'))?.trim()
      const rawLimit = Number(url.searchParams.get('limit') ?? '100')
      const limit = Number.isFinite(rawLimit)
        ? Math.min(Math.max(Math.trunc(rawLimit), 1), 200)
        : 100

      const auditClient = getAdminAppSupabaseAdmin() ?? supabase
      let query = auditClient
        .from('audit_logs')
        .select('id, admin_email, action, entity, entity_id, details, created_at')
        .in('action', [...DECISION_ACTIONS])
        .order('created_at', { ascending: false })
        .limit(limit)

      if (entity) {
        query = query.eq('entity', entity)
      }

      const { data, error } = await query
      if (error) {
        if (isPgrst205Error(error)) {
          sendJson(res, 200, {
            ok: true,
            decisions: [],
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

      sendJson(res, 200, { ok: true, decisions: data ?? [], missingTables: [] })
      return
    }

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST, OPTIONS')
      sendJson(res, 405, { error: 'Méthode non autorisée.' })
      return
    }

    const body = await readJsonBody(req)
    const id = typeof body.id === 'string' ? body.id.trim() : ''
    const orderCode = typeof body.order_code === 'string' ? body.order_code.trim() : ''
    const tableRaw = typeof body.table === 'string' ? body.table.trim() : ''
    const categoryRaw = typeof body.category === 'string' ? body.category.trim() : ''
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : null
    const nowIso = new Date().toISOString()

    // Case A: Payment / Dividend decision
    if (
      categoryRaw &&
      (PAYMENT_CATEGORIES_ALLOWLIST as readonly string[]).includes(categoryRaw)
    ) {
      const category = categoryRaw as AllowedPaymentCategory
      const requiredPermission = CATEGORY_REQUIRED_PERMISSION[category]
      const auth = await resolveGestionActor(req, requiredPermission, supabase)
      if (auth.authorized === false) {
        sendJson(res, auth.status, { error: auth.error })
        return
      }

      const source = auth.actor.sub === 'admin_api' ? 'admin_mobile' : 'gestion_web'
      const actionRaw =
        typeof body.action === 'string'
          ? body.action.trim()
          : body.decision === 'rejected'
            ? 'reject_payment'
            : body.decision === 'distributed' || category === 'dividend'
              ? 'share_dividend'
              : body.decision === 'approved'
                ? 'approve_payment'
                : 'confirm_payment'

      if (!(PAYMENT_ACTIONS_ALLOWLIST as readonly string[]).includes(actionRaw)) {
        sendJson(res, 400, { error: 'Action de paiement invalide.' })
        return
      }
      const action = actionRaw as AllowedPaymentAction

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

      const payload =
        table === 'orders'
          ? { status: targetStatus === 'approved' ? 'confirmed' : targetStatus }
          : {
              status: targetStatus,
              confirmed_by: auth.actor.email,
              confirmed_at: nowIso,
              source,
              ...(note !== null ? { decision_note: note } : {}),
            }

      const oldQuery = supabase.from(table).select('*')
      const { data: oldRow } =
        table === 'orders' && orderCode
          ? await oldQuery.eq('order_code', orderCode).maybeSingle()
          : await oldQuery.eq('id', id).maybeSingle()

      const updateQuery = supabase.from(table).update(payload)
      const { error } =
        table === 'orders' && orderCode
          ? await updateQuery.eq('order_code', orderCode)
          : await updateQuery.eq('id', id)

      if (error) {
        sendJson(res, 502, { error: error.message, code: error.code ?? null })
        return
      }

      await writeAuditLog(supabase, {
        actor_id: auth.actor.sub,
        actor_email: auth.actor.email,
        actor_role: auth.actor.role,
        action,
        entity_type: category === 'dividend' ? 'dividend' : 'payment',
        entity_id: id || orderCode,
        source,
        summary: `Décision ${category} → ${payload.status} (${table} #${(id || orderCode).slice(0, 12)})`,
        reason: note || `Décision manuelle : ${action}`,
        old_values: oldRow ? { status: (oldRow as Record<string, unknown>).status ?? null } : null,
        new_values: payload,
        metadata: { category, table, status: payload.status, note },
      })

      sendJson(res, 200, {
        ok: true,
        type: category,
        id: id || orderCode,
        table,
        status: payload.status,
        confirmed_by: auth.actor.email,
        confirmed_at: nowIso,
        source,
      })
      return
    }

    // Case B: Order status decision
    if (tableRaw === 'orders' || (orderCode && typeof body.status === 'string')) {
      const auth = await resolveGestionActor(req, 'manage_orders', supabase)
      if (auth.authorized === false) {
        sendJson(res, auth.status, { error: auth.error })
        return
      }

      const statusRaw = typeof body.status === 'string' ? body.status.trim() : ''
      if ((!id && !orderCode) || !(ORDER_STATUS_ALLOWLIST as readonly string[]).includes(statusRaw)) {
        sendJson(res, 400, { error: 'Identifiant commande et statut valide requis.' })
        return
      }
      const status = statusRaw as AllowedOrderStatus
      const source = auth.actor.sub === 'admin_api' ? 'admin_mobile' : 'gestion_web'

      const oldQuery = supabase.from('orders').select('id, order_code, status')
      const { data: oldRow } = id
        ? await oldQuery.eq('id', id).maybeSingle()
        : await oldQuery.eq('order_code', orderCode).maybeSingle()

      const query = supabase.from('orders').update({ status })
      const { error } = id ? await query.eq('id', id) : await query.eq('order_code', orderCode)
      if (error) {
        sendJson(res, 502, { error: error.message, code: error.code ?? null })
        return
      }

      await writeAuditLog(supabase, {
        actor_id: auth.actor.sub,
        actor_email: auth.actor.email,
        actor_role: auth.actor.role,
        action: 'order_status_updated',
        entity_type: 'order',
        entity_id: id || orderCode,
        source,
        summary: `Commande ${orderCode || id} → ${status}`,
        reason: note || `Statut commande mis à jour vers ${status}`,
        old_values: oldRow ? { status: (oldRow as Record<string, unknown>).status ?? null } : null,
        new_values: { status, order_code: orderCode || null },
        metadata: { status, order_code: orderCode || null, note },
      })

      sendJson(res, 200, {
        ok: true,
        type: 'order',
        id: id || orderCode,
        status,
        source,
      })
      return
    }

    // Case C: Investment decision (default compatible with /api/gestion/investments/decision)
    const auth = await resolveGestionActor(req, 'confirm_investments', supabase)
    if (auth.authorized === false) {
      sendJson(res, auth.status, { error: auth.error })
      return
    }

    const decision =
      body.decision === 'confirmed' || body.decision === 'rejected'
        ? body.decision
        : null

    if (!id || !decision) {
      sendJson(res, 400, {
        error:
          'Paramètres invalides : précisez id, table et decision (confirmed/rejected), ou category/action pour un paiement.',
      })
      return
    }

    if (!(INVESTMENT_TABLES_ALLOWLIST as readonly string[]).includes(tableRaw)) {
      sendJson(res, 400, { error: 'Table cible non autorisée.' })
      return
    }

    const table = tableRaw as AllowedInvestmentTable
    const source = auth.actor.sub === 'admin_api' ? 'admin_mobile' : 'gestion_web'

    const { data: oldRow } = await supabase.from(table).select('*').eq('id', id).maybeSingle()
    const newFields = {
      status: decision,
      confirmed_by: auth.actor.email,
      confirmed_at: nowIso,
      source,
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
      source,
      summary: `Investissement ${decision === 'confirmed' ? 'confirmé' : 'refusé'} (${table} #${id.slice(0, 8)})`,
      reason: note || `Décision investissement : ${decision}`,
      old_values: oldRow ? { status: (oldRow as Record<string, unknown>).status ?? null } : null,
      new_values: newFields,
      metadata: { table, decision, note },
    })

    sendJson(res, 200, {
      ok: true,
      type: 'investment',
      id,
      table,
      status: decision,
      confirmed_by: auth.actor.email,
      confirmed_at: nowIso,
      source,
    })
  } catch (err) {
    sendJson(res, 500, {
      error:
        err instanceof Error
          ? err.message
          : 'Erreur interne lors du traitement de la décision.',
    })
  }
}
