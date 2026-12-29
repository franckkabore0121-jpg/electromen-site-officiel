import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  applySecurityHeaders,
  isAuthRequired,
  isMasterCodeConfigured,
  isPrimaryAdminPasswordConfigured,
  sendJson,
} from '../_shared.js'

/**
 * Exposes non-sensitive server configuration flags so /gestion always
 * honors GESTION_AUTH_REQUIRED from the server environment without
 * bundling or exposing any secret to the client.
 */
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

  sendJson(res, 200, {
    authRequired: isAuthRequired(),
    modes: {
      masterCodeConfigured: isMasterCodeConfigured(),
      primaryAdminPasswordConfigured: isPrimaryAdminPasswordConfigured(),
    },
  })
}
