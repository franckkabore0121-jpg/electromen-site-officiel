import { supabase } from '../lib/supabase'
import { getStatusMeta } from './config'
import type {
  FinanceOverviewResponse,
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
  MissingTableDiagnostic,
  PaymentActionType,
  PaymentCategory,
  PaymentTableName,
  StocksOverviewResponse,
  TreasuryOverviewResponse,
} from './types'

const INVESTMENT_TABLES: InvestmentTableName[] = [
  'investments',
  'share_subscriptions',
  'fund_requests',
  'investment_operations',
]

const INVESTOR_ACCOUNT_TABLES = ['investors', 'investor_profiles'] as const

const MONITORED_OPTIONAL_TABLES = [
  'boutiques',
  'investor_activities',
  'investor_documents',
] as const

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

function isPgrst205(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const code = (error as { code?: unknown }).code
  const message = String((error as { message?: unknown }).message ?? '')
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    message.includes('PGRST205') ||
    message.toLowerCase().includes('could not find the table')
  )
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
  if (
    hint.includes('invest') ||
    hint.includes('part') ||
    hint.includes('share') ||
    hint.includes('depot') ||
    hint.includes('retrait')
  ) {
    return 'investor'
  }
  return fallback
}

function mapAuditRow(row: Record<string, unknown>): GestionAuditLog {
  const details = isRecord(row.details) ? row.details : {}
  const action = readStr(row, 'action') || 'action'
  const entity = readStr(row, 'entity', 'entity_type') || 'system'
  const summary =
    readStr(details, 'summary') ||
    readStr(row, 'summary') ||
    `${action} (${entity})`

  return {
    id: String(row.id ?? ''),
    actor_id: readStr(details, 'actor_id'),
    actor_email: readStr(row, 'admin_email', 'actor_email'),
    actor_role: readStr(details, 'actor_role') || 'gestion',
    action,
    entity_type: entity,
    entity_id: readStr(row, 'entity_id'),
    source: readStr(details, 'source') || 'gestion_web',
    summary,
    reason: readStr(details, 'reason'),
    old_values: isRecord(details.old_values) ? details.old_values : null,
    new_values: isRecord(details.new_values) ? details.new_values : null,
    metadata: details,
    created_at: readStr(row, 'created_at'),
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

export async function fetchMonitoredTableDiagnostics(): Promise<MissingTableDiagnostic[]> {
  if (!supabase) return []
  const missing: MissingTableDiagnostic[] = []
  for (const table of MONITORED_OPTIONAL_TABLES) {
    const { error } = await supabase.from(table).select('*', { head: true, count: 'exact' })
    if (error && isPgrst205(error)) {
      missing.push({
        table,
        code: error.code ?? 'PGRST205',
        message: error.message,
      })
    }
  }
  return missing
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
): Promise<{
  investors: GestionInvestorAccount[]
  missingTables: MissingTableDiagnostic[]
}> {
  // 1) Prefer permission-checked API route with no-store for immediate zeroing/deletion reflection.
  try {
    const headers: Record<string, string> = { 'Cache-Control': 'no-store' }
    if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`
    const res = await fetch('/api/gestion/investors', {
      method: 'GET',
      cache: 'no-store',
      headers,
    })
    if (res.ok) {
      const payload = (await res.json().catch(() => null)) as {
        investors?: Array<Record<string, unknown>>
        missingTables?: MissingTableDiagnostic[]
      } | null
      if (Array.isArray(payload?.investors)) {
        return {
          investors: payload.investors.map((row) => ({
            id: String(row.id ?? ''),
            fullName: readStr(row, 'full_name', 'name') || 'Investisseur',
            email: readStr(row, 'email'),
            phone: readStr(row, 'phone', 'telephone'),
            status: readStr(row, 'status') || 'active',
            balanceFcfa: readNum(row, 'balance_fcfa', 'wallet_balance_fcfa'),
            investedFcfa: readNum(row, 'invested_fcfa', 'total_invested_fcfa'),
            dividendsFcfa: readNum(row, 'dividends_fcfa', 'total_dividends_fcfa'),
            sharesCount: Math.trunc(readNum(row, 'shares_count', 'shares')),
            createdAt: readStr(row, 'created_at'),
          })),
          missingTables: Array.isArray(payload?.missingTables) ? payload.missingTables : [],
        }
      }
    }
  } catch {
    // Direct Supabase fallback below (zero mocked data).
  }

  if (!supabase) return { investors: [], missingTables: [] }
  const missingTables: MissingTableDiagnostic[] = []
  for (const table of INVESTOR_ACCOUNT_TABLES) {
    const { data, error } = await supabase.from(table).select('*').limit(200)

    if (error) {
      if (isPgrst205(error)) {
        missingTables.push({
          table,
          code: error.code ?? 'PGRST205',
          message: error.message,
        })
      }
      continue
    }
    if (Array.isArray(data)) {
      return {
        investors: data.flatMap((row): GestionInvestorAccount[] => {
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
              dividendsFcfa: readNum(rec, 'dividends_fcfa', 'total_dividends_fcfa'),
              sharesCount: Math.trunc(readNum(rec, 'shares_count', 'shares')),
              createdAt: readStr(rec, 'created_at'),
            },
          ]
        }),
        missingTables,
      }
    }
  }

  return { investors: [], missingTables }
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

/**
 * Strictly scoped Gestion & Financement audit entities.
 * Global login/connection/account/role audits remain exclusively in the Admin space.
 */
export const GESTION_FINANCE_AUDIT_ENTITIES = [
  'finance_operation',
  'finance_lot',
  'finance_coefficient_snapshot',
  'finance_payment',
  'finance_ledger',
  'finance_ledger_entry',
  'stock_movement',
  'stock',
  'sale',
  'treasury_entry',
  'investment',
  'investor',
  'payment',
  'dividend',
  'order',
] as const

const GESTION_FINANCE_ENTITY_SET = new Set<string>(GESTION_FINANCE_AUDIT_ENTITIES)
const EXCLUDED_AUDIT_ACTION_RE = /^(auth|login|logout|session|manager|role|account|user)_/i

export function isGestionFinanceAuditLog(log: Pick<GestionAuditLog, 'entity_type' | 'action'>): boolean {
  return (
    GESTION_FINANCE_ENTITY_SET.has(log.entity_type) &&
    !EXCLUDED_AUDIT_ACTION_RE.test(log.action)
  )
}

/**
 * Single Admin Audit table (public.audit_logs — ZERO second audit journal),
 * strictly filtered to gestion & financement operations.
 */
export async function fetchGestionAuditLogs(
  sessionToken?: string | null,
): Promise<{
  logs: GestionAuditLog[]
  sourceDatabase: string
  missingTables: MissingTableDiagnostic[]
  policyError?: string | null
}> {
  try {
    const headers: Record<string, string> = { 'Cache-Control': 'no-store' }
    if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`
    const res = await fetch('/api/gestion/logs?limit=150', {
      method: 'GET',
      cache: 'no-store',
      headers,
    })
    if (res.ok) {
      const payload = (await res.json().catch(() => null)) as {
        logs?: Array<Record<string, unknown>>
        sourceDatabase?: string
        missingTables?: MissingTableDiagnostic[]
      } | null
      if (Array.isArray(payload?.logs)) {
        return {
          logs: payload.logs.filter(isRecord).map(mapAuditRow).filter(isGestionFinanceAuditLog),
          sourceDatabase: payload.sourceDatabase || 'site_supabase',
          missingTables: Array.isArray(payload.missingTables) ? payload.missingTables : [],
          policyError: null,
        }
      }
    }
  } catch {
    // Fallback direct query against public.audit_logs below.
  }

  if (!supabase) return { logs: [], sourceDatabase: 'none', missingTables: [], policyError: null }

  const { data, error } = await supabase
    .from('audit_logs')
    .select('id, admin_email, action, entity, entity_id, details, created_at')
    .in('entity', [...GESTION_FINANCE_AUDIT_ENTITIES])
    .order('created_at', { ascending: false })
    .limit(150)

  if (error) {
    if (isPgrst205(error)) {
      return {
        logs: [],
        sourceDatabase: 'site_supabase',
        missingTables: [
          { table: 'audit_logs', code: error.code ?? 'PGRST205', message: error.message },
        ],
        policyError: null,
      }
    }
    return {
      logs: [],
      sourceDatabase: 'site_supabase',
      missingTables: [],
      policyError:
        error.code === '42501'
          ? 'Politique RLS manquante ou accès refusé (42501) sur public.audit_logs.'
          : `[${error.code ?? 'ERR'}] ${error.message}`,
    }
  }

  return {
    logs: Array.isArray(data)
      ? data.filter(isRecord).map(mapAuditRow).filter(isGestionFinanceAuditLog)
      : [],
    sourceDatabase: 'site_supabase',
    missingTables: [],
    policyError: null,
  }
}

export async function fetchFinanceOverview(
  sessionToken?: string | null,
): Promise<FinanceOverviewResponse> {
  const empty: FinanceOverviewResponse = {
    ok: false,
    boutiquesScope: ['Électronique', 'Informatique', 'Électrotechnique'],
    summary: {
      operations_count: 0,
      total_cash_collected_fcfa: '0.0000',
      total_cogs_fcfa: '0.0000',
      total_expenses_fcfa: '0.0000',
      total_net_result_fcfa: '0.0000',
      total_investor_share_fcfa: '0.0000',
      total_capital_invested_fcfa: '0.0000',
      total_remaining_capital_fcfa: '0.0000',
    },
    operations: [],
    lots: [],
    snapshots: [],
    payments: [],
    ledger: [],
    missingTables: [],
  }

  try {
    const headers: Record<string, string> = { 'Cache-Control': 'no-store' }
    if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`
    const res = await fetch('/api/gestion/finance', {
      method: 'GET',
      cache: 'no-store',
      headers,
    })
    const payload = (await res.json().catch(() => null)) as
      | (FinanceOverviewResponse & { error?: string })
      | null
    if (!res.ok || !payload) {
      return {
        ...empty,
        error: payload?.error || `HTTP ${res.status} sur /api/gestion/finance`,
        missingTables: Array.isArray(payload?.missingTables) ? payload.missingTables : [],
      }
    }
    const normalizedSnapshots = Array.isArray(payload.snapshots)
      ? payload.snapshots.map((snap) => ({
          ...snap,
          created_at:
            readStr(snap as unknown as Record<string, unknown>, 'created_at', 'changed_at', 'recorded_at') ??
            null,
        }))
      : []
    return {
      ...payload,
      snapshots: normalizedSnapshots,
      schemaWarnings: Array.isArray(payload.schemaWarnings) ? payload.schemaWarnings : [],
    }
  } catch {
    return {
      ...empty,
      error: 'Route /api/gestion/finance indisponible dans cet environnement.',
    }
  }
}

export async function submitFinanceAction(
  body: Record<string, unknown>,
  sessionToken?: string | null,
): Promise<{ ok: boolean; error?: string; idempotentReplay?: boolean; data?: Record<string, unknown> }> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    }
    if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`
    const res = await fetch('/api/gestion/finance', {
      method: 'POST',
      cache: 'no-store',
      headers,
      body: JSON.stringify(body),
    })
    const payload = (await res.json().catch(() => null)) as
      | (Record<string, unknown> & { error?: string; idempotentReplay?: boolean })
      | null
    if (!res.ok) {
      return {
        ok: false,
        error: payload?.error || `Action refusée (HTTP ${res.status}).`,
      }
    }
    return {
      ok: true,
      idempotentReplay: payload?.idempotentReplay === true,
      data: payload ?? undefined,
    }
  } catch {
    return { ok: false, error: 'Impossible de joindre /api/gestion/finance.' }
  }
}

export async function fetchStocksOverview(
  sessionToken?: string | null,
): Promise<StocksOverviewResponse> {
  const empty: StocksOverviewResponse = {
    ok: false,
    boutiquesScope: ['Électronique', 'Informatique', 'Électrotechnique'],
    totals: {
      total_in: '0.0000',
      total_out: '0.0000',
      total_reserved: '0.0000',
      total_returned: '0.0000',
      total_damaged: '0.0000',
      net_available: '0.0000',
    },
    balances: [],
    movements: [],
    missingTables: [],
  }

  try {
    const headers: Record<string, string> = { 'Cache-Control': 'no-store' }
    if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`
    const res = await fetch('/api/gestion/stocks', {
      method: 'GET',
      cache: 'no-store',
      headers,
    })
    const payload = (await res.json().catch(() => null)) as
      | (StocksOverviewResponse & { error?: string })
      | null
    if (!res.ok || !payload) {
      return {
        ...empty,
        error: payload?.error || `HTTP ${res.status} sur /api/gestion/stocks`,
        missingTables: Array.isArray(payload?.missingTables) ? payload.missingTables : [],
      }
    }
    return payload
  } catch {
    return {
      ...empty,
      error: 'Route /api/gestion/stocks indisponible dans cet environnement.',
    }
  }
}

export async function submitStockMovement(
  body: Record<string, unknown>,
  sessionToken?: string | null,
): Promise<{ ok: boolean; error?: string; data?: Record<string, unknown> }> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    }
    if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`
    const res = await fetch('/api/gestion/stocks', {
      method: 'POST',
      cache: 'no-store',
      headers,
      body: JSON.stringify(body),
    })
    const payload = (await res.json().catch(() => null)) as
      | (Record<string, unknown> & { error?: string })
      | null
    if (!res.ok) {
      return {
        ok: false,
        error: payload?.error || `Mouvement refusé (HTTP ${res.status}).`,
      }
    }
    return { ok: true, data: payload ?? undefined }
  } catch {
    return { ok: false, error: 'Impossible de joindre /api/gestion/stocks.' }
  }
}

export async function fetchTreasuryOverview(
  sessionToken?: string | null,
): Promise<TreasuryOverviewResponse> {
  const empty: TreasuryOverviewResponse = {
    ok: false,
    balances: {
      cash: '0.0000',
      mobile_money: '0.0000',
      bank: '0.0000',
      total_liquidity: '0.0000',
      revenue_excl_transfers: '0.0000',
      expenses_excl_transfers: '0.0000',
      internal_transfers_volume: '0.0000',
    },
    entries: [],
    missingTables: [],
  }

  try {
    const headers: Record<string, string> = { 'Cache-Control': 'no-store' }
    if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`
    const res = await fetch('/api/gestion/treasury', {
      method: 'GET',
      cache: 'no-store',
      headers,
    })
    const payload = (await res.json().catch(() => null)) as
      | (TreasuryOverviewResponse & { error?: string })
      | null
    if (!res.ok || !payload) {
      return {
        ...empty,
        error: payload?.error || `HTTP ${res.status} sur /api/gestion/treasury`,
        missingTables: Array.isArray(payload?.missingTables) ? payload.missingTables : [],
      }
    }
    return payload
  } catch {
    return {
      ...empty,
      error: 'Route /api/gestion/treasury indisponible dans cet environnement.',
    }
  }
}

export async function submitTreasuryEntry(
  body: Record<string, unknown>,
  sessionToken?: string | null,
): Promise<{ ok: boolean; error?: string; idempotentReplay?: boolean; data?: Record<string, unknown> }> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    }
    if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`
    const res = await fetch('/api/gestion/treasury', {
      method: 'POST',
      cache: 'no-store',
      headers,
      body: JSON.stringify(body),
    })
    const payload = (await res.json().catch(() => null)) as
      | (Record<string, unknown> & { error?: string; idempotentReplay?: boolean })
      | null
    if (!res.ok) {
      return {
        ok: false,
        error: payload?.error || `Écriture trésorerie refusée (HTTP ${res.status}).`,
      }
    }
    return {
      ok: true,
      idempotentReplay: payload?.idempotentReplay === true,
      data: payload ?? undefined,
    }
  } catch {
    return { ok: false, error: 'Impossible de joindre /api/gestion/treasury.' }
  }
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
      cache: 'no-store',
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

  await supabase.from('audit_logs').insert({
    admin_email: input.actorEmail,
    action: input.action,
    entity: input.payment.category === 'dividend' ? 'dividend' : 'payment',
    entity_id: input.payment.orderCode || input.payment.recordId,
    details: {
      source: 'gestion_web',
      actor_role: 'gestion',
      summary: `${input.payment.label} → ${getStatusMeta(payload.status).label}`,
      reason: input.note?.trim() || `Action manuelle : ${input.action}`,
      old_values: { status: input.payment.status },
      new_values: payload,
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
      cache: 'no-store',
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
  const newValues = {
    status: input.decision,
    confirmed_by: input.actorEmail,
    confirmed_at: nowIso,
    source: 'gestion_web',
    ...(input.note?.trim() ? { decision_note: input.note.trim() } : {}),
  }
  const { error } = await supabase
    .from(input.record.sourceTable)
    .update(newValues)
    .eq('id', input.record.id)

  if (error) {
    return { ok: false, error: error.message }
  }

  await supabase.from('audit_logs').insert({
    admin_email: input.actorEmail,
    action: input.decision === 'confirmed' ? 'investment_confirmed' : 'investment_rejected',
    entity: 'investment',
    entity_id: input.record.id,
    details: {
      source: 'gestion_web',
      actor_role: 'gestion',
      summary: `Investissement ${input.decision === 'confirmed' ? 'confirmé' : 'refusé'} (${input.record.investorName})`,
      reason: input.note?.trim() || `Décision manuelle : ${input.decision}`,
      old_values: { status: input.record.status },
      new_values: newValues,
      table: input.record.sourceTable,
      amount_fcfa: input.record.amountFcfa,
    },
  })

  return { ok: true }
}

export async function submitOrderStatusUpdate(input: {
  order: GestionOrderRecord
  status:
    | 'pending'
    | 'partial_paid'
    | 'paid'
    | 'confirmed'
    | 'completed'
    | 'cancelled'
    | 'refunded'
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
      cache: 'no-store',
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

  await supabase.from('audit_logs').insert({
    admin_email: input.actorEmail,
    action: 'order_status_updated',
    entity: 'order',
    entity_id: input.order.order_code || input.order.id,
    details: {
      source: 'gestion_web',
      actor_role: 'gestion',
      summary: `Commande ${input.order.order_code} → ${getStatusMeta(input.status).label}`,
      reason: `Mise à jour manuelle du statut vers ${input.status}`,
      old_values: { status: input.order.status },
      new_values: { status: input.status },
    },
  })

  return { ok: true }
}

export async function fetchGestionAuthStatus(): Promise<boolean | null> {
  try {
    const res = await fetch('/api/gestion/auth/status', {
      method: 'GET',
      cache: 'no-store',
    })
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
      cache: 'no-store',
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
      cache: 'no-store',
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

export async function submitSale(
  input: {
    boutique: string
    sku?: string
    produit?: string
    quantite: number
    montant: number
    compte: 'caisse' | 'mobile_money' | 'banque' | 'cash' | 'bank'
    reference: string
    mode: string
  },
  sessionToken?: string | null,
): Promise<{ ok: boolean; error?: string; data?: Record<string, unknown> }> {
  try {
    const sku = (input.sku ?? '').trim()
    const produit = (input.produit ?? '').trim()
    const reference = (input.reference ?? '').trim()
    if (!sku) {
      return { ok: false, error: 'SKU / référence produit obligatoire.' }
    }
    if (!produit) {
      return { ok: false, error: 'Nom du produit obligatoire.' }
    }
    if (!Number.isFinite(input.quantite) || input.quantite <= 0) {
      return { ok: false, error: 'Quantité invalide (doit être > 0).' }
    }
    if (!Number.isFinite(input.montant) || input.montant <= 0) {
      return { ok: false, error: 'Montant invalide (doit être > 0).' }
    }
    if (!reference) {
      return { ok: false, error: 'Référence client / reçu obligatoire.' }
    }
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    }
    if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`
    const res = await fetch('/api/gestion/stocks', {
      method: 'POST',
      cache: 'no-store',
      headers,
      body: JSON.stringify({
        action: 'sale',
        boutique: input.boutique,
        sku,
        produit,
        quantite: input.quantite,
        montant_fcfa: input.montant,
        compte: input.compte,
        reference,
        mode: input.mode,
      }),
    })
    const payload = (await res.json().catch(() => null)) as
      | (Record<string, unknown> & { error?: string })
      | null
    if (!res.ok) {
      return { ok: false, error: payload?.error || 'Vente refusée (HTTP ' + res.status + ').' }
    }
    return { ok: true, data: payload ?? undefined }
  } catch {
    return { ok: false, error: 'Impossible de joindre l’API de vente.' }
  }
}
