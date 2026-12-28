import { supabase } from '../lib/supabase'
import { getStatusMeta } from './config'
import type {
  GestionAuditLog,
  GestionInvestmentRecord,
  GestionManager,
  GestionOrderItem,
  GestionOrderRecord,
  GestionPaymentRecord,
  GestionPermissions,
  GestionSession,
  InvestmentTableName,
} from './types'

const INVESTMENT_TABLES: InvestmentTableName[] = [
  'investments',
  'share_subscriptions',
  'fund_requests',
  'investment_operations',
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readStr(row: Record<string, unknown>, ...keys: string[]): string | null {
  for (const key of keys) {
    const val = row[key]
    if (typeof val === 'string' && val.trim().length > 0) return val.trim()
  }
  return null
}

function readNum(row: Record<string, unknown>, ...keys: string[]): number {
  for (const key of keys) {
    const val = row[key]
    if (val === null || val === undefined || val === '') continue
    const num = typeof val === 'number' ? val : Number(val)
    if (Number.isFinite(num)) return num
  }
  return 0
}

function validateSafeUrl(raw: string | null): string | null {
  if (!raw) return null
  if (/^(javascript|data|vbscript|file):/i.test(raw)) return null
  if (raw.startsWith('/')) return raw
  try {
    const parsed = new URL(raw)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null
  } catch {
    return null
  }
}

function mapInvestmentRow(
  table: InvestmentTableName,
  row: Record<string, unknown>,
): GestionInvestmentRecord {
  const id = String(row.id ?? row.reference ?? `${table}-${Math.random().toString(36).slice(2, 8)}`)
  const rawShares = row.shares ?? row.shares_count ?? row.quantity
  const sharesCount =
    typeof rawShares === 'number' && Number.isFinite(rawShares)
      ? Math.trunc(rawShares)
      : null

  return {
    id,
    sourceTable: table,
    investorName:
      readStr(row, 'investor_name', 'full_name', 'customer_name', 'name', 'title') ||
      'Investisseur',
    investorEmail: readStr(row, 'investor_email', 'email'),
    investorPhone: readStr(row, 'investor_phone', 'phone', 'telephone'),
    title:
      readStr(row, 'offer_title', 'title', 'label', 'subject', 'type') ||
      (table === 'fund_requests' ? 'Demande de fonds' : 'Investissement'),
    amountFcfa: readNum(
      row,
      'total_fcfa',
      'amount_fcfa',
      'amount',
      'invested_fcfa',
      'share_price_fcfa',
    ),
    sharesCount,
    channel: readStr(row, 'channel', 'payment_method', 'method'),
    reference: readStr(row, 'reference', 'payment_reference', 'ref', 'code'),
    proofUrl: validateSafeUrl(
      readStr(row, 'proof_url', 'receipt_url', 'attachment_url', 'evidence_url', 'image_url'),
    ),
    message: readStr(row, 'message', 'note', 'comment', 'description', 'summary'),
    status: readStr(row, 'status', 'state') || 'pending',
    confirmedBy: readStr(row, 'confirmed_by', 'validated_by', 'reviewed_by'),
    confirmedAt: readStr(row, 'confirmed_at', 'validated_at', 'reviewed_at'),
    source: readStr(row, 'source'),
    decisionNote: readStr(row, 'decision_note'),
    createdAt: readStr(row, 'created_at', 'updated_at'),
  }
}

export async function fetchGestionInvestments(): Promise<{
  items: GestionInvestmentRecord[]
  availableTables: InvestmentTableName[]
}> {
  if (!supabase) return { items: [], availableTables: [] }

  const results: GestionInvestmentRecord[] = []
  const availableTables: InvestmentTableName[] = []

  for (const table of INVESTMENT_TABLES) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .limit(200)

    if (error) {
      const code = typeof error.code === 'string' ? error.code : ''
      if (code === '42P01' || code === 'PGRST205' || code === '42501') {
        continue
      }
      continue
    }

    availableTables.push(table)
    if (Array.isArray(data)) {
      for (const rawRow of data) {
        if (isRecord(rawRow) && rawRow.is_deleted !== true) {
          results.push(mapInvestmentRow(table, rawRow))
        }
      }
    }
  }

  results.sort((a, b) => {
    const tA = Date.parse(b.createdAt ?? '') || 0
    const tB = Date.parse(a.createdAt ?? '') || 0
    return tA - tB
  })

  return { items: results, availableTables }
}

export async function fetchGestionOrders(): Promise<GestionOrderRecord[]> {
  if (!supabase) return []

  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200)

  if (error || !Array.isArray(data)) {
    return []
  }

  return data.flatMap((row): GestionOrderRecord[] => {
    if (!isRecord(row)) return []
    const rawItems = Array.isArray(row.items) ? row.items : []
    const items: GestionOrderItem[] = rawItems.flatMap((item) => {
      if (!isRecord(item)) return []
      return [
        {
          sku: String(item.sku ?? item.ref ?? ''),
          quantity: readNum(item, 'quantity') || 1,
          price_fcfa: readNum(item, 'price_fcfa', 'price'),
        },
      ]
    })

    return [
      {
        id: String(row.id ?? row.order_code ?? ''),
        order_code: readStr(row, 'order_code') || String(row.id ?? ''),
        customer_name: readStr(row, 'customer_name') || 'Client',
        customer_phone: readStr(row, 'customer_phone') || '',
        city: readStr(row, 'city') || 'Ouagadougou',
        delivery_mode: readStr(row, 'delivery_mode') || 'pickup',
        items,
        total_fcfa: readNum(row, 'total_fcfa'),
        status: readStr(row, 'status') || 'pending',
        created_at: readStr(row, 'created_at'),
      },
    ]
  })
}

export function buildPaymentsFeed(
  investments: GestionInvestmentRecord[],
  orders: GestionOrderRecord[],
): GestionPaymentRecord[] {
  const entries: GestionPaymentRecord[] = []

  for (const inv of investments) {
    if (inv.amountFcfa <= 0 && !inv.reference) continue
    entries.push({
      id: `inv-${inv.sourceTable}-${inv.id}`,
      kind: inv.sourceTable === 'fund_requests' ? 'fund_request' : 'investment',
      label: inv.title,
      party: inv.investorName,
      amountFcfa: inv.amountFcfa,
      method: inv.channel || 'Non précisé',
      reference: inv.reference,
      status: inv.status,
      date: inv.confirmedAt || inv.createdAt,
      source: inv.source,
    })
  }

  for (const order of orders) {
    entries.push({
      id: `ord-${order.id || order.order_code}`,
      kind: 'order',
      label: `Commande ${order.order_code}`,
      party: order.customer_name,
      amountFcfa: order.total_fcfa,
      method: order.delivery_mode === 'delivery' ? 'Livraison' : 'Retrait',
      reference: order.order_code,
      status: order.status,
      date: order.created_at,
      source: 'site_web',
    })
  }

  return entries.sort((a, b) => {
    const tA = Date.parse(b.date ?? '') || 0
    const tB = Date.parse(a.date ?? '') || 0
    return tA - tB
  })
}

export async function fetchGestionAuditLogs(): Promise<GestionAuditLog[]> {
  if (!supabase) return []

  const { data, error } = await supabase
    .from('gestion_audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(150)

  if (error || !Array.isArray(data)) return []

  return data.flatMap((row): GestionAuditLog[] => {
    if (!isRecord(row)) return []
    return [
      {
        id: String(row.id ?? ''),
        actor_id: readStr(row, 'actor_id'),
        actor_email: readStr(row, 'actor_email'),
        actor_role: readStr(row, 'actor_role'),
        action: readStr(row, 'action') || 'action',
        entity_type: readStr(row, 'entity_type') || 'system',
        entity_id: readStr(row, 'entity_id'),
        source: readStr(row, 'source') || 'gestion_web',
        summary: readStr(row, 'summary') || '',
        metadata: isRecord(row.metadata) ? row.metadata : {},
        created_at: readStr(row, 'created_at'),
      },
    ]
  })
}

export async function submitInvestmentDecision(input: {
  record: GestionInvestmentRecord
  decision: 'confirmed' | 'rejected'
  note?: string
  actorEmail: string
  sessionToken?: string | null
}): Promise<{ ok: boolean; error?: string }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (input.sessionToken) {
    headers.Authorization = `Bearer ${input.sessionToken}`
  }

  // 1) Prefer server-side API route when available (Vercel production).
  try {
    const res = await fetch('/api/gestion/investments/decision', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        id: input.record.id,
        table: input.record.sourceTable,
        decision: input.decision,
        note: input.note?.trim() || null,
      }),
    })
    if (res.ok) return { ok: true }
    if (res.status === 401 || res.status === 403 || res.status === 400) {
      const payload = (await res.json().catch(() => null)) as { error?: string } | null
      return { ok: false, error: payload?.error || 'Action refusée par le serveur.' }
    }
  } catch {
    // Static/Vite preview fallback below.
  }

  // 2) Fallback: direct single-DB update via Supabase client (keeps status, confirmed_by, confirmed_at, source).
  if (!supabase) {
    return { ok: false, error: 'Connexion base de données indisponible.' }
  }

  const nowIso = new Date().toISOString()
  const { error } = await supabase
    .from(input.record.sourceTable)
    .update({
      status: input.decision,
      confirmed_by: input.actorEmail,
      confirmed_at: nowIso,
      source: 'gestion_web',
      ...(input.note?.trim() ? { decision_note: input.note.trim() } : {}),
    })
    .eq('id', input.record.id)

  if (error) {
    return { ok: false, error: error.message }
  }

  await supabase.from('gestion_audit_logs').insert({
    actor_email: input.actorEmail,
    actor_role: 'gestion',
    action: input.decision === 'confirmed' ? 'investment_confirmed' : 'investment_rejected',
    entity_type: 'investment',
    entity_id: input.record.id,
    source: 'gestion_web',
    summary: `Investissement ${input.decision === 'confirmed' ? 'confirmé' : 'refusé'} (${input.record.investorName})`,
    metadata: {
      table: input.record.sourceTable,
      amount_fcfa: input.record.amountFcfa,
      note: input.note?.trim() || null,
    },
  })

  return { ok: true }
}

export async function submitOrderStatusUpdate(input: {
  order: GestionOrderRecord
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled'
  actorEmail: string
  sessionToken?: string | null
}): Promise<{ ok: boolean; error?: string }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (input.sessionToken) {
    headers.Authorization = `Bearer ${input.sessionToken}`
  }

  try {
    const res = await fetch('/api/gestion/orders/status', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        id: input.order.id || undefined,
        order_code: input.order.order_code,
        status: input.status,
      }),
    })
    if (res.ok) return { ok: true }
    if (res.status === 401 || res.status === 403 || res.status === 400) {
      const payload = (await res.json().catch(() => null)) as { error?: string } | null
      return { ok: false, error: payload?.error || 'Action refusée par le serveur.' }
    }
  } catch {
    // Fallback below.
  }

  if (!supabase) {
    return { ok: false, error: 'Connexion base de données indisponible.' }
  }

  const updateQuery = supabase.from('orders').update({ status: input.status })
  const { error } = input.order.order_code
    ? await updateQuery.eq('order_code', input.order.order_code)
    : await updateQuery.eq('id', input.order.id)

  if (error) {
    return { ok: false, error: error.message }
  }

  await supabase.from('gestion_audit_logs').insert({
    actor_email: input.actorEmail,
    actor_role: 'gestion',
    action: 'order_status_updated',
    entity_type: 'order',
    entity_id: input.order.order_code || input.order.id,
    source: 'gestion_web',
    summary: `Commande ${input.order.order_code} → ${getStatusMeta(input.status).label}`,
    metadata: { status: input.status },
  })

  return { ok: true }
}

export async function loginGestionAccount(
  email: string,
  password: string,
): Promise<{ ok: true; session: GestionSession } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/gestion/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    })
    const payload = (await res.json().catch(() => null)) as
      | (GestionSession & { error?: string })
      | null
    if (!res.ok || !payload?.token) {
      return {
        ok: false,
        error: payload?.error || 'Identifiants invalides ou serveur non configuré.',
      }
    }
    return {
      ok: true,
      session: { token: payload.token, user: payload.user },
    }
  } catch {
    return {
      ok: false,
      error: 'Service de connexion /api/gestion/auth/login indisponible dans cet environnement.',
    }
  }
}

export async function fetchManagersApi(adminApiKey: string): Promise<{
  ok: true
  managers: GestionManager[]
} | {
  ok: false
  error: string
  status?: number
}> {
  try {
    const res = await fetch('/api/gestion/managers', {
      method: 'GET',
      headers: { Authorization: `Bearer ${adminApiKey.trim()}` },
    })
    const payload = (await res.json().catch(() => null)) as {
      managers?: GestionManager[]
      error?: string
    } | null
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: payload?.error || `Erreur serveur (${res.status}).`,
      }
    }
    return { ok: true, managers: payload?.managers ?? [] }
  } catch {
    return {
      ok: false,
      error:
        'Les endpoints serveur /api/gestion/managers seront actifs une fois déployés sur Vercel avec SUPABASE_SERVICE_ROLE_KEY et GESTION_ADMIN_API_KEY.',
    }
  }
}

export async function createManagerApi(
  adminApiKey: string,
  input: {
    email: string
    password: string
    full_name?: string
    extra_roles?: string[]
    permissions?: Partial<GestionPermissions>
  },
): Promise<{ ok: true; manager: GestionManager } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/gestion/managers', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminApiKey.trim()}`,
      },
      body: JSON.stringify({
        email: input.email.trim().toLowerCase(),
        password: input.password,
        full_name: input.full_name?.trim() || undefined,
        role: 'gestion',
        extra_roles: input.extra_roles ?? [],
        permissions: input.permissions,
      }),
    })
    const payload = (await res.json().catch(() => null)) as {
      manager?: GestionManager
      error?: string
    } | null
    if (!res.ok || !payload?.manager) {
      return { ok: false, error: payload?.error || `Erreur création (${res.status}).` }
    }
    return { ok: true, manager: payload.manager }
  } catch {
    return {
      ok: false,
      error: 'API /api/gestion/managers inaccessible dans cet aperçu local.',
    }
  }
}

export async function updateManagerApi(
  adminApiKey: string,
  patch: {
    id: string
    permissions?: GestionPermissions
    extra_roles?: string[]
    is_active?: boolean
    full_name?: string
  },
): Promise<{ ok: true; manager: GestionManager } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/gestion/managers', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminApiKey.trim()}`,
      },
      body: JSON.stringify(patch),
    })
    const payload = (await res.json().catch(() => null)) as {
      manager?: GestionManager
      error?: string
    } | null
    if (!res.ok || !payload?.manager) {
      return { ok: false, error: payload?.error || `Erreur mise à jour (${res.status}).` }
    }
    return { ok: true, manager: payload.manager }
  } catch {
    return {
      ok: false,
      error: 'API /api/gestion/managers inaccessible dans cet aperçu local.',
    }
  }
}

export async function deleteManagerApi(
  adminApiKey: string,
  id: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/gestion/managers', {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminApiKey.trim()}`,
      },
      body: JSON.stringify({ id }),
    })
    if (!res.ok) {
      const payload = (await res.json().catch(() => null)) as { error?: string } | null
      return { ok: false, error: payload?.error || `Erreur suppression (${res.status}).` }
    }
    return { ok: true }
  } catch {
    return {
      ok: false,
      error: 'API /api/gestion/managers inaccessible dans cet aperçu local.',
    }
  }
}
