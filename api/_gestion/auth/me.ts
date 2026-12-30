import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  applySecurityHeaders,
  getSupabaseAdmin,
  isAuthRequired,
  resolveGestionActor,
  sendJson,
} from '../_shared.js'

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
    const auth = await resolveGestionActor(req, undefined, supabase)
    if (auth.authorized === false) {
      sendJson(res, auth.status, { error: auth.error })
      return
    }

    sendJson(res, 200, {
      authRequired: isAuthRequired(),
      user: {
        id: auth.actor.sub,
        email: auth.actor.email,
        fullName: auth.actor.fullName,
        role: auth.actor.role,
        extraRoles: auth.actor.extraRoles,
        permissions: auth.actor.permissions,
      },
    })
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Erreur interne de vérification de session.',
    })
  }
}
