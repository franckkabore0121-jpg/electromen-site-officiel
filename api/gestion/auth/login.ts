import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  applySecurityHeaders,
  getSupabaseAdmin,
  isAuthRequired,
  isValidEmail,
  normalizePermissions,
  readJsonBody,
  sendJson,
  signSessionToken,
  verifyPassword,
  writeAuditLog,
} from '../_shared'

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

  const supabase = getSupabaseAdmin()
  if (!supabase) {
    sendJson(res, 503, {
      error: 'Service d’authentification non configuré sur le serveur.',
    })
    return
  }

  try {
    const body = await readJsonBody(req)
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const password = typeof body.password === 'string' ? body.password : ''

    if (!isValidEmail(email) || !password) {
      sendJson(res, 400, { error: 'E-mail et mot de passe requis.' })
      return
    }

    const { data, error } = await supabase
      .from('gestion_managers')
      .select('id, email, full_name, password_hash, role, extra_roles, permissions, is_active')
      .eq('email', email)
      .maybeSingle()

    if (error) {
      sendJson(res, 502, { error: 'Erreur lors de la vérification du compte.' })
      return
    }

    if (!data || data.is_active === false) {
      sendJson(res, 401, { error: 'Identifiants invalides ou compte désactivé.' })
      return
    }

    if (!verifyPassword(password, String(data.password_hash ?? ''))) {
      sendJson(res, 401, { error: 'Identifiants invalides ou compte désactivé.' })
      return
    }

    const permissions = normalizePermissions(data.permissions)
    const extraRoles = Array.isArray(data.extra_roles)
      ? data.extra_roles.filter((r): r is string => typeof r === 'string')
      : []

    const token = signSessionToken({
      sub: String(data.id),
      email: String(data.email),
      fullName: typeof data.full_name === 'string' ? data.full_name : null,
      role: typeof data.role === 'string' ? data.role : 'gestion',
      extraRoles,
      permissions,
    })

    await writeAuditLog(supabase, {
      actor_id: String(data.id),
      actor_email: String(data.email),
      actor_role: typeof data.role === 'string' ? data.role : 'gestion',
      action: 'manager_login',
      entity_type: 'auth',
      entity_id: String(data.id),
      source: 'gestion_web',
      summary: `Connexion à /gestion : ${String(data.email)}`,
    })

    sendJson(res, 200, {
      authRequired: isAuthRequired(),
      token,
      user: {
        id: String(data.id),
        email: String(data.email),
        fullName: typeof data.full_name === 'string' ? data.full_name : null,
        role: typeof data.role === 'string' ? data.role : 'gestion',
        extraRoles,
        permissions,
      },
    })
  } catch (err) {
    sendJson(res, 400, {
      error: err instanceof Error ? err.message : 'Erreur de connexion.',
    })
  }
}
