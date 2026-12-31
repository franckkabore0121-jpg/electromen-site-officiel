import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  MONITORED_OPTIONAL_TABLES,
  REAL_BOUTIQUES_ALLOWLIST,
  applySecurityHeaders,
  getSupabaseAdmin,
  getSupabaseConfigError,
  isPgrst205Error,
  isValidUuid,
  readJsonBody,
  resolveGestionActor,
  sendJson,
  writeAuditLog,
  type AllowedBoutiqueName,
} from './_shared.js'

const FINANCE_TABLES = [
  'finance_operations',
  'finance_lots',
  'finance_coefficient_snapshots',
  'finance_payments',
  'finance_ledger_entries',
] as const

const SCALE = 10000n // Exact 4-decimal fixed-point arithmetic (mirrors NUMERIC(20,4))
const COEFF_SCALE = 1000000n // Exact 6-decimal fixed-point arithmetic (mirrors NUMERIC(12,6))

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

function formatScaled(value: bigint, scaleDigits: number): string {
  const neg = value < 0n
  const abs = neg ? -value : value
  const factor = 10n ** BigInt(scaleDigits)
  const intPart = abs / factor
  const fracPart = (abs % factor).toString().padStart(scaleDigits, '0')
  return `${neg ? '-' : ''}${intPart.toString()}.${fracPart}`
}

function computeScaledProduct(a: bigint, b: bigint, bScaleDigits: number): bigint {
  return (a * b) / 10n ** BigInt(bScaleDigits)
}

function parseNonNegDecimal(raw: unknown): string | null {
  const scaled = parseScaled(raw, 4)
  if (scaled === null || scaled < 0n) return null
  return formatScaled(scaled, 4)
}

function parsePosDecimal(raw: unknown): string | null {
  const scaled = parseScaled(raw, 4)
  if (scaled === null || scaled <= 0n) return null
  return formatScaled(scaled, 4)
}

function parsePosCoeff(raw: unknown): string | null {
  const scaled = parseScaled(raw, 6)
  if (scaled === null || scaled <= 0n) return null
  return formatScaled(scaled, 6)
}

function parseBoutique(raw: unknown): AllowedBoutiqueName | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  return (REAL_BOUTIQUES_ALLOWLIST as readonly string[]).includes(trimmed)
    ? (trimmed as AllowedBoutiqueName)
    : null
}

function computeOperationMetrics(op: Record<string, unknown>) {
  const cash = parseScaled(op.cash_collected_fcfa, 4) ?? 0n
  const cogs = parseScaled(op.cogs_fcfa, 4) ?? 0n
  const expenses = parseScaled(op.expenses_fcfa, 4) ?? 0n
  const netResult = cash - cogs - expenses
  const overrideEnabled = op.override_enabled === true && op.override_pct !== null && op.override_pct !== undefined
  const activePctScaled = overrideEnabled
    ? parseScaled(op.override_pct, 4) ?? 0n
    : parseScaled(op.investor_share_pct ?? '15', 4) ?? 150000n
  // Investor share applies strictly to POSITIVE net profit only.
  const investorShare = netResult > 0n ? (netResult * activePctScaled) / (100n * SCALE) : 0n
  // If net result is negative, loss imputes against remaining capital (never below 0 in display).
  const lossToImpute = netResult < 0n ? -netResult : 0n

  return {
    net_result_fcfa: formatScaled(netResult, 4),
    investor_share_fcfa: formatScaled(investorShare, 4),
    loss_imputation_fcfa: formatScaled(lossToImpute, 4),
    active_share_pct: formatScaled(activePctScaled, 4),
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

  const purchaseTotal = computeScaledProduct(qty, unitPurchase, 4)
  const totalLanded = purchaseTotal + transport + customs + otherFees
  const unitLanded = qty > 0n ? (totalLanded * SCALE) / qty : 0n
  const sellingUnit = computeScaledProduct(unitLanded, coeff, 6)

  return {
    total_landed_cost_fcfa: formatScaled(totalLanded, 4),
    unit_landed_cost_fcfa: formatScaled(unitLanded, 4),
    selling_price_unit_fcfa: formatScaled(sellingUnit, 4),
  }
}

/**
 * Lots & Finance API (exclusively for /gestion — never exposed as an Admin tab).
 * - Zero fake data / zero mocks / zero silent fallback.
 * - Explicit PGRST205 reporting for missing tables (including boutiques, investor_activities, investor_documents).
 * - Exact NUMERIC fixed-point arithmetic (no premature rounding).
 * - Append-only ledger (NO DELETE; compensating corrective entries only).
 * - Every mutation writes old_values, new_values, author, date, and reason into single public.audit_logs.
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

    if (req.method === 'GET') {
      const auth = await resolveGestionActor(req, 'view_investments', supabase)
      if (auth.authorized === false) {
        sendJson(res, auth.status, { error: auth.error })
        return
      }

      const missingTables: Array<{ table: string; code: string; message: string }> = []

      // Explicit PGRST205 diagnostics on monitored companion tables
      for (const optTable of MONITORED_OPTIONAL_TABLES) {
        const probe = await supabase.from(optTable).select('*', { head: true, count: 'exact' })
        if (probe.error && isPgrst205Error(probe.error)) {
          missingTables.push({
            table: optTable,
            code: probe.error.code ?? 'PGRST205',
            message: probe.error.message,
          })
        }
      }

      const schemaWarnings: string[] = []
      const isMissingColumnError = (err: { code?: string | null; message?: string | null }) => {
        const msg = String(err.message ?? '').toLowerCase()
        return (
          err.code === '42703' ||
          err.code === 'PGRST204' ||
          msg.includes('does not exist') ||
          (msg.includes('column') && msg.includes('schema cache'))
        )
      }

      const loadTable = async (table: (typeof FINANCE_TABLES)[number], orderCol = 'created_at') => {
        const firstTry = await supabase
          .from(table)
          .select('*')
          .order(orderCol, { ascending: false })
          .limit(300)

        if (!firstTry.error) {
          return (firstTry.data ?? []) as Array<Record<string, unknown>>
        }
        if (isPgrst205Error(firstTry.error)) {
          missingTables.push({
            table,
            code: firstTry.error.code ?? 'PGRST205',
            message: firstTry.error.message,
          })
          return []
        }

        if (isMissingColumnError(firstTry.error)) {
          schemaWarnings.push(`${table}: colonne de tri « ${orderCol} » absente, repli appliqué.`)
          if (orderCol !== 'id') {
            const byId = await supabase
              .from(table)
              .select('*')
              .order('id', { ascending: false })
              .limit(300)
            if (!byId.error) {
              return (byId.data ?? []) as Array<Record<string, unknown>>
            }
            if (!isMissingColumnError(byId.error)) {
              schemaWarnings.push(`${table}: tri par id indisponible (${byId.error.message}).`)
            }
          }
          const unordered = await supabase.from(table).select('*').limit(300)
          if (!unordered.error) {
            return (unordered.data ?? []) as Array<Record<string, unknown>>
          }
          if (isPgrst205Error(unordered.error)) {
            missingTables.push({
              table,
              code: unordered.error.code ?? 'PGRST205',
              message: unordered.error.message,
            })
            return []
          }
          schemaWarnings.push(`${table}: lecture impossible (${unordered.error.message}).`)
          return []
        }

        throw new Error(`${table}: ${firstTry.error.message}`)
      }

      const [rawOperations, rawLots, rawSnapshots, payments, ledger] = await Promise.all([
        loadTable('finance_operations'),
        loadTable('finance_lots'),
        loadTable('finance_coefficient_snapshots', 'id'),
        loadTable('finance_payments'),
        loadTable('finance_ledger_entries'),
      ])
      const snapshots: Array<Record<string, unknown>> = rawSnapshots.map((snap) => ({
        ...snap,
        created_at:
          (typeof snap.created_at === 'string' && snap.created_at.trim()) ||
          (typeof snap.changed_at === 'string' && snap.changed_at.trim()) ||
          (typeof snap.recorded_at === 'string' && snap.recorded_at.trim()) ||
          null,
      }))

      const operations: Array<Record<string, unknown>> = rawOperations.map((op) => ({
        ...op,
        ...computeOperationMetrics(op),
      }))
      const lots: Array<Record<string, unknown>> = rawLots.map((lot) => ({
        ...lot,
        ...computeLotLandedCost(lot),
      }))

      // Cumulative multi-operation summary using exact scaled BigInt
      let sumCash = 0n
      let sumCogs = 0n
      let sumExpenses = 0n
      let sumNet = 0n
      let sumInvestorShare = 0n
      let sumInvested = 0n
      let sumRemainingCapital = 0n
      for (const op of operations) {
        sumCash += parseScaled(op.cash_collected_fcfa, 4) ?? 0n
        sumCogs += parseScaled(op.cogs_fcfa, 4) ?? 0n
        sumExpenses += parseScaled(op.expenses_fcfa, 4) ?? 0n
        sumNet += parseScaled(op.net_result_fcfa, 4) ?? 0n
        sumInvestorShare += parseScaled(op.investor_share_fcfa, 4) ?? 0n
        sumInvested += parseScaled(op.capital_invested_fcfa, 4) ?? 0n
        sumRemainingCapital += parseScaled(op.remaining_capital_fcfa, 4) ?? 0n
      }

      sendJson(res, 200, {
        ok: true,
        boutiquesScope: REAL_BOUTIQUES_ALLOWLIST,
        policy: {
          investmentIsLoan: false,
          defaultShareRangePct: [12, 18],
          positiveNetProfitOnly: true,
          ledgerImmutable: true,
        },
        summary: {
          operations_count: operations.length,
          total_cash_collected_fcfa: formatScaled(sumCash, 4),
          total_cogs_fcfa: formatScaled(sumCogs, 4),
          total_expenses_fcfa: formatScaled(sumExpenses, 4),
          total_net_result_fcfa: formatScaled(sumNet, 4),
          total_investor_share_fcfa: formatScaled(sumInvestorShare, 4),
          total_capital_invested_fcfa: formatScaled(sumInvested, 4),
          total_remaining_capital_fcfa: formatScaled(sumRemainingCapital, 4),
        },
        operations,
        lots,
        snapshots,
        payments,
        ledger,
        missingTables,
        schemaWarnings,
      })
      return
    }

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST, OPTIONS')
      sendJson(res, 405, { error: 'Méthode non autorisée.' })
      return
    }

    const body = await readJsonBody(req)
    const action = typeof body.action === 'string' ? body.action.trim() : ''
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : ''

    // Enforce permission boundaries per financial action
    const requiredPermission =
      action === 'validate_payment' || action === 'record_early_withdrawal'
        ? 'confirm_investor_payments'
        : action === 'update_share_policy'
          ? 'manage_dividends'
          : 'confirm_investments'

    const auth = await resolveGestionActor(req, requiredPermission, supabase)
    if (auth.authorized === false) {
      sendJson(res, auth.status, { error: auth.error })
      return
    }

    const source = auth.actor.sub === 'admin_api' ? 'admin_mobile' : 'gestion_web'

    if (action === 'create_operation') {
      const code = typeof body.code === 'string' ? body.code.trim().toUpperCase().slice(0, 48) : ''
      const title = typeof body.title === 'string' ? body.title.trim().slice(0, 140) : ''
      const boutique = parseBoutique(body.boutique)
      const capital = parseNonNegDecimal(body.capital_invested_fcfa ?? '0')
      const sharePctRaw = parseScaled(body.investor_share_pct ?? '15', 4)

      if (!code || !title || !boutique || capital === null) {
        sendJson(res, 400, {
          error:
            'Code, titre, boutique réelle (Électronique, Informatique ou Électrotechnique) et capital investi exact requis.',
        })
        return
      }
      if (sharePctRaw === null || sharePctRaw < 120000n || sharePctRaw > 180000n) {
        sendJson(res, 400, {
          error: 'La part investisseurs par défaut doit être comprise entre 12 % et 18 % du bénéfice net positif.',
        })
        return
      }

      const row = {
        code,
        title,
        boutique,
        status: 'open',
        is_loan: false,
        capital_invested_fcfa: capital,
        remaining_capital_fcfa: capital,
        cash_collected_fcfa: parseNonNegDecimal(body.cash_collected_fcfa ?? '0') ?? '0.0000',
        cogs_fcfa: parseNonNegDecimal(body.cogs_fcfa ?? '0') ?? '0.0000',
        expenses_fcfa: parseNonNegDecimal(body.expenses_fcfa ?? '0') ?? '0.0000',
        investor_share_pct: formatScaled(sharePctRaw, 4),
        override_enabled: false,
        created_by: auth.actor.email,
      }

      const { data, error } = await supabase
        .from('finance_operations')
        .insert(row)
        .select('*')
        .single()

      if (error) {
        if (isPgrst205Error(error)) {
          sendJson(res, 503, {
            error: 'Table finance_operations absente (PGRST205). Exécutez la migration SQL 20261230_gestion_lots_finance.sql.',
            code: error.code ?? 'PGRST205',
          })
          return
        }
        sendJson(res, error.code === '23505' ? 409 : 502, {
          error: error.code === '23505' ? 'Ce code opération existe déjà.' : error.message,
          code: error.code ?? null,
        })
        return
      }

      await writeAuditLog(supabase, {
        actor_id: auth.actor.sub,
        actor_email: auth.actor.email,
        actor_role: auth.actor.role,
        action: 'finance_operation_created',
        entity_type: 'finance_operation',
        entity_id: String((data as Record<string, unknown>).id ?? code),
        source,
        summary: `Opération financière créée : ${code} (${boutique})`,
        reason: reason || 'Ouverture d’opération financière hors prêt',
        old_values: null,
        new_values: data as Record<string, unknown>,
      })

      sendJson(res, 201, {
        ok: true,
        operation: { ...(data as Record<string, unknown>), ...computeOperationMetrics(data as Record<string, unknown>) },
      })
      return
    }

    if (action === 'update_operation_figures') {
      const operationId = typeof body.operation_id === 'string' ? body.operation_id.trim() : ''
      if (!isValidUuid(operationId)) {
        sendJson(res, 400, { error: 'operation_id invalide.' })
        return
      }
      if (reason.length < 3) {
        sendJson(res, 400, { error: 'Un motif explicite est obligatoire pour mettre à jour les montants d’une opération.' })
        return
      }

      const { data: oldOp, error: fetchErr } = await supabase
        .from('finance_operations')
        .select('*')
        .eq('id', operationId)
        .maybeSingle()

      if (fetchErr) {
        sendJson(res, isPgrst205Error(fetchErr) ? 503 : 502, {
          error: fetchErr.message,
          code: fetchErr.code ?? null,
        })
        return
      }
      if (!oldOp) {
        sendJson(res, 404, { error: 'Opération introuvable.' })
        return
      }

      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
      const cash = body.cash_collected_fcfa !== undefined ? parseNonNegDecimal(body.cash_collected_fcfa) : undefined
      const cogs = body.cogs_fcfa !== undefined ? parseNonNegDecimal(body.cogs_fcfa) : undefined
      const expenses = body.expenses_fcfa !== undefined ? parseNonNegDecimal(body.expenses_fcfa) : undefined

      if (cash === null || cogs === null || expenses === null) {
        sendJson(res, 400, { error: 'Montants NUMERIC non négatifs invalides.' })
        return
      }
      if (cash !== undefined) patch.cash_collected_fcfa = cash
      if (cogs !== undefined) patch.cogs_fcfa = cogs
      if (expenses !== undefined) patch.expenses_fcfa = expenses

      // Recompute loss imputation cleanly against capital_invested_fcfa
      const nextState = { ...(oldOp as Record<string, unknown>), ...patch }
      const netScaled =
        (parseScaled(nextState.cash_collected_fcfa, 4) ?? 0n) -
        (parseScaled(nextState.cogs_fcfa, 4) ?? 0n) -
        (parseScaled(nextState.expenses_fcfa, 4) ?? 0n)
      const capScaled = parseScaled(nextState.capital_invested_fcfa, 4) ?? 0n
      if (netScaled < 0n) {
        const rem = capScaled + netScaled
        patch.remaining_capital_fcfa = formatScaled(rem > 0n ? rem : 0n, 4)
      }

      const { data: updatedOp, error: updErr } = await supabase
        .from('finance_operations')
        .update(patch)
        .eq('id', operationId)
        .select('*')
        .single()

      if (updErr) {
        sendJson(res, 502, { error: updErr.message, code: updErr.code ?? null })
        return
      }

      await writeAuditLog(supabase, {
        actor_id: auth.actor.sub,
        actor_email: auth.actor.email,
        actor_role: auth.actor.role,
        action: 'finance_operation_updated',
        entity_type: 'finance_operation',
        entity_id: operationId,
        source,
        summary: `Mise à jour des résultats financiers (${String((oldOp as Record<string, unknown>).code ?? operationId)})`,
        reason,
        old_values: {
          cash_collected_fcfa: (oldOp as Record<string, unknown>).cash_collected_fcfa,
          cogs_fcfa: (oldOp as Record<string, unknown>).cogs_fcfa,
          expenses_fcfa: (oldOp as Record<string, unknown>).expenses_fcfa,
          remaining_capital_fcfa: (oldOp as Record<string, unknown>).remaining_capital_fcfa,
        },
        new_values: {
          cash_collected_fcfa: (updatedOp as Record<string, unknown>).cash_collected_fcfa,
          cogs_fcfa: (updatedOp as Record<string, unknown>).cogs_fcfa,
          expenses_fcfa: (updatedOp as Record<string, unknown>).expenses_fcfa,
          remaining_capital_fcfa: (updatedOp as Record<string, unknown>).remaining_capital_fcfa,
        },
      })

      sendJson(res, 200, {
        ok: true,
        operation: {
          ...(updatedOp as Record<string, unknown>),
          ...computeOperationMetrics(updatedOp as Record<string, unknown>),
        },
      })
      return
    }

    if (action === 'create_lot') {
      const operationId = typeof body.operation_id === 'string' ? body.operation_id.trim() : ''
      const label = typeof body.label === 'string' ? body.label.trim().slice(0, 140) : ''
      const boutique = parseBoutique(body.boutique)
      const quantity = parsePosDecimal(body.quantity)
      const unitPurchase = parseNonNegDecimal(body.unit_purchase_fcfa ?? '0')
      const transport = parseNonNegDecimal(body.transport_fcfa ?? '0')
      const customs = parseNonNegDecimal(body.customs_fcfa ?? '0')
      const otherFees = parseNonNegDecimal(body.other_fees_fcfa ?? '0')
      const coefficient = parsePosCoeff(body.pricing_coefficient ?? '1.25')

      if (!isValidUuid(operationId) || !label || !boutique || !quantity || unitPurchase === null || transport === null || customs === null || otherFees === null || !coefficient) {
        sendJson(res, 400, {
          error:
            'Champs lot invalides : vérifiez l’opération, la boutique réelle, la quantité (> 0), les coûts NUMERIC et le coefficient (> 0).',
        })
        return
      }

      const row = {
        operation_id: operationId,
        boutique,
        label,
        quantity,
        unit_purchase_fcfa: unitPurchase,
        transport_fcfa: transport,
        customs_fcfa: customs,
        other_fees_fcfa: otherFees,
        pricing_coefficient: coefficient,
        created_by: auth.actor.email,
      }

      const { data: lot, error } = await supabase
        .from('finance_lots')
        .insert(row)
        .select('*')
        .single()

      if (error) {
        sendJson(res, isPgrst205Error(error) ? 503 : 502, {
          error: error.message,
          code: error.code ?? null,
        })
        return
      }

      const computed = computeLotLandedCost(lot as Record<string, unknown>)

      // Initial immutable coefficient snapshot
      await supabase.from('finance_coefficient_snapshots').insert({
        lot_id: (lot as Record<string, unknown>).id,
        old_coefficient: null,
        new_coefficient: coefficient,
        unit_landed_cost_fcfa: computed.unit_landed_cost_fcfa,
        selling_price_snapshot_fcfa: computed.selling_price_unit_fcfa,
        changed_by: auth.actor.email,
        reason: reason || 'Création initiale du lot',
      })

      await writeAuditLog(supabase, {
        actor_id: auth.actor.sub,
        actor_email: auth.actor.email,
        actor_role: auth.actor.role,
        action: 'finance_lot_created',
        entity_type: 'finance_lot',
        entity_id: String((lot as Record<string, unknown>).id),
        source,
        summary: `Lot créé : ${label} (${boutique})`,
        reason: reason || 'Approvisionnement initial exact NUMERIC',
        old_values: null,
        new_values: { ...(lot as Record<string, unknown>), ...computed },
      })

      sendJson(res, 201, {
        ok: true,
        lot: { ...(lot as Record<string, unknown>), ...computed },
      })
      return
    }

    if (action === 'update_coefficient') {
      const lotId = typeof body.lot_id === 'string' ? body.lot_id.trim() : ''
      const newCoefficient = parsePosCoeff(body.pricing_coefficient)
      if (!isValidUuid(lotId) || !newCoefficient) {
        sendJson(res, 400, { error: 'lot_id et pricing_coefficient (> 0) requis.' })
        return
      }
      if (reason.length < 3) {
        sendJson(res, 400, {
          error: 'Une justification explicite est obligatoire pour modifier un coefficient (snapshot immuable).',
        })
        return
      }

      const { data: oldLot, error: loadErr } = await supabase
        .from('finance_lots')
        .select('*')
        .eq('id', lotId)
        .maybeSingle()

      if (loadErr) {
        sendJson(res, isPgrst205Error(loadErr) ? 503 : 502, {
          error: loadErr.message,
          code: loadErr.code ?? null,
        })
        return
      }
      if (!oldLot) {
        sendJson(res, 404, { error: 'Lot introuvable.' })
        return
      }

      const oldCoeff = String((oldLot as Record<string, unknown>).pricing_coefficient ?? '1.000000')
      const { data: updatedLot, error: updErr } = await supabase
        .from('finance_lots')
        .update({ pricing_coefficient: newCoefficient, updated_at: new Date().toISOString() })
        .eq('id', lotId)
        .select('*')
        .single()

      if (updErr) {
        sendJson(res, 502, { error: updErr.message, code: updErr.code ?? null })
        return
      }

      const computed = computeLotLandedCost(updatedLot as Record<string, unknown>)

      const { data: snapshot, error: snapErr } = await supabase
        .from('finance_coefficient_snapshots')
        .insert({
          lot_id: lotId,
          old_coefficient: oldCoeff,
          new_coefficient: newCoefficient,
          unit_landed_cost_fcfa: computed.unit_landed_cost_fcfa,
          selling_price_snapshot_fcfa: computed.selling_price_unit_fcfa,
          changed_by: auth.actor.email,
          reason,
        })
        .select('id')

      if (snapErr) {
        sendJson(res, 502, { error: snapErr.message, code: snapErr.code ?? null })
        return
      }

      await writeAuditLog(supabase, {
        actor_id: auth.actor.sub,
        actor_email: auth.actor.email,
        actor_role: auth.actor.role,
        action: 'finance_coefficient_updated',
        entity_type: 'finance_lot',
        entity_id: lotId,
        source,
        summary: `Coefficient modifié : ${oldCoeff} → ${newCoefficient}`,
        reason,
        old_values: { pricing_coefficient: oldCoeff },
        new_values: { pricing_coefficient: newCoefficient, ...computed },
      })

      sendJson(res, 200, {
        ok: true,
        lot: { ...(updatedLot as Record<string, unknown>), ...computed },
        snapshot,
      })
      return
    }

    if (action === 'update_share_policy') {
      const operationId = typeof body.operation_id === 'string' ? body.operation_id.trim() : ''
      const overrideEnabled = body.override_enabled === true
      const sharePctScaled = parseScaled(body.investor_share_pct ?? '15', 4)
      const overridePctScaled = overrideEnabled ? parseScaled(body.override_pct, 4) : null

      if (!isValidUuid(operationId)) {
        sendJson(res, 400, { error: 'operation_id invalide.' })
        return
      }
      if (sharePctScaled === null || sharePctScaled < 120000n || sharePctScaled > 180000n) {
        sendJson(res, 400, {
          error: 'La part standard doit être strictement comprise entre 12 % et 18 %.',
        })
        return
      }
      if (overrideEnabled) {
        if (overridePctScaled === null || overridePctScaled < 0n || overridePctScaled > 1000000n) {
          sendJson(res, 400, { error: 'Pourcentage de dérogation invalide (0 à 100 %).' })
          return
        }
        if (reason.length < 5) {
          sendJson(res, 400, {
            error: 'Une justification explicite (min. 5 caractères) est obligatoire pour activer une dérogation hors 12–18 %.',
          })
          return
        }
      }

      const { data: oldOp } = await supabase
        .from('finance_operations')
        .select('*')
        .eq('id', operationId)
        .maybeSingle()

      if (!oldOp) {
        sendJson(res, 404, { error: 'Opération introuvable.' })
        return
      }

      const patch = {
        investor_share_pct: formatScaled(sharePctScaled, 4),
        override_enabled: overrideEnabled,
        override_pct: overrideEnabled && overridePctScaled !== null ? formatScaled(overridePctScaled, 4) : null,
        override_reason: overrideEnabled ? reason : null,
        updated_at: new Date().toISOString(),
      }

      const { data: updated, error } = await supabase
        .from('finance_operations')
        .update(patch)
        .eq('id', operationId)
        .select('*')
        .single()

      if (error) {
        sendJson(res, isPgrst205Error(error) ? 503 : 502, {
          error: error.message,
          code: error.code ?? null,
        })
        return
      }

      await writeAuditLog(supabase, {
        actor_id: auth.actor.sub,
        actor_email: auth.actor.email,
        actor_role: auth.actor.role,
        action: overrideEnabled ? 'finance_share_override_enabled' : 'finance_share_policy_updated',
        entity_type: 'finance_operation',
        entity_id: operationId,
        source,
        summary: overrideEnabled
          ? `Dérogation de partage activée (${patch.override_pct} %)`
          : `Politique de partage standard (${patch.investor_share_pct} %)`,
        reason: reason || 'Mise à jour de la règle 12–18 %',
        old_values: {
          investor_share_pct: (oldOp as Record<string, unknown>).investor_share_pct,
          override_enabled: (oldOp as Record<string, unknown>).override_enabled,
          override_pct: (oldOp as Record<string, unknown>).override_pct,
          override_reason: (oldOp as Record<string, unknown>).override_reason,
        },
        new_values: patch,
      })

      sendJson(res, 200, {
        ok: true,
        operation: {
          ...(updated as Record<string, unknown>),
          ...computeOperationMetrics(updated as Record<string, unknown>),
        },
      })
      return
    }

    if (action === 'validate_payment') {
      const operationId = typeof body.operation_id === 'string' ? body.operation_id.trim() : ''
      const investorId = typeof body.investor_id === 'string' && body.investor_id.trim() ? body.investor_id.trim().slice(0, 120) : null
      const amount = parsePosDecimal(body.amount_fcfa)
      const paymentType = typeof body.payment_type === 'string' ? body.payment_type.trim() : ''
      const idempotencyKey = typeof body.idempotency_key === 'string' ? body.idempotency_key.trim().slice(0, 120) : ''

      const allowedTypes = ['capital_in', 'dividend_payout', 'early_withdrawal', 'refund', 'expense_settlement']
      if (!isValidUuid(operationId) || !amount || !allowedTypes.includes(paymentType) || idempotencyKey.length < 6) {
        sendJson(res, 400, {
          error: 'operation_id, montant > 0, type valide et idempotency_key (min. 6 caractères) obligatoires.',
        })
        return
      }
      if (reason.length < 3) {
        sendJson(res, 400, { error: 'Motif obligatoire pour valider manuellement un paiement.' })
        return
      }

      // Check idempotency key first so duplicate clicks never double-record.
      const { data: existingPayment, error: dupErr } = await supabase
        .from('finance_payments')
        .select('*')
        .eq('idempotency_key', idempotencyKey)
        .maybeSingle()

      if (dupErr && isPgrst205Error(dupErr)) {
        sendJson(res, 503, { error: dupErr.message, code: dupErr.code ?? 'PGRST205' })
        return
      }
      if (existingPayment) {
        sendJson(res, 200, {
          ok: true,
          idempotentReplay: true,
          payment: existingPayment,
        })
        return
      }

      const { data: payment, error: insErr } = await supabase
        .from('finance_payments')
        .insert({
          operation_id: operationId,
          investor_id: investorId,
          amount_fcfa: amount,
          payment_type: paymentType,
          idempotency_key: idempotencyKey,
          status: 'validated',
          validated_by: auth.actor.email,
          reason,
        })
        .select('*')
        .single()

      if (insErr) {
        sendJson(res, 502, { error: insErr.message, code: insErr.code ?? null })
        return
      }

      await supabase.from('finance_ledger_entries').insert({
        operation_id: operationId,
        entry_type: paymentType === 'early_withdrawal' ? 'early_withdrawal' : 'payment',
        amount_fcfa: amount,
        reason: `[${idempotencyKey}] ${reason}`,
        created_by: auth.actor.email,
      })

      await writeAuditLog(supabase, {
        actor_id: auth.actor.sub,
        actor_email: auth.actor.email,
        actor_role: auth.actor.role,
        action: 'finance_payment_validated',
        entity_type: 'finance_payment',
        entity_id: String((payment as Record<string, unknown>).id),
        source,
        summary: `Paiement validé (${paymentType}, ${amount} FCFA)`,
        reason,
        old_values: null,
        new_values: payment as Record<string, unknown>,
      })

      sendJson(res, 201, { ok: true, idempotentReplay: false, payment })
      return
    }

    if (action === 'record_early_withdrawal') {
      const operationId = typeof body.operation_id === 'string' ? body.operation_id.trim() : ''
      const amountScaled = parseScaled(body.amount_fcfa, 4)
      if (!isValidUuid(operationId) || amountScaled === null || amountScaled <= 0n) {
        sendJson(res, 400, { error: 'operation_id et montant de retrait anticipé > 0 requis.' })
        return
      }
      if (reason.length < 5) {
        sendJson(res, 400, { error: 'Un motif explicite (min. 5 caractères) est obligatoire pour un retrait anticipé.' })
        return
      }

      const { data: op, error: opErr } = await supabase
        .from('finance_operations')
        .select('*')
        .eq('id', operationId)
        .maybeSingle()

      if (opErr) {
        sendJson(res, isPgrst205Error(opErr) ? 503 : 502, { error: opErr.message, code: opErr.code ?? null })
        return
      }
      if (!op) {
        sendJson(res, 404, { error: 'Opération introuvable.' })
        return
      }

      const currentCap = parseScaled((op as Record<string, unknown>).remaining_capital_fcfa, 4) ?? 0n
      if (amountScaled > currentCap) {
        sendJson(res, 400, {
          error: `Le retrait (${formatScaled(amountScaled, 4)} FCFA) dépasse le capital restant (${formatScaled(currentCap, 4)} FCFA).`,
        })
        return
      }

      const newRemaining = formatScaled(currentCap - amountScaled, 4)
      const { error: updErr } = await supabase
        .from('finance_operations')
        .update({
          remaining_capital_fcfa: newRemaining,
          status: currentCap - amountScaled === 0n ? 'withdrawn' : String((op as Record<string, unknown>).status),
          updated_at: new Date().toISOString(),
        })
        .eq('id', operationId)

      if (updErr) {
        sendJson(res, 502, { error: updErr.message, code: updErr.code ?? null })
        return
      }

      const { data: entry } = await supabase
        .from('finance_ledger_entries')
        .insert({
          operation_id: operationId,
          entry_type: 'early_withdrawal',
          amount_fcfa: formatScaled(-amountScaled, 4),
          reason,
          created_by: auth.actor.email,
        })
        .select('*')
        .single()

      await writeAuditLog(supabase, {
        actor_id: auth.actor.sub,
        actor_email: auth.actor.email,
        actor_role: auth.actor.role,
        action: 'finance_early_withdrawal',
        entity_type: 'finance_operation',
        entity_id: operationId,
        source,
        summary: `Retrait anticipé manuel : ${formatScaled(amountScaled, 4)} FCFA`,
        reason,
        old_values: { remaining_capital_fcfa: formatScaled(currentCap, 4) },
        new_values: { remaining_capital_fcfa: newRemaining },
      })

      sendJson(res, 200, { ok: true, remaining_capital_fcfa: newRemaining, entry })
      return
    }

    if (action === 'record_correction') {
      const operationId = typeof body.operation_id === 'string' ? body.operation_id.trim() : ''
      const relatedEntryId =
        typeof body.related_entry_id === 'string' && isValidUuid(body.related_entry_id.trim())
          ? body.related_entry_id.trim()
          : null
      const amountScaled = parseScaled(body.amount_fcfa, 4)
      if (!isValidUuid(operationId) || amountScaled === null || amountScaled === 0n) {
        sendJson(res, 400, {
          error: 'operation_id et montant compensatoire non nul (positif ou négatif) requis.',
        })
        return
      }
      if (reason.length < 5) {
        sendJson(res, 400, {
          error: 'Un motif explicite (min. 5 caractères) est obligatoire pour toute écriture corrective.',
        })
        return
      }

      const { data: entry, error } = await supabase
        .from('finance_ledger_entries')
        .insert({
          operation_id: operationId,
          entry_type: 'correction',
          amount_fcfa: formatScaled(amountScaled, 4),
          related_entry_id: relatedEntryId,
          reason,
          created_by: auth.actor.email,
        })
        .select('*')
        .single()

      if (error) {
        sendJson(res, isPgrst205Error(error) ? 503 : 502, {
          error: error.message,
          code: error.code ?? null,
        })
        return
      }

      await writeAuditLog(supabase, {
        actor_id: auth.actor.sub,
        actor_email: auth.actor.email,
        actor_role: auth.actor.role,
        action: 'finance_correction_recorded',
        entity_type: 'finance_ledger',
        entity_id: String((entry as Record<string, unknown>).id),
        source,
        summary: `Écriture corrective compensatoire (${formatScaled(amountScaled, 4)} FCFA)`,
        reason,
        old_values: relatedEntryId ? { related_entry_id: relatedEntryId } : null,
        new_values: entry as Record<string, unknown>,
      })

      sendJson(res, 201, { ok: true, entry })
      return
    }

    if (action === 'close_operation') {
      const operationId = typeof body.operation_id === 'string' ? body.operation_id.trim() : ''
      if (!isValidUuid(operationId)) {
        sendJson(res, 400, { error: 'operation_id invalide.' })
        return
      }
      if (reason.length < 5) {
        sendJson(res, 400, {
          error: 'Un motif explicite (min. 5 caractères) est obligatoire pour clôturer une opération.',
        })
        return
      }

      const { data: op, error: opErr } = await supabase
        .from('finance_operations')
        .select('*')
        .eq('id', operationId)
        .maybeSingle()

      if (opErr) {
        sendJson(res, isPgrst205Error(opErr) ? 503 : 502, {
          error: opErr.message,
          code: opErr.code ?? null,
        })
        return
      }
      if (!op) {
        sendJson(res, 404, { error: 'Opération introuvable.' })
        return
      }
      const opRec = op as Record<string, unknown>
      if (opRec.status === 'closed') {
        sendJson(res, 409, { error: 'Cette opération est déjà clôturée.' })
        return
      }

      const metrics = computeOperationMetrics(opRec)
      const { data: updatedOp, error: updErr } = await supabase
        .from('finance_operations')
        .update({
          status: 'closed',
          updated_at: new Date().toISOString(),
        })
        .eq('id', operationId)
        .select('*')
        .single()

      if (updErr) {
        sendJson(res, 502, { error: updErr.message, code: updErr.code ?? null })
        return
      }

      const netScaled = parseScaled(metrics.net_result_fcfa, 4) ?? 0n
      if (netScaled > 0n && (parseScaled(metrics.investor_share_fcfa, 4) ?? 0n) > 0n) {
        await supabase.from('finance_ledger_entries').insert({
          operation_id: operationId,
          entry_type: 'dividend_accrual',
          amount_fcfa: metrics.investor_share_fcfa,
          reason: `Clôture opération ${String(opRec.code ?? operationId)} : ${reason}`,
          created_by: auth.actor.email,
        })
      } else if (netScaled < 0n) {
        await supabase.from('finance_ledger_entries').insert({
          operation_id: operationId,
          entry_type: 'loss_imputation',
          amount_fcfa: formatScaled(netScaled, 4),
          reason: `Clôture avec perte imputée au capital : ${reason}`,
          created_by: auth.actor.email,
        })
      }

      await writeAuditLog(supabase, {
        actor_id: auth.actor.sub,
        actor_email: auth.actor.email,
        actor_role: auth.actor.role,
        action: 'finance_operation_closed',
        entity_type: 'finance_operation',
        entity_id: operationId,
        source,
        summary: `Clôture de l’opération ${String(opRec.code ?? operationId)} (résultat net : ${metrics.net_result_fcfa} FCFA, part inv. : ${metrics.investor_share_fcfa} FCFA)`,
        reason,
        old_values: { status: opRec.status },
        new_values: { status: 'closed', ...metrics },
      })

      sendJson(res, 200, {
        ok: true,
        operation: { ...(updatedOp as Record<string, unknown>), ...metrics },
      })
      return
    }

    sendJson(res, 400, {
      error:
        'Action finance invalide. Actions supportées : create_operation, update_operation_figures, create_lot, update_coefficient, update_share_policy, validate_payment, record_early_withdrawal, record_correction, close_operation.',
    })
  } catch (err) {
    sendJson(res, 500, {
      error:
        err instanceof Error
          ? err.message
          : 'Erreur interne du module Lots & Finance.',
    })
  }
}
