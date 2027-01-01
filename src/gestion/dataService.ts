import { supabase } from '../lib/supabase'
import { getStatusMeta } from './config'
import type {
  FinanceBoutique,
  FinanceOverviewResponse,
  GestionAuditLog,
  GestionCatalogProduct,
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
  StockBalanceRow,
  StockMovementRecord,
  StockMovementType,
  StocksOverviewResponse,
  TreasuryEntryRecord,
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

const BOUTIQUES_SCOPE: FinanceBoutique[] = [
  'Électronique',
  'Informatique',
  'Électrotechnique',
]

const SCALE = 10000n
const COEFF_SCALE = 1000000n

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

function isMissingColumnError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const code = String((error as { code?: unknown }).code ?? '')
  const msg = String((error as { message?: unknown }).message ?? '').toLowerCase()
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    msg.includes('does not exist') ||
    (msg.includes('column') && msg.includes('schema cache'))
  )
}

function parseScaled(raw: unknown, scaleDigits: number): bigint | null {
  if (raw === null || raw === undefined || raw === '') return null
  const str = String(raw).trim().replace(',', '.')
  if (!/^-?\d+(\.\d+)?$/.test(str)) return null
  const neg = str.startsWith('-')
  const unsigned = neg ? str.slice(1) : str
  const [intPart = '0', fracPart = ''] = unsigned.split('.')
  const padded = (fracPart + '0'.repeat(scaleDigits)).slice(0, scaleDigits)
  const value = BigInt(intPart) * 10n ** BigInt(scaleDigits) + BigInt(padded)
  return neg ? -value : value
}

function fmtScaled(value: bigint, scaleDigits = 4): string {
  const neg = value < 0n
  const abs = neg ? -value : value
  const factor = 10n ** BigInt(scaleDigits)
  const intPart = abs / factor
  const fracPart = (abs % factor).toString().padStart(scaleDigits, '0')
  return `${neg ? '-' : ''}${intPart.toString()}.${fracPart}`
}

function parsePosScaled(raw: unknown): bigint | null {
  const v = parseScaled(raw, 4)
  return v !== null && v > 0n ? v : null
}

function parseNonNegDecimal(raw: unknown): string | null {
  const v = parseScaled(raw, 4)
  return v !== null && v >= 0n ? fmtScaled(v, 4) : null
}

function parsePosCoeff(raw: unknown): string | null {
  const v = parseScaled(raw, 6)
  return v !== null && v > 0n ? fmtScaled(v, 6) : null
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

function formatDbError(error: { code?: string | null; message?: string | null }, table: string): string {
  if (error.code === '42501') {
    return `Accès refusé par la politique de sécurité RLS sur public.${table} (code 42501).`
  }
  if (error.code === '23505') {
    return `Doublon détecté sur public.${table} (code 23505) : ${error.message ?? 'clé déjà existante'}.`
  }
  if (isPgrst205(error)) {
    return `Table public.${table} absente (PGRST205). Exécutez la migration SQL correspondante.`
  }
  return `[${error.code ?? 'ERR'}] ${table} : ${error.message ?? 'erreur base de données'}`
}

function shouldFallbackToSupabase(status: number, isJson: boolean): boolean {
  return !isJson || status === 404 || status === 405 || status === 502 || status === 503 || status === 504
}

function computeOperationMetrics(op: Record<string, unknown>) {
  const cash = parseScaled(op.cash_collected_fcfa, 4) ?? 0n
  const cogs = parseScaled(op.cogs_fcfa, 4) ?? 0n
  const expenses = parseScaled(op.expenses_fcfa, 4) ?? 0n
  const netResult = cash - cogs - expenses
  const overrideEnabled =
    op.override_enabled === true && op.override_pct !== null && op.override_pct !== undefined
  const activePctScaled = overrideEnabled
    ? (parseScaled(op.override_pct, 4) ?? 0n)
    : (parseScaled(op.investor_share_pct ?? '15', 4) ?? 150000n)
  const investorShare = netResult > 0n ? (netResult * activePctScaled) / (100n * SCALE) : 0n
  const lossToImpute = netResult < 0n ? -netResult : 0n
  return {
    net_result_fcfa: fmtScaled(netResult, 4),
    investor_share_fcfa: fmtScaled(investorShare, 4),
    loss_imputation_fcfa: fmtScaled(lossToImpute, 4),
    active_share_pct: fmtScaled(activePctScaled, 4),
    is_override_active: overrideEnabled,
  }
}

function computeLotLandedCost(lot: Record<string, unknown>) {
  const qty = parseScaled(lot.quantity, 4) ?? 0n
  const unitPurchase = parseScaled(lot.unit_purchase_fcfa, 4) ?? 0n
  const transport = parseScaled(lot.transport_fcfa, 4) ?? 0n
  const customs = parseScaled(lot.customs_fcfa, 4) ?? 0n
  const otherFees = parseScaled(lot.other_fees_fcfa, 4) ?? 0n
  const coeff = parseScaled(lot.pricing_coefficient, 6) ?? COEFF_SCALE
  const purchaseTotal = (qty * unitPurchase) / SCALE
  const totalLanded = purchaseTotal + transport + customs + otherFees
  const unitLanded = qty > 0n ? (totalLanded * SCALE) / qty : 0n
  const sellingUnit = (unitLanded * coeff) / COEFF_SCALE
  return {
    total_landed_cost_fcfa: fmtScaled(totalLanded, 4),
    unit_landed_cost_fcfa: fmtScaled(unitLanded, 4),
    selling_price_unit_fcfa: fmtScaled(sellingUnit, 4),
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
  const id = String(
    row.id ??
      row.reference ??
      row.ref ??
      `${table}-${String(row.created_at ?? row.email ?? row.investor_email ?? 'row')}`,
  )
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

export async function createGestionInvestment(input: {
  investorName: string
  investorEmail?: string
  investorPhone?: string
  title: string
  amountFcfa: number
  sharesCount?: number | null
  channel: string
  reference?: string
  status: 'pending' | 'confirmed'
  message?: string
  actorEmail: string
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: 'Connexion Supabase non initialisée.' }
  }
  const investorName = input.investorName.trim()
  const title = input.title.trim()
  if (!investorName || !title) {
    return { ok: false, error: 'Nom de l’investisseur et intitulé obligatoires.' }
  }
  if (!Number.isFinite(input.amountFcfa) || input.amountFcfa <= 0) {
    return { ok: false, error: 'Le montant FCFA doit être strictement positif.' }
  }
  const nowIso = new Date().toISOString()
  const ref = input.reference?.trim() || `INV-${Date.now()}`
  const payload: Record<string, unknown> = {
    investor_name: investorName,
    investor_email: input.investorEmail?.trim() || null,
    investor_phone: input.investorPhone?.trim() || null,
    title,
    amount_fcfa: Math.round(input.amountFcfa),
    shares_count:
      typeof input.sharesCount === 'number' && Number.isFinite(input.sharesCount) && input.sharesCount > 0
        ? Math.trunc(input.sharesCount)
        : null,
    channel: input.channel.trim() || 'Mobile Money',
    reference: ref,
    status: input.status,
    message: input.message?.trim() || null,
    source: 'gestion_web',
    ...(input.status === 'confirmed'
      ? { confirmed_by: input.actorEmail, confirmed_at: nowIso }
      : {}),
  }

  const { data, error } = await supabase.from('investments').insert(payload).select('*').single()
  if (error) {
    // Fallback for minimal investments table schema
    if (isMissingColumnError(error)) {
      const minimal: Record<string, unknown> = {
        investor_name: investorName,
        investor_email: input.investorEmail?.trim() || null,
        investor_phone: input.investorPhone?.trim() || null,
        amount_fcfa: Math.round(input.amountFcfa),
        status: input.status,
        reference: ref,
        note: input.message?.trim() || title,
      }
      const retry = await supabase.from('investments').insert(minimal).select('*').single()
      if (retry.error) {
        return { ok: false, error: formatDbError(retry.error, 'investments') }
      }
      await supabase.from('audit_logs').insert({
        admin_email: input.actorEmail,
        action: 'investment_created',
        entity: 'investment',
        entity_id: String((retry.data as Record<string, unknown>)?.id ?? ref),
        details: {
          source: 'gestion_web',
          actor_role: 'gestion',
          summary: `Investissement enregistré : ${investorName} — ${Math.round(input.amountFcfa)} FCFA`,
          reason: input.message?.trim() || title,
          new_values: minimal,
        },
      })
      return { ok: true }
    }
    return { ok: false, error: formatDbError(error, 'investments') }
  }

  await supabase.from('audit_logs').insert({
    admin_email: input.actorEmail,
    action: 'investment_created',
    entity: 'investment',
    entity_id: String((data as Record<string, unknown>)?.id ?? ref),
    details: {
      source: 'gestion_web',
      actor_role: 'gestion',
      summary: `Investissement enregistré : ${investorName} — ${Math.round(input.amountFcfa)} FCFA`,
      reason: input.message?.trim() || title,
      new_values: payload,
    },
  })

  return { ok: true }
}

export async function fetchGestionInvestors(
  sessionToken?: string | null,
): Promise<{
  investors: GestionInvestorAccount[]
  missingTables: MissingTableDiagnostic[]
}> {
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
    // Direct Supabase fallback below.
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
      const realCost = item.real_cost_fcfa ?? item.unit_cost_fcfa ?? item.cost_fcfa
      return [
        {
          sku: String(item.sku ?? item.ref ?? ''),
          quantity: readNum(item, 'quantity') || 1,
          price_fcfa: readNum(item, 'price_fcfa', 'price'),
          ...(realCost !== undefined && realCost !== null && Number.isFinite(Number(realCost))
            ? { real_cost_fcfa: Number(realCost) }
            : {}),
          ...(typeof item.product_name === 'string' && item.product_name.trim()
            ? { product_name: item.product_name.trim() }
            : typeof item.name === 'string' && item.name.trim()
              ? { product_name: item.name.trim() }
              : {}),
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
    boutiquesScope: BOUTIQUES_SCOPE,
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
    schemaWarnings: [],
  }

  try {
    const headers: Record<string, string> = { 'Cache-Control': 'no-store' }
    if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`
    const res = await fetch('/api/gestion/finance', {
      method: 'GET',
      cache: 'no-store',
      headers,
    })
    const contentType = res.headers.get('content-type') ?? ''
    const isJson = contentType.includes('application/json')
    if (isJson) {
      const payload = (await res.json().catch(() => null)) as
        | (FinanceOverviewResponse & { error?: string })
        | null
      if (res.ok && payload) {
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
      }
      if (!shouldFallbackToSupabase(res.status, true)) {
        return {
          ...empty,
          error: payload?.error || `HTTP ${res.status} sur /api/gestion/finance`,
          missingTables: Array.isArray(payload?.missingTables) ? payload.missingTables : [],
        }
      }
    }
  } catch {
    // Fallback to direct Supabase query below.
  }

  if (!supabase) {
    return {
      ...empty,
      error: 'Connexion Supabase non initialisée.',
    }
  }

  const missingTables: MissingTableDiagnostic[] = []
  const schemaWarnings: string[] = []
  const client = supabase

  const loadTable = async (table: string, orderCol = 'created_at'): Promise<Array<Record<string, unknown>>> => {
    const first = await client.from(table).select('*').order(orderCol, { ascending: false }).limit(300)
    if (!first.error) return (first.data ?? []) as Array<Record<string, unknown>>
    if (isPgrst205(first.error)) {
      missingTables.push({ table, code: first.error.code ?? 'PGRST205', message: first.error.message })
      return []
    }
    if (isMissingColumnError(first.error)) {
      const retry = await client.from(table).select('*').order('id', { ascending: false }).limit(300)
      if (!retry.error) return (retry.data ?? []) as Array<Record<string, unknown>>
      const unordered = await client.from(table).select('*').limit(300)
      if (!unordered.error) return (unordered.data ?? []) as Array<Record<string, unknown>>
      if (isPgrst205(unordered.error)) {
        missingTables.push({ table, code: unordered.error.code ?? 'PGRST205', message: unordered.error.message })
        return []
      }
      schemaWarnings.push(formatDbError(unordered.error, table))
      return []
    }
    schemaWarnings.push(formatDbError(first.error, table))
    return []
  }

  const [rawOps, rawLots, rawSnaps, rawPayments, rawLedger] = await Promise.all([
    loadTable('finance_operations'),
    loadTable('finance_lots'),
    loadTable('finance_coefficient_snapshots', 'id'),
    loadTable('finance_payments'),
    loadTable('finance_ledger_entries'),
  ])

  const operations: Array<Record<string, unknown>> = rawOps.map((op) => ({
    ...op,
    ...computeOperationMetrics(op),
  }))
  const lots: Array<Record<string, unknown>> = rawLots.map((lot) => ({
    ...lot,
    ...computeLotLandedCost(lot),
  }))
  const snapshots = rawSnaps.map((snap) => ({
    ...snap,
    created_at: readStr(snap, 'created_at', 'changed_at', 'recorded_at') ?? null,
  }))

  let sumCash = 0n
  let sumCogs = 0n
  let sumExpenses = 0n
  let sumNet = 0n
  let sumInvShare = 0n
  let sumInvested = 0n
  let sumRemaining = 0n
  for (const op of operations) {
    sumCash += parseScaled(op.cash_collected_fcfa, 4) ?? 0n
    sumCogs += parseScaled(op.cogs_fcfa, 4) ?? 0n
    sumExpenses += parseScaled(op.expenses_fcfa, 4) ?? 0n
    sumNet += parseScaled(op.net_result_fcfa, 4) ?? 0n
    sumInvShare += parseScaled(op.investor_share_fcfa, 4) ?? 0n
    sumInvested += parseScaled(op.capital_invested_fcfa, 4) ?? 0n
    sumRemaining += parseScaled(op.remaining_capital_fcfa, 4) ?? 0n
  }

  return {
    ok: missingTables.length === 0,
    boutiquesScope: BOUTIQUES_SCOPE,
    summary: {
      operations_count: operations.length,
      total_cash_collected_fcfa: fmtScaled(sumCash, 4),
      total_cogs_fcfa: fmtScaled(sumCogs, 4),
      total_expenses_fcfa: fmtScaled(sumExpenses, 4),
      total_net_result_fcfa: fmtScaled(sumNet, 4),
      total_investor_share_fcfa: fmtScaled(sumInvShare, 4),
      total_capital_invested_fcfa: fmtScaled(sumInvested, 4),
      total_remaining_capital_fcfa: fmtScaled(sumRemaining, 4),
    },
    operations: operations as unknown as FinanceOverviewResponse['operations'],
    lots: lots as unknown as FinanceOverviewResponse['lots'],
    snapshots: snapshots as unknown as FinanceOverviewResponse['snapshots'],
    payments: rawPayments as unknown as FinanceOverviewResponse['payments'],
    ledger: rawLedger as unknown as FinanceOverviewResponse['ledger'],
    missingTables,
    schemaWarnings,
  }
}

export async function submitFinanceAction(
  body: Record<string, unknown>,
  sessionToken?: string | null,
  actorEmail = 'gestion-web@electromen',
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
    const contentType = res.headers.get('content-type') ?? ''
    const isJson = contentType.includes('application/json')
    if (isJson) {
      const payload = (await res.json().catch(() => null)) as
        | (Record<string, unknown> & { error?: string; idempotentReplay?: boolean })
        | null
      if (res.ok) {
        return {
          ok: true,
          idempotentReplay: payload?.idempotentReplay === true,
          data: payload ?? undefined,
        }
      }
      if (!shouldFallbackToSupabase(res.status, true)) {
        return {
          ok: false,
          error: payload?.error || `Action refusée (HTTP ${res.status}).`,
        }
      }
    }
  } catch {
    // Direct Supabase persistence fallback below.
  }

  if (!supabase) {
    return { ok: false, error: 'Connexion Supabase non initialisée.' }
  }

  const action = String(body.action ?? '').trim()
  const reason = String(body.reason ?? '').trim()

  if (action === 'create_operation') {
    const code = String(body.code ?? '').trim().toUpperCase()
    const title = String(body.title ?? '').trim()
    const boutique = String(body.boutique ?? '').trim()
    const capital = parseNonNegDecimal(body.capital_invested_fcfa ?? '0')
    const sharePct = parseScaled(body.investor_share_pct ?? '15', 4)
    if (!code || !title || !capital || sharePct === null || sharePct < 120000n || sharePct > 180000n) {
      return { ok: false, error: 'Vérifiez code, intitulé, capital exact et part investisseurs (12 à 18 %).' }
    }
    const { data, error } = await supabase
      .from('finance_operations')
      .insert({
        code,
        title,
        boutique,
        status: 'open',
        is_loan: false,
        capital_invested_fcfa: capital,
        remaining_capital_fcfa: capital,
        cash_collected_fcfa: '0.0000',
        cogs_fcfa: '0.0000',
        expenses_fcfa: '0.0000',
        investor_share_pct: fmtScaled(sharePct, 4),
        override_enabled: false,
        created_by: actorEmail,
      })
      .select('*')
      .single()
    if (error) return { ok: false, error: formatDbError(error, 'finance_operations') }
    await supabase.from('audit_logs').insert({
      admin_email: actorEmail,
      action: 'finance_operation_created',
      entity: 'finance_operation',
      entity_id: String((data as Record<string, unknown>).id ?? code),
      details: { source: 'gestion_web', summary: `Opération créée : ${code} (${boutique})`, reason: reason || title, new_values: data },
    })
    return { ok: true, data: data as Record<string, unknown> }
  }

  if (action === 'create_lot') {
    const operationId = String(body.operation_id ?? '').trim()
    const label = String(body.label ?? '').trim()
    const boutique = String(body.boutique ?? '').trim()
    const qty = parsePosScaled(body.quantity)
    const unitPurchase = parseNonNegDecimal(body.unit_purchase_fcfa ?? '0')
    const transport = parseNonNegDecimal(body.transport_fcfa ?? '0')
    const customs = parseNonNegDecimal(body.customs_fcfa ?? '0')
    const otherFees = parseNonNegDecimal(body.other_fees_fcfa ?? '0')
    const coeff = parsePosCoeff(body.pricing_coefficient ?? '1.25')
    if (!operationId || !label || !qty || !unitPurchase || !transport || !customs || !otherFees || !coeff) {
      return { ok: false, error: 'Champs lot invalides : vérifiez opération, désignation, quantité > 0 et coûts.' }
    }
    const { data: lot, error } = await supabase
      .from('finance_lots')
      .insert({
        operation_id: operationId,
        boutique,
        label,
        quantity: fmtScaled(qty, 4),
        unit_purchase_fcfa: unitPurchase,
        transport_fcfa: transport,
        customs_fcfa: customs,
        other_fees_fcfa: otherFees,
        pricing_coefficient: coeff,
        created_by: actorEmail,
      })
      .select('*')
      .single()
    if (error) return { ok: false, error: formatDbError(error, 'finance_lots') }
    const computed = computeLotLandedCost(lot as Record<string, unknown>)
    await supabase.from('finance_coefficient_snapshots').insert({
      lot_id: (lot as Record<string, unknown>).id,
      old_coefficient: null,
      new_coefficient: coeff,
      unit_landed_cost_fcfa: computed.unit_landed_cost_fcfa,
      selling_price_snapshot_fcfa: computed.selling_price_unit_fcfa,
      changed_by: actorEmail,
      reason: reason || 'Création initiale du lot',
    })
    await supabase.from('audit_logs').insert({
      admin_email: actorEmail,
      action: 'finance_lot_created',
      entity: 'finance_lot',
      entity_id: String((lot as Record<string, unknown>).id),
      details: { source: 'gestion_web', summary: `Lot créé : ${label} (${boutique})`, reason: reason || label, new_values: { ...lot, ...computed } },
    })
    return { ok: true, data: lot as Record<string, unknown> }
  }

  if (action === 'update_operation_figures') {
    const operationId = String(body.operation_id ?? '').trim()
    if (!operationId || reason.length < 3) {
      return { ok: false, error: 'Opération et motif justificatif (min. 3 car.) requis.' }
    }
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (body.cash_collected_fcfa !== undefined) {
      const v = parseNonNegDecimal(body.cash_collected_fcfa)
      if (!v) return { ok: false, error: 'CA encaissé invalide.' }
      patch.cash_collected_fcfa = v
    }
    if (body.cogs_fcfa !== undefined) {
      const v = parseNonNegDecimal(body.cogs_fcfa)
      if (!v) return { ok: false, error: 'COGS invalide.' }
      patch.cogs_fcfa = v
    }
    if (body.expenses_fcfa !== undefined) {
      const v = parseNonNegDecimal(body.expenses_fcfa)
      if (!v) return { ok: false, error: 'Dépenses invalides.' }
      patch.expenses_fcfa = v
    }
    const { data, error } = await supabase
      .from('finance_operations')
      .update(patch)
      .eq('id', operationId)
      .select('*')
      .single()
    if (error) return { ok: false, error: formatDbError(error, 'finance_operations') }
    await supabase.from('audit_logs').insert({
      admin_email: actorEmail,
      action: 'finance_operation_updated',
      entity: 'finance_operation',
      entity_id: operationId,
      details: { source: 'gestion_web', summary: 'Mise à jour CA/COGS/Dépenses', reason, new_values: patch },
    })
    return { ok: true, data: data as Record<string, unknown> }
  }

  if (action === 'update_coefficient') {
    const lotId = String(body.lot_id ?? '').trim()
    const newCoeff = parsePosCoeff(body.pricing_coefficient)
    if (!lotId || !newCoeff || reason.length < 3) {
      return { ok: false, error: 'Lot, coefficient > 0 et motif (min. 3 car.) requis.' }
    }
    const { data: oldLot, error: loadErr } = await supabase.from('finance_lots').select('*').eq('id', lotId).maybeSingle()
    if (loadErr) return { ok: false, error: formatDbError(loadErr, 'finance_lots') }
    if (!oldLot) return { ok: false, error: 'Lot introuvable.' }
    const { data: updatedLot, error: updErr } = await supabase
      .from('finance_lots')
      .update({ pricing_coefficient: newCoeff, updated_at: new Date().toISOString() })
      .eq('id', lotId)
      .select('*')
      .single()
    if (updErr) return { ok: false, error: formatDbError(updErr, 'finance_lots') }
    const computed = computeLotLandedCost(updatedLot as Record<string, unknown>)
    await supabase.from('finance_coefficient_snapshots').insert({
      lot_id: lotId,
      old_coefficient: String((oldLot as Record<string, unknown>).pricing_coefficient ?? ''),
      new_coefficient: newCoeff,
      unit_landed_cost_fcfa: computed.unit_landed_cost_fcfa,
      selling_price_snapshot_fcfa: computed.selling_price_unit_fcfa,
      changed_by: actorEmail,
      reason,
    })
    return { ok: true, data: updatedLot as Record<string, unknown> }
  }

  if (action === 'update_share_policy') {
    const operationId = String(body.operation_id ?? '').trim()
    const overrideEnabled = body.override_enabled === true
    const pct = parseScaled(body.investor_share_pct ?? '15', 4)
    const overridePct = overrideEnabled ? parseScaled(body.override_pct, 4) : null
    if (!operationId || pct === null || pct < 120000n || pct > 180000n) {
      return { ok: false, error: 'Part standard invalide (12 à 18 %).' }
    }
    if (overrideEnabled && (overridePct === null || overridePct < 0n || overridePct > 1000000n || reason.length < 5)) {
      return { ok: false, error: 'Dérogation invalide ou motif trop court (min. 5 car.).' }
    }
    const { data, error } = await supabase
      .from('finance_operations')
      .update({
        investor_share_pct: fmtScaled(pct, 4),
        override_enabled: overrideEnabled,
        override_pct: overrideEnabled && overridePct !== null ? fmtScaled(overridePct, 4) : null,
        override_reason: overrideEnabled ? reason : null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', operationId)
      .select('*')
      .single()
    if (error) return { ok: false, error: formatDbError(error, 'finance_operations') }
    return { ok: true, data: data as Record<string, unknown> }
  }

  if (action === 'validate_payment') {
    const operationId = String(body.operation_id ?? '').trim()
    const amount = parsePosScaled(body.amount_fcfa)
    const paymentType = String(body.payment_type ?? '').trim()
    const idempotencyKey = String(body.idempotency_key ?? '').trim()
    if (!operationId || !amount || !paymentType || idempotencyKey.length < 6 || reason.length < 3) {
      return { ok: false, error: 'Opération, montant > 0, clé idempotence (6+ car.) et motif obligatoires.' }
    }
    const existing = await supabase.from('finance_payments').select('*').eq('idempotency_key', idempotencyKey).maybeSingle()
    if (existing.data) {
      return { ok: true, idempotentReplay: true, data: existing.data as Record<string, unknown> }
    }
    const { data, error } = await supabase
      .from('finance_payments')
      .insert({
        operation_id: operationId,
        investor_id: String(body.investor_id ?? '').trim() || null,
        amount_fcfa: fmtScaled(amount, 4),
        payment_type: paymentType,
        idempotency_key: idempotencyKey,
        status: 'validated',
        validated_by: actorEmail,
        reason,
      })
      .select('*')
      .single()
    if (error) return { ok: false, error: formatDbError(error, 'finance_payments') }
    await supabase.from('finance_ledger_entries').insert({
      operation_id: operationId,
      entry_type: paymentType === 'early_withdrawal' ? 'early_withdrawal' : 'payment',
      amount_fcfa: fmtScaled(amount, 4),
      reason: `[${idempotencyKey}] ${reason}`,
      created_by: actorEmail,
    })
    return { ok: true, data: data as Record<string, unknown> }
  }

  if (action === 'record_early_withdrawal') {
    const operationId = String(body.operation_id ?? '').trim()
    const amount = parsePosScaled(body.amount_fcfa)
    if (!operationId || !amount || reason.length < 5) {
      return { ok: false, error: 'Opération, montant > 0 et motif (min. 5 car.) requis.' }
    }
    const { data: op, error: opErr } = await supabase.from('finance_operations').select('*').eq('id', operationId).maybeSingle()
    if (opErr) return { ok: false, error: formatDbError(opErr, 'finance_operations') }
    if (!op) return { ok: false, error: 'Opération introuvable.' }
    const current = parseScaled((op as Record<string, unknown>).remaining_capital_fcfa, 4) ?? 0n
    if (amount > current) {
      return { ok: false, error: `Retrait supérieur au capital restant (${fmtScaled(current, 4)} FCFA).` }
    }
    const nextRem = fmtScaled(current - amount, 4)
    const { error: updErr } = await supabase
      .from('finance_operations')
      .update({
        remaining_capital_fcfa: nextRem,
        status: current - amount === 0n ? 'withdrawn' : String((op as Record<string, unknown>).status),
        updated_at: new Date().toISOString(),
      })
      .eq('id', operationId)
    if (updErr) return { ok: false, error: formatDbError(updErr, 'finance_operations') }
    await supabase.from('finance_ledger_entries').insert({
      operation_id: operationId,
      entry_type: 'early_withdrawal',
      amount_fcfa: fmtScaled(-amount, 4),
      reason,
      created_by: actorEmail,
    })
    return { ok: true }
  }

  if (action === 'record_correction') {
    const operationId = String(body.operation_id ?? '').trim()
    const amount = parseScaled(body.amount_fcfa, 4)
    if (!operationId || amount === null || amount === 0n || reason.length < 5) {
      return { ok: false, error: 'Opération, montant compensatoire non nul et motif (min. 5 car.) requis.' }
    }
    const { data, error } = await supabase
      .from('finance_ledger_entries')
      .insert({
        operation_id: operationId,
        entry_type: 'correction',
        amount_fcfa: fmtScaled(amount, 4),
        related_entry_id: String(body.related_entry_id ?? '').trim() || null,
        reason,
        created_by: actorEmail,
      })
      .select('*')
      .single()
    if (error) return { ok: false, error: formatDbError(error, 'finance_ledger_entries') }
    return { ok: true, data: data as Record<string, unknown> }
  }

  if (action === 'close_operation') {
    const operationId = String(body.operation_id ?? '').trim()
    if (!operationId || reason.length < 5) {
      return { ok: false, error: 'Opération et motif de clôture (min. 5 car.) requis.' }
    }
    const { data: op, error: opErr } = await supabase.from('finance_operations').select('*').eq('id', operationId).maybeSingle()
    if (opErr) return { ok: false, error: formatDbError(opErr, 'finance_operations') }
    if (!op) return { ok: false, error: 'Opération introuvable.' }
    const opRec = op as Record<string, unknown>
    if (opRec.status === 'closed') {
      return { ok: false, error: 'Cette opération est déjà clôturée.' }
    }
    const metrics = computeOperationMetrics(opRec)
    const { data: upd, error: updErr } = await supabase
      .from('finance_operations')
      .update({ status: 'closed', updated_at: new Date().toISOString() })
      .eq('id', operationId)
      .select('*')
      .single()
    if (updErr) return { ok: false, error: formatDbError(updErr, 'finance_operations') }
    const netScaled = parseScaled(metrics.net_result_fcfa, 4) ?? 0n
    if (netScaled > 0n && (parseScaled(metrics.investor_share_fcfa, 4) ?? 0n) > 0n) {
      await supabase.from('finance_ledger_entries').insert({
        operation_id: operationId,
        entry_type: 'dividend_accrual',
        amount_fcfa: metrics.investor_share_fcfa,
        reason: `Clôture opération ${String(opRec.code ?? operationId)} : ${reason}`,
        created_by: actorEmail,
      })
    } else if (netScaled < 0n) {
      await supabase.from('finance_ledger_entries').insert({
        operation_id: operationId,
        entry_type: 'loss_imputation',
        amount_fcfa: fmtScaled(netScaled, 4),
        reason: `Clôture avec perte imputée au capital : ${reason}`,
        created_by: actorEmail,
      })
    }
    await supabase.from('audit_logs').insert({
      admin_email: actorEmail,
      action: 'finance_operation_closed',
      entity: 'finance_operation',
      entity_id: operationId,
      details: { source: 'gestion_web', summary: `Clôture opération ${String(opRec.code ?? operationId)}`, reason, new_values: { status: 'closed', ...metrics } },
    })
    return { ok: true, data: upd as Record<string, unknown> }
  }

  return { ok: false, error: `Action finance non reconnue : ${action}` }
}

function buildStocksOverviewFromRows(
  movements: Array<Record<string, unknown>>,
  missingTables: MissingTableDiagnostic[] = [],
  error?: string,
): StocksOverviewResponse {
  const balanceMap = new Map<
    string,
    {
      sku: string
      product_name: string
      boutique: string
      qtyIn: bigint
      qtyOut: bigint
      qtyReserved: bigint
      qtyReturned: bigint
      qtyDamaged: bigint
    }
  >()
  let totalIn = 0n
  let totalOut = 0n
  let totalReserved = 0n
  let totalReturned = 0n
  let totalDamaged = 0n

  for (const m of movements) {
    const sku = String(m.sku ?? '').trim()
    const boutique = String(m.boutique ?? '')
    const productName = String(m.product_name ?? sku)
    const type = String(m.movement_type ?? '') as StockMovementType
    const qty = parsePosScaled(m.quantity) ?? 0n
    const key = `${boutique}::${sku}`
    const cur = balanceMap.get(key) ?? {
      sku,
      product_name: productName,
      boutique,
      qtyIn: 0n,
      qtyOut: 0n,
      qtyReserved: 0n,
      qtyReturned: 0n,
      qtyDamaged: 0n,
    }
    if (type === 'in') {
      cur.qtyIn += qty
      totalIn += qty
    } else if (type === 'out') {
      cur.qtyOut += qty
      totalOut += qty
    } else if (type === 'reservation') {
      cur.qtyReserved += qty
      totalReserved += qty
    } else if (type === 'return') {
      cur.qtyReturned += qty
      totalReturned += qty
    } else if (type === 'damaged') {
      cur.qtyDamaged += qty
      totalDamaged += qty
    }
    balanceMap.set(key, cur)
  }

  const balances: StockBalanceRow[] = Array.from(balanceMap.values()).map((item) => ({
    sku: item.sku,
    product_name: item.product_name,
    boutique: item.boutique,
    qty_in: fmtScaled(item.qtyIn),
    qty_out: fmtScaled(item.qtyOut),
    qty_reserved: fmtScaled(item.qtyReserved),
    qty_returned: fmtScaled(item.qtyReturned),
    qty_damaged: fmtScaled(item.qtyDamaged),
    available: fmtScaled(item.qtyIn + item.qtyReturned - item.qtyOut - item.qtyReserved - item.qtyDamaged),
  }))

  return {
    ok: missingTables.length === 0 && !error,
    boutiquesScope: BOUTIQUES_SCOPE,
    movements: movements as unknown as StockMovementRecord[],
    balances,
    totals: {
      total_in: fmtScaled(totalIn),
      total_out: fmtScaled(totalOut),
      total_reserved: fmtScaled(totalReserved),
      total_returned: fmtScaled(totalReturned),
      total_damaged: fmtScaled(totalDamaged),
      net_available: fmtScaled(totalIn + totalReturned - totalOut - totalReserved - totalDamaged),
    },
    missingTables,
    ...(error ? { error } : {}),
  }
}

export async function fetchStocksOverview(
  sessionToken?: string | null,
): Promise<StocksOverviewResponse> {
  try {
    const headers: Record<string, string> = { 'Cache-Control': 'no-store' }
    if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`
    const res = await fetch('/api/gestion/stocks', {
      method: 'GET',
      cache: 'no-store',
      headers,
    })
    const isJson = (res.headers.get('content-type') ?? '').includes('application/json')
    if (isJson) {
      const payload = (await res.json().catch(() => null)) as
        | (StocksOverviewResponse & { error?: string })
        | null
      if (res.ok && payload) return payload
      if (!shouldFallbackToSupabase(res.status, true)) {
        return buildStocksOverviewFromRows(
          [],
          Array.isArray(payload?.missingTables) ? payload.missingTables : [],
          payload?.error || `HTTP ${res.status} sur /api/gestion/stocks`,
        )
      }
    }
  } catch {
    // Fallback to direct Supabase query below.
  }

  if (!supabase) {
    return buildStocksOverviewFromRows([], [], 'Connexion Supabase non initialisée.')
  }

  const { data, error } = await supabase
    .from('gestion_stock_movements')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(400)

  if (error) {
    if (isPgrst205(error)) {
      return buildStocksOverviewFromRows([], [
        { table: 'gestion_stock_movements', code: error.code ?? 'PGRST205', message: error.message },
      ])
    }
    return buildStocksOverviewFromRows([], [], formatDbError(error, 'gestion_stock_movements'))
  }

  return buildStocksOverviewFromRows((data ?? []) as Array<Record<string, unknown>>)
}

export async function submitStockMovement(
  body: Record<string, unknown>,
  sessionToken?: string | null,
  actorEmail = 'gestion-web@electromen',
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
    const isJson = (res.headers.get('content-type') ?? '').includes('application/json')
    if (isJson) {
      const payload = (await res.json().catch(() => null)) as
        | (Record<string, unknown> & { error?: string })
        | null
      if (res.ok) return { ok: true, data: payload ?? undefined }
      if (!shouldFallbackToSupabase(res.status, true)) {
        return {
          ok: false,
          error: payload?.error || `Mouvement refusé (HTTP ${res.status}).`,
        }
      }
    }
  } catch {
    // Direct Supabase persistence fallback below.
  }

  if (!supabase) return { ok: false, error: 'Connexion Supabase non initialisée.' }
  const qty = parsePosScaled(body.quantity)
  const reason = String(body.reason ?? '').trim()
  if (!qty || reason.length < 3) {
    return { ok: false, error: 'Quantité > 0 et motif justificatif (min. 3 car.) obligatoires.' }
  }
  const row = {
    boutique: String(body.boutique ?? '').trim(),
    sku: String(body.sku ?? '').trim(),
    product_name: String(body.product_name ?? '').trim(),
    movement_type: String(body.movement_type ?? 'in').trim(),
    quantity: fmtScaled(qty, 4),
    reference: String(body.reference ?? '').trim() || null,
    reason,
    created_by: actorEmail,
  }
  const { data, error } = await supabase.from('gestion_stock_movements').insert(row).select('*').single()
  if (error) return { ok: false, error: formatDbError(error, 'gestion_stock_movements') }

  await supabase.from('audit_logs').insert({
    admin_email: actorEmail,
    action: `stock_${row.movement_type}`,
    entity: 'stock_movement',
    entity_id: String((data as Record<string, unknown>).id ?? row.sku),
    details: {
      source: 'gestion_web',
      summary: `Mouvement stock (${row.movement_type}) : ${row.product_name} [${row.sku}] × ${row.quantity} (${row.boutique})`,
      reason,
      new_values: data,
    },
  })
  return { ok: true, data: data as Record<string, unknown> }
}

function buildTreasuryOverviewFromRows(
  entries: Array<Record<string, unknown>>,
  missingTables: MissingTableDiagnostic[] = [],
  error?: string,
): TreasuryOverviewResponse {
  let cash = 0n
  let mm = 0n
  let bank = 0n
  let rev = 0n
  let exp = 0n
  let xfer = 0n

  for (const e of entries) {
    const amt = parsePosScaled(e.amount_fcfa) ?? 0n
    const acct = String(e.account ?? '')
    const dir = String(e.direction ?? '')
    const signed = dir === 'inflow' ? amt : -amt
    if (acct === 'cash') cash += signed
    else if (acct === 'mobile_money') mm += signed
    else if (acct === 'bank') bank += signed

    if (e.is_internal_transfer === true || e.entry_category === 'internal_transfer') {
      if (dir === 'outflow') xfer += amt
    } else if (e.entry_category === 'sale_revenue' && dir === 'inflow') {
      rev += amt
    } else if (e.entry_category === 'expense' && dir === 'outflow') {
      exp += amt
    }
  }

  return {
    ok: missingTables.length === 0 && !error,
    entries: entries as unknown as TreasuryEntryRecord[],
    balances: {
      cash: fmtScaled(cash),
      mobile_money: fmtScaled(mm),
      bank: fmtScaled(bank),
      total_liquidity: fmtScaled(cash + mm + bank),
      revenue_excl_transfers: fmtScaled(rev),
      expenses_excl_transfers: fmtScaled(exp),
      internal_transfers_volume: fmtScaled(xfer),
    },
    missingTables,
    ...(error ? { error } : {}),
  }
}

export async function fetchTreasuryOverview(
  sessionToken?: string | null,
): Promise<TreasuryOverviewResponse> {
  try {
    const headers: Record<string, string> = { 'Cache-Control': 'no-store' }
    if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`
    const res = await fetch('/api/gestion/treasury', {
      method: 'GET',
      cache: 'no-store',
      headers,
    })
    const isJson = (res.headers.get('content-type') ?? '').includes('application/json')
    if (isJson) {
      const payload = (await res.json().catch(() => null)) as
        | (TreasuryOverviewResponse & { error?: string })
        | null
      if (res.ok && payload) return payload
      if (!shouldFallbackToSupabase(res.status, true)) {
        return buildTreasuryOverviewFromRows(
          [],
          Array.isArray(payload?.missingTables) ? payload.missingTables : [],
          payload?.error || `HTTP ${res.status} sur /api/gestion/treasury`,
        )
      }
    }
  } catch {
    // Fallback to direct Supabase query below.
  }

  if (!supabase) {
    return buildTreasuryOverviewFromRows([], [], 'Connexion Supabase non initialisée.')
  }

  const { data, error } = await supabase
    .from('gestion_treasury_entries')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(400)

  if (error) {
    if (isPgrst205(error)) {
      return buildTreasuryOverviewFromRows([], [
        { table: 'gestion_treasury_entries', code: error.code ?? 'PGRST205', message: error.message },
      ])
    }
    return buildTreasuryOverviewFromRows([], [], formatDbError(error, 'gestion_treasury_entries'))
  }

  return buildTreasuryOverviewFromRows((data ?? []) as Array<Record<string, unknown>>)
}

export async function submitTreasuryEntry(
  body: Record<string, unknown>,
  sessionToken?: string | null,
  actorEmail = 'gestion-web@electromen',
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
    const isJson = (res.headers.get('content-type') ?? '').includes('application/json')
    if (isJson) {
      const payload = (await res.json().catch(() => null)) as
        | (Record<string, unknown> & { error?: string; idempotentReplay?: boolean })
        | null
      if (res.ok) {
        return {
          ok: true,
          idempotentReplay: payload?.idempotentReplay === true,
          data: payload ?? undefined,
        }
      }
      if (!shouldFallbackToSupabase(res.status, true)) {
        return {
          ok: false,
          error: payload?.error || `Écriture trésorerie refusée (HTTP ${res.status}).`,
        }
      }
    }
  } catch {
    // Direct Supabase persistence fallback below.
  }

  if (!supabase) return { ok: false, error: 'Connexion Supabase non initialisée.' }
  const account = String(body.account ?? '').trim()
  const entryCategory = String(body.entry_category ?? '').trim()
  const amount = parsePosScaled(body.amount_fcfa)
  const label = String(body.label ?? '').trim()
  const reason = String(body.reason ?? '').trim()
  const idempotencyKey = String(body.idempotency_key ?? '').trim() || null
  if (!account || !entryCategory || !amount || !label || reason.length < 3) {
    return { ok: false, error: 'Compte, type, montant > 0, libellé et motif (min. 3 car.) requis.' }
  }

  if (idempotencyKey) {
    const existing = await supabase
      .from('gestion_treasury_entries')
      .select('*')
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle()
    if (existing.data) {
      return { ok: true, idempotentReplay: true, data: existing.data as Record<string, unknown> }
    }
  }

  if (entryCategory === 'internal_transfer') {
    const dest = String(body.destination_account ?? '').trim()
    if (!dest || dest === account) {
      return { ok: false, error: 'Le compte destination doit être différent du compte source.' }
    }
    const pairId = crypto.randomUUID()
    const base = {
      entry_category: 'internal_transfer',
      is_internal_transfer: true,
      transfer_pair_id: pairId,
      amount_fcfa: fmtScaled(amount, 4),
      label,
      receipt_reference: String(body.receipt_reference ?? '').trim() || null,
      receipt_url: String(body.receipt_url ?? '').trim() || null,
      reason,
      created_by: actorEmail,
    }
    const { data, error } = await supabase
      .from('gestion_treasury_entries')
      .insert([
        { ...base, account, destination_account: dest, direction: 'outflow', idempotency_key: idempotencyKey ? `${idempotencyKey}_out` : null },
        { ...base, account: dest, destination_account: account, direction: 'inflow', idempotency_key: idempotencyKey ? `${idempotencyKey}_in` : null },
      ])
      .select('*')
    if (error) return { ok: false, error: formatDbError(error, 'gestion_treasury_entries') }
    await supabase.from('audit_logs').insert({
      admin_email: actorEmail,
      action: 'treasury_internal_transfer',
      entity: 'treasury_entry',
      entity_id: pairId,
      details: { source: 'gestion_web', summary: `Transfert interne ${account} → ${dest} (${fmtScaled(amount, 4)} FCFA)`, reason, new_values: data },
    })
    return { ok: true }
  }

  const row = {
    account,
    direction: String(body.direction ?? 'outflow'),
    entry_category: entryCategory,
    is_internal_transfer: false,
    boutique: String(body.boutique ?? '').trim() || null,
    operation_id: String(body.operation_id ?? '').trim() || null,
    amount_fcfa: fmtScaled(amount, 4),
    label,
    receipt_reference: String(body.receipt_reference ?? '').trim() || null,
    receipt_url: String(body.receipt_url ?? '').trim() || null,
    idempotency_key: idempotencyKey,
    reason,
    created_by: actorEmail,
  }
  const { data, error } = await supabase.from('gestion_treasury_entries').insert(row).select('*').single()
  if (error) return { ok: false, error: formatDbError(error, 'gestion_treasury_entries') }

  await supabase.from('audit_logs').insert({
    admin_email: actorEmail,
    action: `treasury_${entryCategory}`,
    entity: 'treasury_entry',
    entity_id: String((data as Record<string, unknown>).id),
    details: { source: 'gestion_web', summary: `Trésorerie (${entryCategory}) : ${label} — ${fmtScaled(amount, 4)} FCFA`, reason, new_values: data },
  })
  return { ok: true, data: data as Record<string, unknown> }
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
    return { ok: false, error: 'Connexion Supabase non initialisée.' }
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
    return { ok: false, error: formatDbError(error, input.payment.sourceTable) }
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
    return { ok: false, error: 'Connexion Supabase non initialisée.' }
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
    return { ok: false, error: formatDbError(error, input.record.sourceTable) }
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
    return { ok: false, error: 'Connexion Supabase non initialisée.' }
  }

  const updateQuery = supabase.from('orders').update({ status: input.status })
  const { error } = input.order.order_code
    ? await updateQuery.eq('order_code', input.order.order_code)
    : await updateQuery.eq('id', input.order.id)

  if (error) {
    return { ok: false, error: formatDbError(error, 'orders') }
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
  const normalizedEmail = (input.email ?? '').trim().toLowerCase()
  const rawPassword = input.password ?? ''

  let apiUnreachable = false
  try {
    const body: Record<string, string> = { mode: input.mode }
    if (normalizedEmail) body.email = normalizedEmail
    if (rawPassword) body.password = rawPassword
    if (input.masterCode) body.master_code = input.masterCode.trim()

    const res = await fetch('/api/gestion/auth/login', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const isJson = (res.headers.get('content-type') ?? '').includes('application/json')
    if (isJson) {
      const payload = (await res.json().catch(() => null)) as
        | (GestionSession & { error?: string })
        | null
      if (res.ok && payload?.token && payload?.user) {
        return {
          ok: true,
          session: { token: payload.token, user: payload.user },
        }
      }
      if (res.status === 401 || res.status === 403 || res.status === 400) {
        return {
          ok: false,
          error: payload?.error || 'Identifiants invalides ou compte désactivé.',
        }
      }
      apiUnreachable = res.status === 404 || res.status >= 500
    } else {
      apiUnreachable = true
    }
  } catch {
    apiUnreachable = true
  }

  // Fallback Supabase Auth (e-mail + mot de passe) si la route serverless n'est pas disponible
  if (apiUnreachable && supabase && normalizedEmail && rawPassword) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password: rawPassword,
    })
    if (error || !data.session?.access_token) {
      return {
        ok: false,
        error: 'E-mail ou mot de passe invalide.',
      }
    }
    const profile = await fetchCurrentGestionProfile(data.session.access_token)
    if (profile.ok && profile.user.id !== 'gestion_test_mode') {
      return {
        ok: true,
        session: {
          token: data.session.access_token,
          user: profile.user,
        },
      }
    }
    await supabase.auth.signOut().catch(() => undefined)
    return {
      ok: false,
      error: 'Ce compte n’a pas encore d’accès actif dans Sécurité & Gestionnaires.',
    }
  }

  return {
    ok: false,
    error: 'Service de connexion non joignable. Réessayez dans un instant.',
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
  actorEmail = 'gestion-web@electromen',
): Promise<{ ok: boolean; error?: string; data?: Record<string, unknown> }> {
  const sku = (input.sku ?? '').trim()
  const produit = (input.produit ?? '').trim()
  const reference = (input.reference ?? '').trim()
  if (!sku) return { ok: false, error: 'SKU / référence produit obligatoire.' }
  if (!produit) return { ok: false, error: 'Nom du produit obligatoire.' }
  if (!Number.isFinite(input.quantite) || input.quantite <= 0) {
    return { ok: false, error: 'Quantité invalide (doit être > 0).' }
  }
  if (!Number.isFinite(input.montant) || input.montant <= 0) {
    return { ok: false, error: 'Montant invalide (doit être > 0).' }
  }
  if (!reference) return { ok: false, error: 'Référence client / reçu obligatoire.' }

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
    const isJson = (res.headers.get('content-type') ?? '').includes('application/json')
    if (isJson) {
      const payload = (await res.json().catch(() => null)) as
        | (Record<string, unknown> & { error?: string })
        | null
      if (res.ok) return { ok: true, data: payload ?? undefined }
      if (!shouldFallbackToSupabase(res.status, true)) {
        return { ok: false, error: payload?.error || 'Vente refusée (HTTP ' + res.status + ').' }
      }
    }
  } catch {
    // Direct Supabase persistence fallback below.
  }

  if (!supabase) return { ok: false, error: 'Connexion Supabase non initialisée.' }
  const qtyScaled = parsePosScaled(input.quantite)
  const amountScaled = parsePosScaled(input.montant)
  if (!qtyScaled || !amountScaled) {
    return { ok: false, error: 'Quantité ou montant invalide.' }
  }
  const accountDb =
    input.compte === 'mobile_money'
      ? 'mobile_money'
      : input.compte === 'banque' || input.compte === 'bank'
        ? 'bank'
        : 'cash'
  const idempotencyKey = `sale_${reference}`

  const existing = await supabase
    .from('gestion_treasury_entries')
    .select('id')
    .eq('idempotency_key', idempotencyKey)
    .maybeSingle()
  if (existing.error) {
    return { ok: false, error: formatDbError(existing.error, 'gestion_treasury_entries') }
  }
  if (existing.data) {
    return { ok: false, error: `Une vente avec la référence « ${reference} » est déjà enregistrée.` }
  }

  const stockRows = await supabase
    .from('gestion_stock_movements')
    .select('movement_type, quantity')
    .eq('boutique', input.boutique)
    .eq('sku', sku)
  if (stockRows.error) {
    return { ok: false, error: formatDbError(stockRows.error, 'gestion_stock_movements') }
  }

  let avail = 0n
  for (const r of (stockRows.data ?? []) as Array<Record<string, unknown>>) {
    const t = String(r.movement_type ?? '')
    const q = parsePosScaled(r.quantity) ?? 0n
    if (t === 'in' || t === 'return') avail += q
    else if (t === 'out' || t === 'reservation' || t === 'damaged') avail -= q
  }
  if (avail < qtyScaled) {
    return {
      ok: false,
      error: `Stock insuffisant pour ${sku} (${input.boutique}) : disponible ${fmtScaled(avail)}, demandé ${fmtScaled(qtyScaled)}.`,
    }
  }

  const inserted = await supabase
    .from('gestion_stock_movements')
    .insert({
      boutique: input.boutique,
      sku,
      product_name: produit,
      movement_type: 'out',
      quantity: fmtScaled(qtyScaled),
      reference,
      reason: `Vente ${reference}`,
      created_by: actorEmail,
    })
    .select('*')
    .single()
  if (inserted.error) {
    return { ok: false, error: formatDbError(inserted.error, 'gestion_stock_movements') }
  }

  const treasury = await supabase
    .from('gestion_treasury_entries')
    .insert({
      account: accountDb,
      direction: 'inflow',
      entry_category: 'sale_revenue',
      is_internal_transfer: false,
      boutique: input.boutique,
      amount_fcfa: fmtScaled(amountScaled),
      label: `Vente ${produit}`,
      receipt_reference: reference,
      idempotency_key: idempotencyKey,
      reason: `Vente ${reference}`,
      created_by: actorEmail,
    })
    .select('*')
    .single()

  if (treasury.error) {
    const moveId = (inserted.data as Record<string, unknown>).id
    if (moveId) await supabase.from('gestion_stock_movements').delete().eq('id', moveId)
    return { ok: false, error: formatDbError(treasury.error, 'gestion_treasury_entries') }
  }

  const summary = `Vente : ${produit} [${sku}] × ${fmtScaled(qtyScaled)} (${input.boutique}) — ${fmtScaled(amountScaled)} FCFA sur ${accountDb}`
  await Promise.all([
    supabase.from('audit_logs').insert({
      admin_email: actorEmail,
      action: 'stock_sale_out',
      entity: 'stock_movement',
      entity_id: String((inserted.data as Record<string, unknown>).id ?? sku),
      details: { source: 'gestion_web', summary, reason: `Vente ${reference}`, new_values: inserted.data },
    }),
    supabase.from('audit_logs').insert({
      admin_email: actorEmail,
      action: 'sale_revenue',
      entity: 'treasury_entry',
      entity_id: String((treasury.data as Record<string, unknown>).id ?? reference),
      details: { source: 'gestion_web', summary, reason: `Vente ${reference}`, new_values: treasury.data },
    }),
  ])

  return { ok: true, data: { movement: inserted.data, treasury: treasury.data } }
}

export async function fetchGestionCatalogProducts(): Promise<GestionCatalogProduct[]> {
  if (!supabase) return []
  const { data, error } = await supabase.from('products').select('*').limit(300)
  if (error || !Array.isArray(data)) return []
  return data.flatMap((row): GestionCatalogProduct[] => {
    if (!isRecord(row)) return []
    const id = String(row.id ?? row.ref ?? row.sku ?? '').trim()
    const sku = String(row.sku ?? row.ref ?? id).trim()
    const name = readStr(row, 'name', 'title', 'label') || sku
    if (!sku && !name) return []
    const rawPrice = row.price_fcfa ?? row.price ?? row.selling_price_fcfa
    const parsedPrice =
      rawPrice !== null && rawPrice !== undefined && rawPrice !== '' && Number.isFinite(Number(rawPrice))
        ? Number(rawPrice)
        : null
    const rawStock = row.stock ?? row.quantity ?? row.qty
    const parsedStock =
      rawStock !== null && rawStock !== undefined && rawStock !== '' && Number.isFinite(Number(rawStock))
        ? Number(rawStock)
        : null

    const specs: Record<string, string> = {}
    const rawSpecs = row.specs ?? row.specifications ?? row.characteristics ?? row.attributes
    if (isRecord(rawSpecs)) {
      for (const [k, v] of Object.entries(rawSpecs)) {
        if (v !== null && v !== undefined && String(v).trim() !== '') {
          specs[k] = typeof v === 'object' ? JSON.stringify(v) : String(v).trim()
        }
      }
    }
    const rawImage = row.image_url ?? row.image ?? row.photo_url ?? row.thumbnail_url
    const imageUrl =
      typeof rawImage === 'string' && rawImage.trim().length > 0 ? rawImage.trim() : null

    return [
      {
        id: id || sku,
        sku,
        name,
        category: readStr(row, 'category', 'boutique', 'family') || 'Électronique',
        price_fcfa: parsedPrice,
        stock: parsedStock,
        description: readStr(row, 'description', 'summary', 'details') || null,
        brand: readStr(row, 'brand', 'marque', 'manufacturer') || null,
        warranty: readStr(row, 'warranty', 'garantie') || null,
        image_url: imageUrl,
        unit: readStr(row, 'unit', 'unite') || null,
        specs: Object.keys(specs).length > 0 ? specs : undefined,
      },
    ]
  })
}

export async function submitOrderAdjustmentAndPayment(
  input: {
    orderId: string
    orderCode: string
    items: GestionOrderItem[]
    totalFcfa: number
    status: string
    collectPayment: boolean
    collectedAmountFcfa: number
    realCostFcfa: number
    account: 'cash' | 'mobile_money' | 'bank'
    boutique: FinanceBoutique
    receiptRef?: string
    stockBalances?: StockBalanceRow[]
  },
  actorEmail = 'gestion-web@electromen',
): Promise<{ ok: boolean; error?: string; realProfitFcfa?: number }> {
  if (!supabase) return { ok: false, error: 'Connexion Supabase non initialisée.' }
  if (!input.orderId.trim()) return { ok: false, error: 'Identifiant commande manquant.' }
  if (input.items.length === 0) {
    return { ok: false, error: 'Ajoutez au moins un article à la commande.' }
  }
  for (const it of input.items) {
    if (!Number.isFinite(it.quantity) || it.quantity <= 0) {
      return { ok: false, error: `Quantité invalide pour ${it.sku || 'un article'}.` }
    }
    if (!Number.isFinite(it.price_fcfa) || it.price_fcfa < 0) {
      return { ok: false, error: `Prix unitaire invalide pour ${it.sku || 'un article'}.` }
    }
  }
  if (!Number.isFinite(input.totalFcfa) || input.totalFcfa < 0) {
    return { ok: false, error: 'Montant total de commande invalide.' }
  }

  const normalizedItems = input.items.map((it) => ({
    sku: it.sku.trim(),
    quantity: it.quantity,
    price_fcfa: it.price_fcfa,
    ...(it.real_cost_fcfa !== undefined && Number.isFinite(it.real_cost_fcfa)
      ? { real_cost_fcfa: it.real_cost_fcfa }
      : {}),
    ...(it.product_name ? { product_name: it.product_name.trim() } : {}),
  }))

  let realProfitFcfa: number | undefined
  const insertedMovementIds: string[] = []

  if (input.collectPayment) {
    if (!Number.isFinite(input.collectedAmountFcfa) || input.collectedAmountFcfa <= 0) {
      return { ok: false, error: 'Le montant encaissé doit être strictement supérieur à 0 FCFA.' }
    }
    if (!Number.isFinite(input.realCostFcfa) || input.realCostFcfa < 0) {
      return { ok: false, error: 'Le coût réel doit être un nombre positif ou nul.' }
    }
    realProfitFcfa = Math.round((input.collectedAmountFcfa - input.realCostFcfa) * 100) / 100

    // Vérifier la disponibilité du stock pour chaque article relié à un solde réel
    const balances = input.stockBalances ?? []
    for (const it of normalizedItems) {
      if (!it.sku) continue
      const match = balances.find(
        (b) =>
          b.sku.trim().toLowerCase() === it.sku.toLowerCase() &&
          (b.boutique === input.boutique ||
            !balances.some(
              (other) =>
                other.boutique === input.boutique &&
                other.sku.trim().toLowerCase() === it.sku.toLowerCase(),
            )),
      )
      if (match) {
        const available = Number(match.available)
        if (Number.isFinite(available) && it.quantity > available) {
          return {
            ok: false,
            error: `Stock insuffisant pour ${match.sku} (${match.boutique}) : disponible ${available.toLocaleString('fr-FR', { maximumFractionDigits: 4 })}, demandé ${it.quantity.toLocaleString('fr-FR', { maximumFractionDigits: 4 })}.`,
          }
        }
      }
    }

    // Sorties de stock contrôlées
    const refLabel = (input.receiptRef ?? '').trim() || `CMD-${input.orderCode}`
    for (const it of normalizedItems) {
      if (!it.sku) continue
      const match = balances.find(
        (b) =>
          b.sku.trim().toLowerCase() === it.sku.toLowerCase() &&
          (b.boutique === input.boutique ||
            !balances.some(
              (other) =>
                other.boutique === input.boutique &&
                other.sku.trim().toLowerCase() === it.sku.toLowerCase(),
            )),
      )
      const targetBoutique = (match?.boutique as FinanceBoutique | undefined) ?? input.boutique
      const qtyScaled = parsePosScaled(it.quantity)
      if (!qtyScaled) continue

      const moveRes = await supabase
        .from('gestion_stock_movements')
        .insert({
          boutique: targetBoutique,
          sku: it.sku,
          product_name: it.product_name || match?.product_name || it.sku,
          movement_type: 'out',
          quantity: fmtScaled(qtyScaled),
          reference: refLabel,
          reason: `Encaissement commande ${input.orderCode} (${refLabel})`,
          created_by: actorEmail,
        })
        .select('id')
        .single()

      if (moveRes.error) {
        for (const id of insertedMovementIds) {
          await supabase.from('gestion_stock_movements').delete().eq('id', id)
        }
        return { ok: false, error: formatDbError(moveRes.error, 'gestion_stock_movements') }
      }
      if (moveRes.data && (moveRes.data as Record<string, unknown>).id) {
        insertedMovementIds.push(String((moveRes.data as Record<string, unknown>).id))
      }
    }

    const amountScaled = parsePosScaled(input.collectedAmountFcfa)
    if (!amountScaled) {
      for (const id of insertedMovementIds) {
        await supabase.from('gestion_stock_movements').delete().eq('id', id)
      }
      return { ok: false, error: 'Montant encaissé invalide.' }
    }

    const idempotencyKey = `order_pay_${input.orderCode}_${refLabel.replace(/\s+/g, '_')}`
    const existing = await supabase
      .from('gestion_treasury_entries')
      .select('id')
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle()

    if (existing.error) {
      for (const id of insertedMovementIds) {
        await supabase.from('gestion_stock_movements').delete().eq('id', id)
      }
      return { ok: false, error: formatDbError(existing.error, 'gestion_treasury_entries') }
    }
    if (existing.data) {
      for (const id of insertedMovementIds) {
        await supabase.from('gestion_stock_movements').delete().eq('id', id)
      }
      return {
        ok: false,
        error: `Un encaissement avec la référence « ${refLabel} » est déjà enregistré pour cette commande.`,
      }
    }

    const costLabel = Math.round(input.realCostFcfa).toLocaleString('fr-FR')
    const profitLabel = Math.round(realProfitFcfa).toLocaleString('fr-FR')
    const trRes = await supabase
      .from('gestion_treasury_entries')
      .insert({
        account: input.account,
        direction: 'inflow',
        entry_category: 'sale_revenue',
        is_internal_transfer: false,
        boutique: input.boutique,
        amount_fcfa: fmtScaled(amountScaled),
        label: `Commande ${input.orderCode} (coût ${costLabel} F · bénéfice réel ${profitLabel} F)`,
        receipt_reference: refLabel,
        idempotency_key: idempotencyKey,
        reason: `Encaissement ${input.orderCode} · CA ${Math.round(input.collectedAmountFcfa).toLocaleString('fr-FR')} FCFA | Coût réel ${costLabel} FCFA | Bénéfice réel ${profitLabel} FCFA`,
        created_by: actorEmail,
      })
      .select('id')
      .single()

    if (trRes.error) {
      for (const id of insertedMovementIds) {
        await supabase.from('gestion_stock_movements').delete().eq('id', id)
      }
      return { ok: false, error: formatDbError(trRes.error, 'gestion_treasury_entries') }
    }
  }

  // Mettre à jour la commande réelle
  const updateRes = await supabase
    .from('orders')
    .update({
      items: normalizedItems,
      total_fcfa: input.totalFcfa,
      status: input.status,
    })
    .eq('id', input.orderId)

  if (updateRes.error) {
    // Tenter une mise à jour par order_code si id n'était pas la clé attendue
    const fallbackRes = await supabase
      .from('orders')
      .update({
        items: normalizedItems,
        total_fcfa: input.totalFcfa,
        status: input.status,
      })
      .eq('order_code', input.orderCode)
    if (fallbackRes.error) {
      return { ok: false, error: formatDbError(fallbackRes.error, 'orders') }
    }
  }

  await supabase.from('audit_logs').insert({
    admin_email: actorEmail,
    action: input.collectPayment ? 'order_collected_with_profit' : 'order_adjusted',
    entity: 'order',
    entity_id: input.orderId,
    details: {
      source: 'gestion_web',
      order_code: input.orderCode,
      status: input.status,
      total_fcfa: input.totalFcfa,
      collected_amount_fcfa: input.collectPayment ? input.collectedAmountFcfa : 0,
      real_cost_fcfa: input.collectPayment ? input.realCostFcfa : null,
      real_profit_fcfa: realProfitFcfa ?? null,
      stock_movements_created: insertedMovementIds,
      items: normalizedItems,
    },
  })

  return { ok: true, realProfitFcfa }
}
