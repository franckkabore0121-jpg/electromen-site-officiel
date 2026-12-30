import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  ORDER_STATUS_ALLOWLIST,
  applySecurityHeaders,
  getSupabaseAdmin,
  getSupabaseConfigError,
  readJsonBody,
  resolveGestionActor,
  sendJson,
  writeAuditLog,
  type AllowedOrderStatus,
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

    const auth = await resolveGestionActor(req, 'manage_orders', supabase)
    if (auth.authorized === false) {
      sendJson(res, auth.status, { error: auth.error })
      return
    }

    const body = await readJsonBody(req)
    const id = typeof body.id === 'string' ? body.id.trim() : ''
    const orderCode = typeof body.order_code === 'string' ? body.order_code.trim() : ''
    const statusRaw = typeof body.status === 'string' ? body.status.trim() : ''
    const reason =
      typeof body.reason === 'string' && body.reason.trim()
        ? body.reason.trim().slice(0, 300)
        : `Changement manuel du statut commande vers ${statusRaw}`

    if ((!id && !orderCode) || !(ORDER_STATUS_ALLOWLIST as readonly string[]).includes(statusRaw)) {
      sendJson(res, 400, { error: 'Identifiant commande et statut valide requis.' })
      return
    }
    const status = statusRaw as AllowedOrderStatus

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
      source: 'gestion_web',
      summary: `Commande ${orderCode || id} passée à « ${status} »`,
      reason,
      old_values: oldRow ? { status: (oldRow as Record<string, unknown>).status ?? null } : null,
      new_values: { status, order_code: orderCode || null },
    })

    sendJson(res, 200, { ok: true, id: id || orderCode, status, source: 'gestion_web' })
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Erreur de mise à jour commande.',
    })
  }
}
