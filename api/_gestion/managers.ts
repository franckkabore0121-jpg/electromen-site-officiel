import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  AVAILABLE_EXTRA_ROLES,
  DEFAULT_GESTION_PERMISSIONS,
  applySecurityHeaders,
  getAdminApiKeyStatus,
  getSupabaseAdmin,
  getSupabaseConfigError,
  hashPassword,
  isAdminApiKeyAuthorized,
  isAuthRequired,
  isValidEmail,
  isValidUuid,
  normalizePermissions,
  readJsonBody,
  resolveGestionActor,
  sanitizeManagerRow,
  sendJson,
  writeAuditLog,
} from './_shared.js'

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

    // Authorize either the external Admin App (GESTION_ADMIN_API_KEY) OR a live super_admin/admin session.
    // Never allow gestion_test_mode or regular gestion managers to modify roles or accounts.
    const adminKeyAuthorized = isAdminApiKeyAuthorized(req)
    let actor = {
      id: 'admin_api',
      email: 'admin@electromen.bf',
      role: 'super_admin',
      source: 'admin_mobile' as 'admin_mobile' | 'gestion_web',
    }

    if (!adminKeyAuthorized) {
      const auth = await resolveGestionActor(req, undefined, supabase)
      if (auth.authorized === false) {
        const keyStatus = getAdminApiKeyStatus()
        sendJson(res, auth.status === 401 && keyStatus === 'too_short' ? 503 : auth.status, {
          error:
            auth.status === 401 && keyStatus === 'too_short'
              ? 'Variable serveur GESTION_ADMIN_API_KEY trop courte (16 caractères minimum).'
              : auth.error,
        })
        return
      }
      const allowedRole =
        auth.actor.role === 'super_admin' ||
        auth.actor.role === 'admin' ||
        auth.actor.role === 'admin_secondary'
      if (auth.actor.sub === 'gestion_test_mode' || !allowedRole) {
        sendJson(res, 403, {
          error:
            'Seuls un administrateur principal, un administrateur secondaire ou la clé serveur GESTION_ADMIN_API_KEY peuvent gérer les comptes et rôles.',
        })
        return
      }

      actor = {
        id: auth.actor.sub,
        email: auth.actor.email,
        role: auth.actor.role,
        source: 'gestion_web',
      }
    }

    if (req.method === 'GET') {
      const { data, error } = await supabase
        .from('gestion_managers')
        .select('id, email, full_name, role, extra_roles, permissions, is_active, created_at, updated_at')
        .order('created_at', { ascending: false })

      if (error) {
        const isMissing = error.code === 'PGRST205' || error.code === '42P01'
        const isRls = error.code === '42501'
        if (isMissing) {
          sendJson(res, 200, {
            authRequired: isAuthRequired(),
            defaultPermissions: DEFAULT_GESTION_PERMISSIONS,
            availableExtraRoles: AVAILABLE_EXTRA_ROLES,
            managers: [],
            missingTables: [
              {
                table: 'gestion_managers',
                code: error.code ?? 'PGRST205',
                message: error.message,
              },
            ],
          })
          return
        }
        sendJson(res, isRls ? 403 : 502, {
          error: isRls
            ? 'Accès refusé par la politique RLS sur public.gestion_managers.'
            : error.message,
          code: error.code ?? null,
          hint: isRls ? 'Vérifiez la politique RLS ou la clé service_role sur public.gestion_managers.' : null,
        })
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
      const reason =
        typeof body.reason === 'string' && body.reason.trim()
          ? body.reason.trim().slice(0, 300)
          : 'Création du compte gestionnaire depuis l’espace Administrateur'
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
      const isPrivilegedTarget = role === 'super_admin' || role === 'admin' || role === 'admin_secondary'
      if (actor.role === 'admin_secondary' && isPrivilegedTarget) {
        sendJson(res, 403, {
          error:
            'Un administrateur secondaire peut créer des gestionnaires, mais seul l’administrateur principal peut nommer un administrateur.',
        })
        return
      }

      const rawExtraRoles = Array.isArray(body.extra_roles)
        ? body.extra_roles.filter(
            (r): r is string =>
              typeof r === 'string' &&
              (AVAILABLE_EXTRA_ROLES as readonly string[]).includes(r),
          )
        : []
      const extraRoles =
        role === 'admin_secondary' && !rawExtraRoles.includes('admin_support')
          ? ['admin_support', ...rawExtraRoles]
          : rawExtraRoles

      // Automatically activate default gestion permissions for gestion & admin_secondary.
      const basePermissions =
        role === 'gestion' || role === 'admin_secondary'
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
          code: error.code ?? null,
        })
        return
      }

      const sanitized = sanitizeManagerRow(data as unknown as Record<string, unknown>)
      await writeAuditLog(supabase, {
        actor_id: actor.id,
        actor_email: actor.email,
        actor_role: actor.role,
        action: 'manager_created',
        entity_type: 'manager',
        entity_id: sanitized.id,
        source: actor.source,
        summary: `Compte gestionnaire créé : ${sanitized.email} (rôle ${sanitized.role})`,
        reason,
        old_values: null,
        new_values: sanitized as unknown as Record<string, unknown>,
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

      const reason =
        typeof body.reason === 'string' && body.reason.trim()
          ? body.reason.trim().slice(0, 300)
          : 'Mise à jour du compte/permissions gestionnaire depuis l’espace Administrateur'

      const { data: existingRow } = await supabase
        .from('gestion_managers')
        .select('id, email, full_name, role, extra_roles, permissions, is_active, created_at, updated_at')
        .eq('id', id)
        .maybeSingle()

      const oldValues = existingRow
        ? (sanitizeManagerRow(existingRow as unknown as Record<string, unknown>) as unknown as Record<string, unknown>)
        : null

      const existingRole =
        existingRow && typeof existingRow.role === 'string' ? existingRow.role : 'gestion'
      if (
        actor.role === 'admin_secondary' &&
        (existingRole === 'super_admin' || existingRole === 'admin' || existingRole === 'admin_secondary')
      ) {
        sendJson(res, 403, {
          error:
            'Seul l’administrateur principal peut modifier un compte administrateur.',
        })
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
        const nextRole = body.role.trim().slice(0, 40)
        if (
          actor.role === 'admin_secondary' &&
          (nextRole === 'super_admin' || nextRole === 'admin' || nextRole === 'admin_secondary')
        ) {
          sendJson(res, 403, {
            error:
              'Seul l’administrateur principal peut attribuer un rôle administrateur.',
          })
          return
        }
        patch.role = nextRole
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
        sendJson(res, 502, { error: error.message, code: error.code ?? null })
        return
      }

      const sanitized = sanitizeManagerRow(data as unknown as Record<string, unknown>)
      await writeAuditLog(supabase, {
        actor_id: actor.id,
        actor_email: actor.email,
        actor_role: actor.role,
        action: 'manager_updated',
        entity_type: 'manager',
        entity_id: sanitized.id,
        source: actor.source,
        summary: `Permissions/rôles mis à jour pour ${sanitized.email}`,
        reason,
        old_values: oldValues,
        new_values: sanitized as unknown as Record<string, unknown>,
        metadata: {
          updated_fields: Object.keys(patch).filter((k) => k !== 'password_hash'),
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

      const reason =
        typeof body.reason === 'string' && body.reason.trim()
          ? body.reason.trim().slice(0, 300)
          : 'Suppression du compte gestionnaire depuis l’espace Administrateur'

      const { data: existingRow } = await supabase
        .from('gestion_managers')
        .select('id, email, full_name, role, extra_roles, permissions, is_active, created_at, updated_at')
        .eq('id', id)
        .maybeSingle()

      const existingRole =
        existingRow && typeof existingRow.role === 'string' ? existingRow.role : 'gestion'
      if (
        actor.role === 'admin_secondary' &&
        (existingRole === 'super_admin' || existingRole === 'admin' || existingRole === 'admin_secondary')
      ) {
        sendJson(res, 403, {
          error:
            'Seul l’administrateur principal peut supprimer un compte administrateur.',
        })
        return
      }

      const { data, error } = await supabase
        .from('gestion_managers')
        .delete()
        .eq('id', id)
        .select('id, email')
        .maybeSingle()

      if (error) {
        sendJson(res, 502, { error: error.message, code: error.code ?? null })
        return
      }

      await writeAuditLog(supabase, {
        actor_id: actor.id,
        actor_email: actor.email,
        actor_role: actor.role,
        action: 'manager_deleted',
        entity_type: 'manager',
        entity_id: id,
        source: actor.source,
        summary: `Compte gestionnaire supprimé : ${data?.email ?? id}`,
        reason,
        old_values: existingRow
          ? (sanitizeManagerRow(existingRow as unknown as Record<string, unknown>) as unknown as Record<string, unknown>)
          : null,
        new_values: null,
      })

      sendJson(res, 200, { deleted: true, id })
      return
    }

    res.setHeader('Allow', 'GET, POST, PATCH, DELETE, OPTIONS')
    sendJson(res, 405, { error: 'Méthode non autorisée.' })
  } catch (err) {
    sendJson(res, 500, {
      error:
        err instanceof Error
          ? err.message
          : 'Erreur interne lors du traitement des gestionnaires.',
    })
  }
}
