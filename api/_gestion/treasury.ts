import { randomUUID } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import {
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

const ACCOUNTS = ['cash', 'mobile_money', 'bank'] as const
type AccountType = (typeof ACCOUNTS)[number]

const CATEGORIES = [
  'sale_revenue',
  'expense',
  'capital_in',
  'dividend_payout',
  'refund',
  'internal_transfer',
  'other',
] as const
type EntryCategory = (typeof CATEGORIES)[number]

const SCALE = 10000n

function parsePosScaled(raw: unknown): bigint | null {
  if (raw === null || raw === undefined || raw === '') return null
  const str = String(raw).trim().replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(str)) return null
  const [intPart = '0', fracPart = ''] = str.split('.')
  const padded = (fracPart + '0000').slice(0, 4)
  const val = BigInt(intPart) * SCALE + BigInt(padded)
  return val > 0n ? val : null
}

function fmtScaled(value: bigint): string {
  const neg = value < 0n
  const abs = neg ? -value : value
  const intPart = abs / SCALE
  const fracPart = (abs % SCALE).toString().padStart(4, '0')
  return `${neg ? '-' : ''}${intPart.toString()}.${fracPart}`
}

function parseSafeReceiptUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null
  const trimmed = raw.trim()
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return null
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
      ? parsed.toString().slice(0, 500)
      : null
  } catch {
    return null
  }
}

function parseBoutique(raw: unknown): AllowedBoutiqueName | null {
  if (typeof raw !== 'string' || !raw.trim()) return null
  const trimmed = raw.trim()
  return (REAL_BOUTIQUES_ALLOWLIST as readonly string[]).includes(trimmed)
    ? (trimmed as AllowedBoutiqueName)
    : null
}

/**
 * Treasury & Expenses API (/api/gestion/treasury)
 * - Accounts: cash (caisse), mobile_money, bank.
 * - Supports receipt URL/reference (justificatifs).
 * - Internal transfers are paired and STRICTLY EXCLUDED from Revenue (CA) and Expenses (Dépenses).
 * - Append-only (zero deletes), idempotent optional key, explicit PGRST205 reporting, single public.audit_logs.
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
      const auth = await resolveGestionActor(req, 'view_payments', supabase)
      if (auth.authorized === false) {
        sendJson(res, auth.status, { error: auth.error })
        return
      }

      const { data, error } = await supabase
        .from('gestion_treasury_entries')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(400)

      if (error) {
        if (isPgrst205Error(error)) {
          sendJson(res, 200, {
            ok: true,
            entries: [],
            balances: {
              cash: '0.0000',
              mobile_money: '0.0000',
              bank: '0.0000',
              total_liquidity: '0.0000',
              revenue_excl_transfers: '0.0000',
              expenses_excl_transfers: '0.0000',
              internal_transfers_volume: '0.0000',
            },
            missingTables: [
              {
                table: 'gestion_treasury_entries',
                code: error.code ?? 'PGRST205',
                message: error.message,
              },
            ],
          })
          return
        }
        sendJson(res, 502, { error: error.message, code: error.code ?? null })
        return
      }

      const entries = (data ?? []) as Array<Record<string, unknown>>
      const acctBalances: Record<AccountType, bigint> = {
        cash: 0n,
        mobile_money: 0n,
        bank: 0n,
      }
      let revenueExcl = 0n
      let expensesExcl = 0n
      let transfersVolume = 0n

      for (const e of entries) {
        const acct = String(e.account ?? '') as AccountType
        const dir = String(e.direction ?? '')
        const cat = String(e.entry_category ?? '') as EntryCategory
        const isTransfer = e.is_internal_transfer === true || cat === 'internal_transfer'
        const amount = parsePosScaled(e.amount_fcfa) ?? 0n

        if ((ACCOUNTS as readonly string[]).includes(acct)) {
          acctBalances[acct] += dir === 'inflow' ? amount : -amount
        }

        if (isTransfer) {
          // Only count outflow leg for volume summary so transfers aren't double-counted.
          if (dir === 'outflow') transfersVolume += amount
        } else {
          if (cat === 'sale_revenue' && dir === 'inflow') revenueExcl += amount
          if (cat === 'expense' && dir === 'outflow') expensesExcl += amount
        }
      }

      const totalLiquidity = acctBalances.cash + acctBalances.mobile_money + acctBalances.bank

      sendJson(res, 200, {
        ok: true,
        entries,
        balances: {
          cash: fmtScaled(acctBalances.cash),
          mobile_money: fmtScaled(acctBalances.mobile_money),
          bank: fmtScaled(acctBalances.bank),
          total_liquidity: fmtScaled(totalLiquidity),
          revenue_excl_transfers: fmtScaled(revenueExcl),
          expenses_excl_transfers: fmtScaled(expensesExcl),
          internal_transfers_volume: fmtScaled(transfersVolume),
        },
        missingTables: [],
      })
      return
    }

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST, OPTIONS')
      sendJson(res, 405, { error: 'Méthode non autorisée.' })
      return
    }

    const auth = await resolveGestionActor(req, 'confirm_client_payments', supabase)
    if (auth.authorized === false) {
      sendJson(res, auth.status, { error: auth.error })
      return
    }

    const body = await readJsonBody(req)
    const account = typeof body.account === 'string' ? body.account.trim() : ''
    const entryCategory = typeof body.entry_category === 'string' ? body.entry_category.trim() : ''
    const direction = typeof body.direction === 'string' ? body.direction.trim() : ''
    const destinationAccount =
      typeof body.destination_account === 'string' ? body.destination_account.trim() : ''
    const amountScaled = parsePosScaled(body.amount_fcfa)
    const label = typeof body.label === 'string' ? body.label.trim().slice(0, 140) : ''
    const boutique = parseBoutique(body.boutique)
    const operationId =
      typeof body.operation_id === 'string' && isValidUuid(body.operation_id.trim())
        ? body.operation_id.trim()
        : null
    const receiptUrl = parseSafeReceiptUrl(body.receipt_url)
    const receiptReference =
      typeof body.receipt_reference === 'string' && body.receipt_reference.trim()
        ? body.receipt_reference.trim().slice(0, 100)
        : null
    const idempotencyKey =
      typeof body.idempotency_key === 'string' && body.idempotency_key.trim()
        ? body.idempotency_key.trim().slice(0, 120)
        : null
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 400) : ''

    if (!(ACCOUNTS as readonly string[]).includes(account) || !(CATEGORIES as readonly string[]).includes(entryCategory) || !amountScaled || !label) {
      sendJson(res, 400, {
        error: 'Compte (cash/mobile_money/bank), catégorie, libellé et montant > 0 obligatoires.',
      })
      return
    }
    if (reason.length < 3) {
      sendJson(res, 400, { error: 'Un motif justificatif (min. 3 caractères) est obligatoire.' })
      return
    }

    if (idempotencyKey) {
      const { data: existing, error: dupErr } = await supabase
        .from('gestion_treasury_entries')
        .select('*')
        .eq('idempotency_key', idempotencyKey)
        .maybeSingle()
      if (dupErr && isPgrst205Error(dupErr)) {
        sendJson(res, 503, { error: dupErr.message, code: dupErr.code ?? 'PGRST205' })
        return
      }
      if (existing) {
        sendJson(res, 200, { ok: true, idempotentReplay: true, entry: existing })
        return
      }
    }

    const source = auth.actor.sub === 'admin_api' ? 'admin_mobile' : 'gestion_web'

    // Case A: Paired internal transfer (strictly excluded from CA & Expenses)
    if (entryCategory === 'internal_transfer') {
      if (!(ACCOUNTS as readonly string[]).includes(destinationAccount) || destinationAccount === account) {
        sendJson(res, 400, {
          error: 'Pour un transfert interne, sélectionnez un compte de destination différent du compte source.',
        })
        return
      }

      const pairId = randomUUID()
      const pairRows = [
        {
          account,
          direction: 'outflow',
          entry_category: 'internal_transfer',
          is_internal_transfer: true,
          transfer_pair_id: pairId,
          destination_account: destinationAccount,
          boutique,
          operation_id: operationId,
          amount_fcfa: fmtScaled(amountScaled),
          label: `${label} (sortie vers ${destinationAccount})`,
          receipt_url: receiptUrl,
          receipt_reference: receiptReference,
          idempotency_key: idempotencyKey ? `${idempotencyKey}-out` : null,
          reason,
          created_by: auth.actor.email,
        },
        {
          account: destinationAccount,
          direction: 'inflow',
          entry_category: 'internal_transfer',
          is_internal_transfer: true,
          transfer_pair_id: pairId,
          destination_account: account,
          boutique,
          operation_id: operationId,
          amount_fcfa: fmtScaled(amountScaled),
          label: `${label} (entrée depuis ${account})`,
          receipt_url: receiptUrl,
          receipt_reference: receiptReference,
          idempotency_key: idempotencyKey ? `${idempotencyKey}-in` : null,
          reason,
          created_by: auth.actor.email,
        },
      ]

      const { data, error } = await supabase
        .from('gestion_treasury_entries')
        .insert(pairRows)
        .select('*')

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
        action: 'treasury_internal_transfer',
        entity_type: 'treasury',
        entity_id: pairId,
        source,
        summary: `Transfert interne ${account} → ${destinationAccount} : ${fmtScaled(amountScaled)} FCFA (exclu CA/dépenses)`,
        reason,
        old_values: null,
        new_values: { pair_id: pairId, account, destinationAccount, amount_fcfa: fmtScaled(amountScaled) },
      })

      sendJson(res, 201, { ok: true, idempotentReplay: false, entries: data })
      return
    }

    // Case B: Regular inflow/outflow entry
    const resolvedDirection =
      direction === 'inflow' || direction === 'outflow'
        ? direction
        : entryCategory === 'sale_revenue' || entryCategory === 'capital_in'
          ? 'inflow'
          : 'outflow'

    const row = {
      account,
      direction: resolvedDirection,
      entry_category: entryCategory,
      is_internal_transfer: false,
      boutique,
      operation_id: operationId,
      amount_fcfa: fmtScaled(amountScaled),
      label,
      receipt_url: receiptUrl,
      receipt_reference: receiptReference,
      idempotency_key: idempotencyKey,
      reason,
      created_by: auth.actor.email,
    }

    const { data, error } = await supabase
      .from('gestion_treasury_entries')
      .insert(row)
      .select('*')
      .single()

    if (error) {
      sendJson(res, isPgrst205Error(error) ? 503 : 502, {
        error: isPgrst205Error(error)
          ? 'Table gestion_treasury_entries absente (PGRST205). Exécutez la migration 20261231_gestion_stocks_treasury.sql.'
          : error.message,
        code: error.code ?? null,
      })
      return
    }

    await writeAuditLog(supabase, {
      actor_id: auth.actor.sub,
      actor_email: auth.actor.email,
      actor_role: auth.actor.role,
      action: `treasury_${entryCategory}`,
      entity_type: 'treasury',
      entity_id: String((data as Record<string, unknown>).id),
      source,
      summary: `Trésorerie (${account} · ${resolvedDirection}) : ${label} — ${fmtScaled(amountScaled)} FCFA`,
      reason,
      old_values: null,
      new_values: data as Record<string, unknown>,
    })

    sendJson(res, 201, { ok: true, idempotentReplay: false, entry: data })
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Erreur interne du module Trésorerie.',
    })
  }
}
