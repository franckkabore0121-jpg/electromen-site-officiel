import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  REAL_BOUTIQUES_ALLOWLIST,
  applySecurityHeaders,
  getAdminWebhookConfig,
  getSupabaseAdmin,
  getSupabaseConfigError,
  isPgrst205Error,
  isValidUuid,
  readJsonBody,
  resolveGestionActor,
  sendJson,
  writeAuditLog,
} from './_shared.js'

interface SyncResult {
  attempted: boolean
  ok: boolean
  status: number | null
  error: string | null
}

async function forwardProductSync(
  action: 'create' | 'update',
  product: Record<string, unknown>,
  source: 'admin_mobile' | 'gestion_web',
): Promise<SyncResult> {
  const webhook = getAdminWebhookConfig()
  if (!webhook) {
    return {
      attempted: false,
      ok: false,
      status: null,
      error: 'Pont webhook non configuré (ADMIN_APP_API_URL / ADMIN_APP_API_KEY).',
    }
  }

  try {
    const response = await fetch(`${webhook.url}/api/admin/products-sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${webhook.apiKey}`,
        'X-ElectroMen-Source': source,
      },
      body: JSON.stringify({ action, product }),
    })
    if (!response.ok) {
      return {
        attempted: true,
        ok: false,
        status: response.status,
        error: `Échec synchronisation distante (HTTP ${response.status}).`,
      }
    }
    return { attempted: true, ok: true, status: response.status, error: null }
  } catch (err) {
    return {
      attempted: true,
      ok: false,
      status: null,
      error: err instanceof Error ? err.message : 'Erreur réseau vers l’API administrateur.',
    }
  }
}

function readFiniteNonNegative(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null
  const num = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(num) || num < 0) return null
  return num
}

/**
 * Product catalog management & Admin sync bridge for /gestion.
 * - GET: reads real rows from public.products (any authenticated actor).
 * - POST / PATCH: strictly requires `super_admin` / `admin` OR `manage_products: true`.
 *   All writes are audited in public.audit_logs and optionally synced to ADMIN_APP_API_URL.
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

    const webhookConfigured = getAdminWebhookConfig() !== null

    if (req.method === 'GET') {
      const auth = await resolveGestionActor(req, undefined, supabase)
      if (auth.authorized === false) {
        sendJson(res, auth.status, { error: auth.error })
        return
      }

      const canManageProducts =
        auth.actor.role === 'super_admin' ||
        auth.actor.role === 'admin' ||
        auth.actor.permissions.manage_products === true

      const { data, error } = await supabase
        .from('products')
        .select('*')
        .order('updated_at', { ascending: false })
        .limit(300)

      if (error) {
        const status = isPgrst205Error(error) ? 404 : 502
        sendJson(res, status, {
          error: error.message,
          code: error.code ?? (isPgrst205Error(error) ? 'PGRST205' : null),
          canManageProducts,
          syncBridgeConfigured: webhookConfigured,
        })
        return
      }

      sendJson(res, 200, {
        canManageProducts,
        boutiquesScope: REAL_BOUTIQUES_ALLOWLIST,
        syncBridgeConfigured: webhookConfigured,
        products: (data ?? []).filter((row) => {
          const rec = row as Record<string, unknown>
          return rec.is_deleted !== true && !rec.deleted_at
        }),
        restriction:
          'La création, publication et modification du catalogue produits sont réservées à l’administrateur principal (ou aux gestionnaires avec permission explicite manage_products).',
      })
      return
    }

    const auth = await resolveGestionActor(req, 'manage_products', supabase)
    if (auth.authorized === false) {
      sendJson(res, auth.status, { error: auth.error })
      return
    }

    const source: 'admin_mobile' | 'gestion_web' =
      auth.actor.sub === 'admin_api' ? 'admin_mobile' : 'gestion_web'

    if (req.method === 'POST') {
      const body = await readJsonBody(req)
      const name = typeof body.name === 'string' ? body.name.trim().slice(0, 160) : ''
      const category =
        typeof body.category === 'string' ? body.category.trim().slice(0, 80) : 'general'
      const boutique =
        typeof body.domain === 'string' && body.domain.trim()
          ? body.domain.trim()
          : typeof body.boutique === 'string' && body.boutique.trim()
            ? body.boutique.trim()
            : 'Électronique'
      const price = readFiniteNonNegative(body.price)
      const stock = readFiniteNonNegative(body.stock)
      const ref = typeof body.ref === 'string' ? body.ref.trim().slice(0, 80) : ''
      const description =
        typeof body.description === 'string' ? body.description.trim().slice(0, 2000) : ''
      const isPublished = body.is_published !== false
      const isDraft = body.is_draft === true
      const reason =
        typeof body.reason === 'string' && body.reason.trim()
          ? body.reason.trim().slice(0, 300)
          : 'Création produit depuis l’espace Gestion/Admin'

      if (name.length < 2) {
        sendJson(res, 400, { error: 'Le nom du produit doit contenir au moins 2 caractères.' })
        return
      }
      if (price === null) {
        sendJson(res, 400, { error: 'Prix invalide (nombre >= 0 requis).' })
        return
      }
      if (stock === null) {
        sendJson(res, 400, { error: 'Stock invalide (nombre >= 0 requis).' })
        return
      }
      if (!(REAL_BOUTIQUES_ALLOWLIST as readonly string[]).includes(boutique)) {
        sendJson(res, 400, {
          error: `Boutique invalide. Valeurs autorisées : ${REAL_BOUTIQUES_ALLOWLIST.join(', ')}.`,
        })
        return
      }

      const payload: Record<string, unknown> = {
        name,
        category,
        domain: boutique,
        price: Math.round(price),
        stock: Math.floor(stock),
        in_stock: Math.floor(stock) > 0,
        description,
        is_published: isPublished,
        is_draft: isDraft,
        published_on_website: isPublished && !isDraft,
      }
      if (ref) payload.ref = ref

      const { data, error } = await supabase
        .from('products')
        .insert(payload)
        .select('*')
        .single()

      if (error) {
        sendJson(res, isPgrst205Error(error) ? 404 : 502, {
          error: error.message,
          code: error.code ?? null,
        })
        return
      }

      const created = data as unknown as Record<string, unknown>
      const sync = await forwardProductSync('create', created, source)

      await writeAuditLog(supabase, {
        actor_id: auth.actor.sub,
        actor_email: auth.actor.email,
        actor_role: auth.actor.role,
        action: 'product_created',
        entity_type: 'product',
        entity_id: String(created.id ?? ''),
        source,
        summary: `Produit créé : ${name} (${boutique})`,
        reason,
        old_values: null,
        new_values: payload,
        metadata: { sync_ok: sync.ok, sync_error: sync.error },
      })

      sendJson(res, 201, { product: created, sync })
      return
    }

    if (req.method === 'PATCH') {
      const body = await readJsonBody(req)
      const id = typeof body.id === 'string' ? body.id.trim() : ''
      if (!id || (!isValidUuid(id) && id.length > 100)) {
        sendJson(res, 400, { error: 'Identifiant produit invalide.' })
        return
      }

      const reason =
        typeof body.reason === 'string' && body.reason.trim()
          ? body.reason.trim().slice(0, 300)
          : 'Mise à jour produit depuis l’espace Gestion/Admin'

      const { data: existingRow } = await supabase
        .from('products')
        .select('*')
        .eq('id', id)
        .maybeSingle()

      if (!existingRow) {
        sendJson(res, 404, { error: 'Produit introuvable.' })
        return
      }

      const patch: Record<string, unknown> = {}
      if (typeof body.name === 'string' && body.name.trim().length >= 2) {
        patch.name = body.name.trim().slice(0, 160)
      }
      if (typeof body.category === 'string' && body.category.trim()) {
        patch.category = body.category.trim().slice(0, 80)
      }
      const nextBoutique =
        typeof body.domain === 'string' && body.domain.trim()
          ? body.domain.trim()
          : typeof body.boutique === 'string' && body.boutique.trim()
            ? body.boutique.trim()
            : ''
      if (nextBoutique) {
        if (!(REAL_BOUTIQUES_ALLOWLIST as readonly string[]).includes(nextBoutique)) {
          sendJson(res, 400, {
            error: `Boutique invalide. Valeurs autorisées : ${REAL_BOUTIQUES_ALLOWLIST.join(', ')}.`,
          })
          return
        }
        patch.domain = nextBoutique
      }
      if (body.price !== undefined) {
        const price = readFiniteNonNegative(body.price)
        if (price === null) {
          sendJson(res, 400, { error: 'Prix invalide (nombre >= 0 requis).' })
          return
        }
        patch.price = Math.round(price)
      }
      if (body.stock !== undefined) {
        const stock = readFiniteNonNegative(body.stock)
        if (stock === null) {
          sendJson(res, 400, { error: 'Stock invalide (nombre >= 0 requis).' })
          return
        }
        patch.stock = Math.floor(stock)
        patch.in_stock = Math.floor(stock) > 0
      }
      if (typeof body.is_published === 'boolean') {
        patch.is_published = body.is_published
        patch.published_on_website = body.is_published && body.is_draft !== true
      }
      if (typeof body.is_draft === 'boolean') {
        patch.is_draft = body.is_draft
        if (body.is_draft) patch.published_on_website = false
      }
      if (typeof body.published_on_website === 'boolean') {
        patch.published_on_website = body.published_on_website
      }
      if (typeof body.description === 'string') {
        patch.description = body.description.trim().slice(0, 2000)
      }

      if (Object.keys(patch).length === 0) {
        sendJson(res, 400, { error: 'Aucune modification valide fournie.' })
        return
      }

      const { data, error } = await supabase
        .from('products')
        .update(patch)
        .eq('id', id)
        .select('*')
        .single()

      if (error) {
        sendJson(res, isPgrst205Error(error) ? 404 : 502, {
          error: error.message,
          code: error.code ?? null,
        })
        return
      }

      const updated = data as unknown as Record<string, unknown>
      const sync = await forwardProductSync('update', updated, source)

      await writeAuditLog(supabase, {
        actor_id: auth.actor.sub,
        actor_email: auth.actor.email,
        actor_role: auth.actor.role,
        action: 'product_updated',
        entity_type: 'product',
        entity_id: id,
        source,
        summary: `Produit mis à jour : ${String(updated.name ?? id)}`,
        reason,
        old_values: existingRow as unknown as Record<string, unknown>,
        new_values: patch,
        metadata: { sync_ok: sync.ok, sync_error: sync.error },
      })

      sendJson(res, 200, { product: updated, sync })
      return
    }

    res.setHeader('Allow', 'GET, POST, PATCH, OPTIONS')
    sendJson(res, 405, { error: 'Méthode non autorisée.' })
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Erreur interne catalogue.',
    })
  }
}
