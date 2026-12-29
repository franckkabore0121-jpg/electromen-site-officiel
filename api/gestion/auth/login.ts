import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  applySecurityHeaders,
  getAdminPermissions,
  getSupabaseAdmin,
  getSupabaseConfigError,
  isAuthRequired,
  isMasterCodeConfigured,
  isPrimaryAdminPasswordConfigured,
  isValidEmail,
  normalizePermissions,
  readJsonBody,
  sendJson,
  signSessionToken,
  verifyMasterCode,
  verifyPassword,
  verifyPrimaryAdminPassword,
  writeAuditLog,
} from '../_shared.js'

type LoginMode = 'manager' | 'master_code' | 'admin_primary' | 'admin_secondary'

function parseLoginMode(raw: unknown): LoginMode {
  if (raw === 'master_code' || raw === 'admin_primary' || raw === 'admin_secondary') {
    return raw
  }
  return 'manager'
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

  const supabase = getSupabaseAdmin()

  try {
    const body = await readJsonBody(req)
    const mode = parseLoginMode(body.mode)
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const password = typeof body.password === 'string' ? body.password : ''
    const masterCode = typeof body.master_code === 'string' ? body.master_code.trim() : ''

    // 1. Direct login via Master Code only
    if (mode === 'master_code') {
      if (!isMasterCodeConfigured()) {
        sendJson(res, 503, {
          error: 'Code maître serveur (GESTION_MASTER_CODE) non configuré.',
        })
        return
      }
      if (!masterCode || !verifyMasterCode(masterCode)) {
        sendJson(res, 401, { error: 'Code maître invalide.' })
        return
      }

      const adminEmail = process.env.GESTION_ADMIN_EMAIL?.trim() || 'admin@electromen.bf'
      const permissions = getAdminPermissions()
      const token = signSessionToken({
        sub: 'master_code_access',
        email: adminEmail,
        fullName: 'Accès Code maître',
        role: 'super_admin',
        extraRoles: [],
        permissions,
      })

      if (supabase) {
        await writeAuditLog(supabase, {
          actor_id: 'master_code_access',
          actor_email: adminEmail,
          actor_role: 'super_admin',
          action: 'master_code_login',
          entity_type: 'auth',
          entity_id: 'master_code_access',
          source: 'gestion_web',
          summary: 'Connexion directe par code maître',
        })
      }

      sendJson(res, 200, {
        authRequired: isAuthRequired(),
        token,
        user: {
          id: 'master_code_access',
          email: adminEmail,
          fullName: 'Accès Code maître',
          role: 'super_admin',
          extraRoles: [],
          permissions,
        },
      })
      return
    }

    // 2. Site Primary Administrator: password + master code
    if (mode === 'admin_primary') {
      if (!isPrimaryAdminPasswordConfigured() || !isMasterCodeConfigured()) {
        sendJson(res, 503, {
          error:
            'Variables serveur GESTION_ADMIN_PASSWORD et GESTION_MASTER_CODE requises pour l’administrateur principal.',
        })
        return
      }
      if (!password || !masterCode) {
        sendJson(res, 400, { error: 'Mot de passe et code maître requis.' })
        return
      }
      if (!verifyPrimaryAdminPassword(password) || !verifyMasterCode(masterCode)) {
        sendJson(res, 401, { error: 'Mot de passe ou code maître invalide.' })
        return
      }

      const adminEmail = process.env.GESTION_ADMIN_EMAIL?.trim() || 'admin@electromen.bf'
      const permissions = getAdminPermissions()
      const token = signSessionToken({
        sub: 'admin_primary',
        email: adminEmail,
        fullName: 'Administrateur principal',
        role: 'super_admin',
        extraRoles: [],
        permissions,
      })

      if (supabase) {
        await writeAuditLog(supabase, {
          actor_id: 'admin_primary',
          actor_email: adminEmail,
          actor_role: 'super_admin',
          action: 'admin_primary_login',
          entity_type: 'auth',
          entity_id: 'admin_primary',
          source: 'gestion_web',
          summary: `Connexion administrateur principal : ${adminEmail}`,
        })
      }

      sendJson(res, 200, {
        authRequired: isAuthRequired(),
        token,
        user: {
          id: 'admin_primary',
          email: adminEmail,
          fullName: 'Administrateur principal',
          role: 'super_admin',
          extraRoles: [],
          permissions,
        },
      })
      return
    }

    // 3. Database-backed logins: Manager (email + password) & Secondary Admin (email + password)
    if (!supabase) {
      sendJson(res, 503, {
        error:
          getSupabaseConfigError() ||
          'Service d’authentification non configuré sur le serveur.',
      })
      return
    }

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

    const role = typeof data.role === 'string' ? data.role : 'gestion'
    const extraRoles = Array.isArray(data.extra_roles)
      ? data.extra_roles.filter((r): r is string => typeof r === 'string')
      : []

    if (mode === 'admin_secondary') {
      const isSecondaryAdmin =
        role === 'admin_secondary' ||
        role === 'admin' ||
        role === 'super_admin' ||
        extraRoles.includes('admin_support')
      if (!isSecondaryAdmin) {
        sendJson(res, 403, {
          error:
            'Ce compte n’est pas autorisé en tant qu’administrateur secondaire. Utilisez l’onglet Gestionnaire.',
        })
        return
      }
    }

    const permissions = normalizePermissions(data.permissions)
    const token = signSessionToken({
      sub: String(data.id),
      email: String(data.email),
      fullName: typeof data.full_name === 'string' ? data.full_name : null,
      role,
      extraRoles,
      permissions,
    })

    await writeAuditLog(supabase, {
      actor_id: String(data.id),
      actor_email: String(data.email),
      actor_role: role,
      action: mode === 'admin_secondary' ? 'admin_secondary_login' : 'manager_login',
      entity_type: 'auth',
      entity_id: String(data.id),
      source: 'gestion_web',
      summary:
        mode === 'admin_secondary'
          ? `Connexion administrateur secondaire : ${String(data.email)}`
          : `Connexion gestionnaire à /gestion : ${String(data.email)}`,
    })

    sendJson(res, 200, {
      authRequired: isAuthRequired(),
      token,
      user: {
        id: String(data.id),
        email: String(data.email),
        fullName: typeof data.full_name === 'string' ? data.full_name : null,
        role,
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
