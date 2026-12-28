import { supabase } from '../lib/supabase'
import { getStatusMeta } from './config'
import type {
  GestionAuditLog,
  GestionExtraPaymentRow,
  GestionInvestmentRecord,
  GestionInvestorAccount,
  GestionLoginMode,
  GestionOrderItem,
  GestionOrderRecord,
  GestionPaymentRecord,
  GestionSession,
  InvestmentTableName,
  PaymentActionType,
  PaymentCategory,
  PaymentTableName,
} from './types'

const INVESTMENT_TABLES: InvestmentTableName[] = [
  'investments',
  'share_subscriptions',
  'fund_requests',
  'investment_operations',
]

const INVESTOR_ACCOUNT_TABLES = ['investors', 'investor_profiles'] as const

const EXTRA_PAYMENT_SOURCES: Array<{
  table: PaymentTableName
  category: PaymentCategory
  defaultLabel: string
}> = [
  { table: 'training_payments', category: 'training', defaultLabel: 'Paiement formation' },
  { table: 'formation_payments', category: 'training', defaultLabel: 'Paiement formation' },
  { table: 'client_payments', category: 'client', defaultLabel: 'Paiement client' },
  { table: 'dividend_distributions', category: 'dividend', defaultLabel: 'Distribution dividende' },
  { table: 'dividends', category: 'dividend', defaultLabel: 'Dividende' },
  { table: 'payments', category: 'client', defaultLabel: 'Paiement' },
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

function inferPaymentCategory(
  fallback: PaymentCategory,
  row: Record<string, unknown>,
): PaymentCategory {
  const hint = `${readStr(row, 'category', 'kind', 'type', 'label', 'title') ?? ''}`
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  if (hint.includes('dividend')) return 'dividend'
  if (hint.includes('formation') || hint.includes('training') || hint.includes('academ')) {
    return 'training'
  }
  if (hint.includes('invest') || hint.includes('part') || hint.includes('share') || hint.includes('depot') || hint.includes('retrait')) {
    return 'investor'
  }
  return fallback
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
    const { data, error } = await supabase.from(table).select('*').limit(200)
    if (error) continue

    availableTables.push(table)
    if (Array.isArray(data)) {
      for (const rawRow of data) {
        if (isRecord(rawRow) && rawRow.is_deleted !== true) {
          results.push(mapInvestmentRow(table, rawRow))
        }
      }
    }
  }

  results.sort((a, b) => (Date.parse(b.createdAt ?? '') || 0) - (Date.parse(a.createdAt ?? '') || 0))
  return { items: results, availableTables }
}

export async function fetchGestionInvestors(
  sessionToken?: string | null,
): Promise<GestionInvestorAccount[]> {
  // 1) Prefer permission-checked API route.
  try {
    const headers: Record<string, string> = {}
    if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`
    const res = await fetch('/api/gestion/investors', { method: 'GET', headers })
    if (res.ok) {
      const payload = (await res.json().catch(() => null)) as {
        investors?: Array<Record<string, unknown>>
      } | null
      if (Array.isArray(payload?.investors)) {
        return payload.investors.map((row) => ({
          id: String(row.id ?? ''),
          fullName: readStr(row, 'full_name', 'name') || 'Investisseur',
          email: readStr(row, 'email'),
          phone: readStr(row, 'phone', 'telephone'),
          status: readStr(row, 'status') || 'active',
          balanceFcfa: readNum(row, 'balance_fcfa', 'wallet_balance_fcfa'),
          investedFcfa: readNum(row, 'invested_fcfa', 'total_invested_fcfa'),
          sharesCount: Math.trunc(readNum(row, 'shares_count', 'shares')),
          createdAt: readStr(row, 'created_at'),
        }))
      }
    }
  } catch {
    // Direct Supabase fallback below.
  }

  if (!supabase) return []
  for (const table of INVESTOR_ACCOUNT_TABLES) {
    const { data, error } = await supabase
      .from(table)
      .select('id, full_name, name, email, phone, telephone, status, balance_fcfa, wallet_balance_fcfa, invested_fcfa, total_invested_fcfa, shares_count, shares, created_at')
      .limit(200)

    if (error) continue
    if (Array.isArray(data)) {
      return data.flatMap((row): GestionInvestorAccount[] => {
        if (!isRecord(row)) return []
        const rec: Record<string, unknown> = row
        if (rec.is_deleted === true) return []
        return [
          {
            id: String(rec.id ?? ''),
            fullName: readStr(rec, 'full_name', 'name') || 'Investisseur',
            email: readStr(rec, 'email'),
            phone: readStr(rec, 'phone', 'telephone'),
            status: readStr(rec, 'status') || 'active',
            balanceFcfa: readNum(rec, 'balance_fcfa', 'wallet_balance_fcfa'),
            investedFcfa: readNum(rec, 'invested_fcfa', 'total_invested_fcfa'),
            sharesCount: Math.trunc(readNum(rec, 'shares_count', 'shares')),
            createdAt: readStr(rec, 'created_at'),
          },
        ]
      })
    }
  }

  return []
}

export async function fetchGestionExtraPayments(): Promise<GestionExtraPaymentRow[]> {
  if (!supabase) return []
  const rows: GestionExtraPaymentRow[] = []

  for (const source of EXTRA_PAYMENT_SOURCES) {
    const { data, error } = await supabase.from(source.table).select('*').limit(200)
    if (error || !Array.isArray(data)) continue

    for (const rawRow of data) {
      if (!isRecord(rawRow) || rawRow.is_deleted === true) continue
      const category = inferPaymentCategory(source.category, rawRow)
      const id = String(rawRow.id ?? rawRow.reference ?? `${source.table}-${rows.length}`)
      rows.push({
        id,
        sourceTable: source.table,
        category,
        label:
          readStr(rawRow, 'title', 'label', 'subject', 'course_title', 'period_label') ||
          source.defaultLabel,
        party:
          readStr(
            rawRow,
            'full_name',
            'customer_name',
            'student_name',
            'learner_name',
            'investor_name',
            'name',
            'email',
          ) || 'Titulaire',
        amountFcfa: readNum(rawRow, 'amount_fcfa', 'total_fcfa', 'amount', 'dividend_fcfa'),
        method: readStr(rawRow, 'channel', 'payment_method', 'method') || 'Non précisé',
        reference: readStr(rawRow, 'reference', 'payment_reference', 'ref', 'code'),
        status: readStr(rawRow, 'status', 'state') || 'pending',
        date: readStr(rawRow, 'confirmed_at', 'updated_at', 'created_at'),
        source: readStr(rawRow, 'source'),
        confirmedBy: readStr(rawRow, 'confirmed_by'),
      })
    }
  }

  return rows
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
  extraPayments: GestionExtraPaymentRow[] = [],
): GestionPaymentRecord[] {
  const entries: GestionPaymentRecord[] = []

  for (const extra of extraPayments) {
    entries.push({
      id: `ext-${extra.sourceTable}-${extra.id}`,
      recordId: extra.id,
      sourceTable: extra.sourceTable,
      category: extra.category,
      kind:
        extra.category === 'training'
          ? 'training'
          : extra.category === 'dividend'
            ? 'dividend'
            : extra.category === 'investor'
              ? 'investment'
              : 'client',
      label: extra.label,
      party: extra.party,
      amountFcfa: extra.amountFcfa,
      method: extra.method,
      reference: extra.reference,
      status: extra.status,
      date: extra.date,
      source: extra.source,
      confirmedBy: extra.confirmedBy,
    })
  }

  for (const inv of investments) {
    if (inv.amountFcfa <= 0 && !inv.reference) continue
    entries.push({
      id: `inv-${inv.sourceTable}-${inv.id}`,
      recordId: inv.id,
      sourceTable: inv.sourceTable,
      category: 'investor',
      kind: inv.sourceTable === 'fund_requests' ? 'fund_request' : 'investment',
      label: inv.title,
      party: inv.investorName,
      amountFcfa: inv.amountFcfa,
      method: inv.channel || 'Non précisé',
      reference: inv.reference,
      status: inv.status,
      date: inv.confirmedAt || inv.createdAt,
      source: inv.source,
      confirmedBy: inv.confirmedBy,
    })
  }

  for (const order of orders) {
    entries.push({
      id: `ord-${order.id || order.order_code}`,
      recordId: order.id || order.order_code,
      orderCode: order.order_code,
      sourceTable: 'orders',
      category: 'client',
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

  return entries.sort((a, b) => (Date.parse(b.date ?? '') || 0) - (Date.parse(a.date ?? '') || 0))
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

export async function submitPaymentAction(input: {
  payment: GestionPaymentRecord
  action: PaymentActionType
  note?: string
  actorEmail: string
  sessionToken?: string | null
}): Promise<{ ok: boolean; error?: string }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (input.sessionToken) {
    headers.Authorization = `Bearer ${input.sessionToken}`
  }

  try {
    const res = await fetch('/api/gestion/payments/action', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        id: input.payment.recordId,
        order_code: input.payment.orderCode,
        table: input.payment.sourceTable,
        category: input.payment.category,
        action: input.action,
        note: input.note?.trim() || null,
      }),
    })
    if (res.ok) return { ok: true }
    if (res.status === 401 || res.status === 403 || res.status === 400) {
      const payload = (await res.json().catch(() => null)) as { error?: string } | null
      return { ok: false, error: payload?.error || 'Action refusée par le serveur.' }
    }
  } catch {
    // Direct Supabase fallback below.
  }

  if (!supabase) {
    return { ok: false, error: 'Connexion base de données indisponible.' }
  }

  const targetStatus =
    input.action === 'share_dividend'
      ? 'distributed'
      : input.action === 'approve_payment'
        ? 'approved'
        : input.action === 'reject_payment'
          ? 'rejected'
          : 'confirmed'

  const nowIso = new Date().toISOString()
  const payload =
    input.payment.sourceTable === 'orders'
      ? { status: targetStatus === 'approved' ? 'confirmed' : targetStatus }
      : {
          status: targetStatus,
          confirmed_by: input.actorEmail,
          confirmed_at: nowIso,
          source: 'gestion_web',
          ...(input.note?.trim() ? { decision_note: input.note.trim() } : {}),
        }

  const query = supabase.from(input.payment.sourceTable).update(payload)
  const { error } =
    input.payment.sourceTable === 'orders' && input.payment.orderCode
      ? await query.eq('order_code', input.payment.orderCode)
      : await query.eq('id', input.payment.recordId)

  if (error) {
    return { ok: false, error: error.message }
  }

  await supabase.from('gestion_audit_logs').insert({
    actor_email: input.actorEmail,
    actor_role: 'gestion',
    action: input.action,
    entity_type: input.payment.category === 'dividend' ? 'dividend' : 'payment',
    entity_id: input.payment.orderCode || input.payment.recordId,
    source: 'gestion_web',
    summary: `${input.payment.label} → ${getStatusMeta(payload.status).label}`,
    metadata: {
      category: input.payment.category,
      table: input.payment.sourceTable,
      amount_fcfa: input.payment.amountFcfa,
    },
  })

  return { ok: true }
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
    // Fallback below.
  }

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

export async function fetchGestionAuthStatus(): Promise<boolean | null> {
  try {
    const res = await fetch('/api/gestion/auth/status', { method: 'GET' })
    if (!res.ok) return null
    const payload = (await res.json().catch(() => null)) as {
      authRequired?: unknown
    } | null
    return typeof payload?.authRequired === 'boolean' ? payload.authRequired : null
  } catch {
    return null
  }
}

export async function loginGestionAccount(input: {
  mode: GestionLoginMode
  email?: string
  password?: string
  masterCode?: string
}): Promise<{ ok: true; session: GestionSession } | { ok: false; error: string }> {
  try {
    const body: Record<string, string> = { mode: input.mode }
    if (input.email) body.email = input.email.trim().toLowerCase()
    if (input.password) body.password = input.password
    if (input.masterCode) body.master_code = input.masterCode.trim()

    const res = await fetch('/api/gestion/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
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

export async function fetchCurrentGestionProfile(
  sessionToken: string,
): Promise<{ ok: true; user: GestionSession['user'] } | { ok: false; status: number }> {
  try {
    const res = await fetch('/api/gestion/auth/me', {
      method: 'GET',
      headers: { Authorization: `Bearer ${sessionToken}` },
    })
    if (!res.ok) return { ok: false, status: res.status }
    const payload = (await res.json().catch(() => null)) as {
      user?: GestionSession['user']
    } | null
    if (!payload?.user) return { ok: false, status: 500 }
    return { ok: true, user: payload.user }
  } catch {
    return { ok: false, status: 0 }
  }
}
