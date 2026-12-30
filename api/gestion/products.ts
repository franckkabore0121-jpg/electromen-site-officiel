import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  applySecurityHeaders,
  getSupabaseAdmin,
  getSupabaseConfigError,
  resolveGestionActor,
  sendJson,
} from './_shared.js'

/**
 * Product catalog access boundary for /gestion.
 * Managers CANNOT create, publish, or edit products unless the main administrator
 * has explicitly granted `manage_products: true` from the mobile app.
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
      sendJson(res, 200, {
        canManageProducts:
          auth.actor.role === 'super_admin' ||
          auth.actor.role === 'admin' ||
          auth.actor.permissions.manage_products === true,
        restriction:
          'La création, publication et modification du catalogue produits sont réservées à l’administrateur principal (sauf autorisation explicite).',
      })
      return
    }

    // Strictly block POST / PUT / PATCH / DELETE unless manage_products === true (default false) or super_admin.
    const auth = await resolveGestionActor(req, 'manage_products', supabase)
    if (auth.authorized === false) {
      sendJson(res, auth.status, { error: auth.error })
      return
    }

    sendJson(res, 403, {
      error:
        'La gestion du catalogue produits s’effectue exclusivement depuis l’interface administrateur principale.',
    })
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Erreur interne catalogue.',
    })
  }
}
