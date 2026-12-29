import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  AVAILABLE_EXTRA_ROLES,
  DEFAULT_GESTION_PERMISSIONS,
  applySecurityHeaders,
  getAdminApiKeyStatus,
  getAuthenticatedSession,
  getSupabaseAdmin,
  getSupabaseConfigError,
  hashPassword,
  isAdminApiKeyAuthorized,
  isAuthRequired,
  isValidEmail,
  isValidUuid,
  normalizePermissions,
  readJsonBody,
  sanitizeManagerRow,
  sendJson,
  writeAuditLog,
} from './_shared'

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  applySecurityHeaders(req, res)

  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }

  // Single source of truth: ONLY the main administrator (mobile app with GESTION_ADMIN_API_KEY)
  // can create, update, or delete manager accounts and roles.
  const keyStatus = getAdminApiKeyStatus()
  if (keyStatus !== 'configured') {
    sendJson(res, 503, {
      error:
        keyStatus === 'missing'
          ? 'Variable serveur GESTION_ADMIN_API_KEY manquante.'
          : 'Variable serveur GESTION_ADMIN_API_KEY trop courte (16 caractères minimum).',
    })
    return
  }

  if (!isAdminApiKeyAuthorized(req)) {
    const managerSession = getAuthenticatedSession(req)
    sendJson(res, managerSession ? 403 : 401, {
      error:
        'Seul l’administrateur principal (depuis l’application mobile avec GESTION_ADMIN_API_KEY) peut créer, modifier ou attribuer les comptes et rôles des gestionnaires.',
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

  try {
    if (req.method === 'GET') {
      const { data, error } = await supabase
        .from('gestion_managers')
        .select('id, email, full_name, role, extra_roles, permissions, is_active, created_at, updated_at')
        .order('created_at', { ascending: false })

      if (error) {
        sendJson(res, 502, { error: error.message })
        return
      }

      sendJson(res, 200, {
        authRequired: isAuthRequired(),
        defaultPermissions: DEFAULT_GESTION_PERMISSIONS,
        availableExtraRoles: AVAILABLE_EXTRA_ROLES,
        managers: (data ?? []).map((row) =>
          sanitizeManagerRow(row as unknown as Record<string, unknown>),
        ),
      })
      return
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req)
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      const password = typeof body.password === 'string' ? body.password : ''
      const fullName =
        typeof body.full_name === 'string' && body.full_name.trim()
          ? body.full_name.trim().slice(0, 120)
          : null

      if (!isValidEmail(email)) {
        sendJson(res, 400, { error: 'Adresse e-mail invalide.' })
        return
      }
      if (password.length < 8 || password.length > 128) {
        sendJson(res, 400, {
          error: 'Le mot de passe doit contenir entre 8 et 128 caractères.',
        })
        return
      }

      const role = typeof body.role === 'string' && body.role.trim() ? body.role.trim() : 'gestion'
      const extraRoles = Array.isArray(body.extra_roles)
        ? body.extra_roles.filter(
            (r): r is string =>
              typeof r === 'string' &&
              (AVAILABLE_EXTRA_ROLES as readonly string[]).includes(r),
          )
        : []

      // Automatically activate all 5 default gestion permissions when role === 'gestion'.
      const basePermissions =
        role === 'gestion'
          ? { ...DEFAULT_GESTION_PERMISSIONS }
          : normalizePermissions(body.permissions)
      const permissions =
        body.permissions && typeof body.permissions === 'object'
          ? normalizePermissions({ ...basePermissions, ...(body.permissions as Record<string, unknown>) })
          : basePermissions

      const passwordHash = hashPassword(password)
      const { data, error } = await supabase
        .from('gestion_managers')
        .insert({
          email,
          full_name: fullName,
          password_hash: passwordHash,
          role,
          extra_roles: extraRoles,
          permissions,
          is_active: true,
        })
        .select('id, email, full_name, role, extra_roles, permissions, is_active, created_at, updated_at')
        .single()

      if (error) {
        const isDuplicate = error.code === '23505'
        sendJson(res, isDuplicate ? 409 : 502, {
          error: isDuplicate
            ? 'Un gestionnaire existe déjà avec cet e-mail.'
            : error.message,
        })
        return
      }

      const sanitized = sanitizeManagerRow(data as unknown as Record<string, unknown>)
      await writeAuditLog(supabase, {
        actor_id: 'admin_api',
        actor_email: 'admin@electromen',
        actor_role: 'admin',
        action: 'manager_created',
        entity_type: 'manager',
        entity_id: sanitized.id,
        source: 'admin_mobile',
        summary: `Compte gestionnaire créé : ${sanitized.email} (rôle ${sanitized.role})`,
        metadata: { permissions: sanitized.permissions, extra_roles: sanitized.extra_roles },
      })

      sendJson(res, 201, { manager: sanitized })
      return
    }

    if (req.method === 'PATCH') {
      const body = await readJsonBody(req)
      const id = typeof body.id === 'string' ? body.id.trim() : ''
      if (!isValidUuid(id)) {
        sendJson(res, 400, { error: 'Identifiant gestionnaire invalide.' })
        return
      }

      const patch: Record<string, unknown> = {}
      if (typeof body.full_name === 'string') {
        patch.full_name = body.full_name.trim().slice(0, 120) || null
      }
      if (typeof body.is_active === 'boolean') {
        patch.is_active = body.is_active
      }
      if (typeof body.role === 'string' && body.role.trim()) {
        patch.role = body.role.trim().slice(0, 40)
      }
      if (Array.isArray(body.extra_roles)) {
        patch.extra_roles = body.extra_roles.filter(
          (r): r is string =>
            typeof r === 'string' &&
            (AVAILABLE_EXTRA_ROLES as readonly string[]).includes(r),
        )
      }
      if (body.permissions && typeof body.permissions === 'object') {
        patch.permissions = normalizePermissions(body.permissions)
      }
      if (typeof body.password === 'string' && body.password.length > 0) {
        if (body.password.length < 8 || body.password.length > 128) {
          sendJson(res, 400, {
            error: 'Le mot de passe doit contenir entre 8 et 128 caractères.',
          })
          return
        }
        patch.password_hash = hashPassword(body.password)
      }

      if (Object.keys(patch).length === 0) {
        sendJson(res, 400, { error: 'Aucune modification fournie.' })
        return
      }

      const { data, error } = await supabase
        .from('gestion_managers')
        .update(patch)
        .eq('id', id)
        .select('id, email, full_name, role, extra_roles, permissions, is_active, created_at, updated_at')
        .single()

      if (error) {
        sendJson(res, 502, { error: error.message })
        return
      }

      const sanitized = sanitizeManagerRow(data as unknown as Record<string, unknown>)
      await writeAuditLog(supabase, {
        actor_id: 'admin_api',
        actor_email: 'admin@electromen',
        actor_role: 'admin',
        action: 'manager_updated',
        entity_type: 'manager',
        entity_id: sanitized.id,
        source: 'admin_mobile',
        summary: `Permissions/rôles mis à jour pour ${sanitized.email}`,
        metadata: {
          updated_fields: Object.keys(patch).filter((k) => k !== 'password_hash'),
          permissions: sanitized.permissions,
          is_active: sanitized.is_active,
        },
      })

      sendJson(res, 200, { manager: sanitized })
      return
    }

    if (req.method === 'DELETE') {
      const body = await readJsonBody(req)
      const url = new URL(req.url ?? '/', 'http://localhost')
      const id = (typeof body.id === 'string' ? body.id : url.searchParams.get('id') ?? '').trim()
      if (!isValidUuid(id)) {
        sendJson(res, 400, { error: 'Identifiant gestionnaire invalide.' })
        return
      }

      const { data, error } = await supabase
        .from('gestion_managers')
        .delete()
        .eq('id', id)
        .select('id, email')
        .maybeSingle()

      if (error) {
        sendJson(res, 502, { error: error.message })
        return
      }

      await writeAuditLog(supabase, {
        actor_id: 'admin_api',
        actor_email: 'admin@electromen',
        actor_role: 'admin',
        action: 'manager_deleted',
        entity_type: 'manager',
        entity_id: id,
        source: 'admin_mobile',
        summary: `Compte gestionnaire supprimé : ${data?.email ?? id}`,
      })

      sendJson(res, 200, { deleted: true, id })
      return
    }

    res.setHeader('Allow', 'GET, POST, PATCH, DELETE, OPTIONS')
    sendJson(res, 405, { error: 'Méthode non autorisée.' })
  } catch (err) {
    sendJson(res, 400, {
      error: err instanceof Error ? err.message : 'Erreur de traitement.',
    })
  }
}
