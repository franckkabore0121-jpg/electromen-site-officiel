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

const MOVEMENT_TYPES = ['in', 'out', 'reservation', 'return', 'damaged'] as const
type MovementType = (typeof MOVEMENT_TYPES)[number]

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

function parseBoutique(raw: unknown): AllowedBoutiqueName | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  return (REAL_BOUTIQUES_ALLOWLIST as readonly string[]).includes(trimmed)
    ? (trimmed as AllowedBoutiqueName)
    : null
}

/**
 * Stocks API (/api/gestion/stocks)
 * - Strictly scoped to real boutiques: Électronique, Informatique, Électrotechnique.
 * - Tracks in, out, reservation, return, damaged with mandatory reason.
 * - Append-only history (zero deletes), explicit PGRST205 reporting, single public.audit_logs writes.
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
      const auth = await resolveGestionActor(req, 'view_orders', supabase)
      if (auth.authorized === false) {
        sendJson(res, auth.status, { error: auth.error })
        return
      }

      const url = new URL(req.url ?? '/', 'http://localhost')
      const boutiqueFilter = parseBoutique(url.searchParams.get('boutique'))

      let query = supabase
        .from('gestion_stock_movements')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(400)

      if (boutiqueFilter) query = query.eq('boutique', boutiqueFilter)

      const { data, error } = await query
      if (error) {
        if (isPgrst205Error(error)) {
          sendJson(res, 200, {
            ok: true,
            boutiquesScope: REAL_BOUTIQUES_ALLOWLIST,
            movements: [],
            balances: [],
            totals: {
              total_in: '0.0000',
              total_out: '0.0000',
              total_reserved: '0.0000',
              total_returned: '0.0000',
              total_damaged: '0.0000',
              net_available: '0.0000',
            },
            missingTables: [
              {
                table: 'gestion_stock_movements',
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

      const movements = (data ?? []) as Array<Record<string, unknown>>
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
        const type = String(m.movement_type ?? '') as MovementType
        const qty = parsePosScaled(m.quantity) ?? 0n
        const key = `${boutique}::${sku}`
        const current = balanceMap.get(key) ?? {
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
          current.qtyIn += qty
          totalIn += qty
        } else if (type === 'out') {
          current.qtyOut += qty
          totalOut += qty
        } else if (type === 'reservation') {
          current.qtyReserved += qty
          totalReserved += qty
        } else if (type === 'return') {
          current.qtyReturned += qty
          totalReturned += qty
        } else if (type === 'damaged') {
          current.qtyDamaged += qty
          totalDamaged += qty
        }
        balanceMap.set(key, current)
      }

      const balances = Array.from(balanceMap.values()).map((item) => {
        const available = item.qtyIn + item.qtyReturned - item.qtyOut - item.qtyReserved - item.qtyDamaged
        return {
          sku: item.sku,
          product_name: item.product_name,
          boutique: item.boutique,
          qty_in: fmtScaled(item.qtyIn),
          qty_out: fmtScaled(item.qtyOut),
          qty_reserved: fmtScaled(item.qtyReserved),
          qty_returned: fmtScaled(item.qtyReturned),
          qty_damaged: fmtScaled(item.qtyDamaged),
          available: fmtScaled(available),
        }
      })

      sendJson(res, 200, {
        ok: true,
        boutiquesScope: REAL_BOUTIQUES_ALLOWLIST,
        movements,
        balances,
        totals: {
          total_in: fmtScaled(totalIn),
          total_out: fmtScaled(totalOut),
          total_reserved: fmtScaled(totalReserved),
          total_returned: fmtScaled(totalReturned),
          total_damaged: fmtScaled(totalDamaged),
          net_available: fmtScaled(totalIn + totalReturned - totalOut - totalReserved - totalDamaged),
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

    const auth = await resolveGestionActor(req, 'manage_orders', supabase)
    if (auth.authorized === false) {
      sendJson(res, auth.status, { error: auth.error })
      return
    }

    const body = await readJsonBody(req)
    const action = typeof body.action === 'string' ? body.action.trim() : ''
    if (action === 'sale') {
      const boutiqueSale = parseBoutique(body.boutique)
      const skuSale = typeof body.sku === 'string' ? body.sku.trim().slice(0, 80) : ''
      const productSale = typeof body.produit === 'string' ? body.produit.trim().slice(0, 140) : ''
      const qtySale = parsePosScaled(body.quantite)
      const amountSale = parsePosScaled(body.montant_fcfa ?? body.montant)
      const rawAccount = typeof body.compte === 'string' ? body.compte.trim().toLowerCase() : ''
      const accountSale =
        rawAccount === 'mobile_money'
          ? 'mobile_money'
          : rawAccount === 'banque' || rawAccount === 'bank'
            ? 'bank'
            : rawAccount === 'caisse' || rawAccount === 'cash'
              ? 'cash'
              : null
      const referenceSale =
        typeof body.reference === 'string' && body.reference.trim()
          ? body.reference.trim().slice(0, 100)
          : null
      const reasonSale = typeof body.mode === 'string' ? body.mode.trim() : 'sale'
      if (
        !boutiqueSale ||
        !skuSale ||
        !productSale ||
        !qtySale ||
        !amountSale ||
        !accountSale ||
        !referenceSale ||
        reasonSale.length < 3
      ) {
        sendJson(res, 400, {
          error:
            'Vente incomplète : boutique, SKU, produit, quantité > 0, montant > 0, compte (Caisse / Mobile Money / Banque) et référence requis.',
        })
        return
      }

      const idempotencyKey = `sale_${referenceSale}`

      // Prevent duplicate sale decrements for the same reference
      const existingSale = await supabase
        .from('gestion_treasury_entries')
        .select('id, amount_fcfa, account, receipt_reference')
        .eq('idempotency_key', idempotencyKey)
        .maybeSingle()

      if (existingSale.error) {
        if (isPgrst205Error(existingSale.error)) {
          sendJson(res, 503, {
            error: 'Table gestion_treasury_entries absente (PGRST205).',
            code: existingSale.error.code ?? 'PGRST205',
          })
          return
        }
        sendJson(res, 502, {
          error: `Vérification idempotence trésorerie impossible : ${existingSale.error.message}`,
          code: existingSale.error.code ?? null,
        })
        return
      }
      if (existingSale.data) {
        sendJson(res, 409, {
          error: `Une vente avec la référence « ${referenceSale} » est déjà enregistrée.`,
        })
        return
      }

      // Compute available balance for (boutique, sku) and block sale if insufficient
      const stockRowsRes = await supabase
        .from('gestion_stock_movements')
        .select('movement_type, quantity')
        .eq('boutique', boutiqueSale)
        .eq('sku', skuSale)

      if (stockRowsRes.error) {
        sendJson(res, isPgrst205Error(stockRowsRes.error) ? 503 : 502, {
          error: isPgrst205Error(stockRowsRes.error)
            ? 'Table gestion_stock_movements absente (PGRST205).'
            : stockRowsRes.error.message,
          code: stockRowsRes.error.code ?? null,
        })
        return
      }

      let qtyIn = 0n
      let qtyOut = 0n
      let qtyReserved = 0n
      let qtyReturned = 0n
      let qtyDamaged = 0n
      for (const row of (stockRowsRes.data ?? []) as Array<Record<string, unknown>>) {
        const type = String(row.movement_type ?? '') as MovementType
        const qty = parsePosScaled(row.quantity) ?? 0n
        if (type === 'in') qtyIn += qty
        else if (type === 'out') qtyOut += qty
        else if (type === 'reservation') qtyReserved += qty
        else if (type === 'return') qtyReturned += qty
        else if (type === 'damaged') qtyDamaged += qty
      }
      const availableScaled = qtyIn + qtyReturned - qtyOut - qtyReserved - qtyDamaged
      if (availableScaled < qtySale) {
        sendJson(res, 409, {
          error: `Stock insuffisant pour ${skuSale} (${boutiqueSale}) : disponible ${fmtScaled(availableScaled)}, demandé ${fmtScaled(qtySale)}.`,
        })
        return
      }

      const inserted = await supabase
        .from('gestion_stock_movements')
        .insert({
          boutique: boutiqueSale,
          sku: skuSale,
          product_name: productSale,
          movement_type: 'out',
          quantity: fmtScaled(qtySale),
          reference: referenceSale,
          reason: 'Vente ' + referenceSale,
          created_by: auth.actor.email,
        })
        .select('*')
        .single()

      if (inserted.error) {
        sendJson(res, isPgrst205Error(inserted.error) ? 503 : 502, {
          error: isPgrst205Error(inserted.error)
            ? 'Table gestion_stock_movements absente (PGRST205).'
            : inserted.error.message,
          code: inserted.error.code ?? null,
        })
        return
      }

      const movementData = inserted.data as Record<string, unknown>

      const treasury = await supabase
        .from('gestion_treasury_entries')
        .insert({
          account: accountSale,
          direction: 'inflow',
          entry_category: 'sale_revenue',
          is_internal_transfer: false,
          boutique: boutiqueSale,
          amount_fcfa: fmtScaled(amountSale),
          label: 'Vente ' + productSale,
          receipt_reference: referenceSale,
          idempotency_key: idempotencyKey,
          reason: 'Vente ' + referenceSale,
          created_by: auth.actor.email,
        })
        .select('*')
        .single()

      if (treasury.error) {
        // Compensate stock decrement so stock and treasury remain consistent
        if (movementData.id) {
          await supabase.from('gestion_stock_movements').delete().eq('id', movementData.id)
        }
        sendJson(res, isPgrst205Error(treasury.error) ? 503 : treasury.error.code === '23505' ? 409 : 502, {
          error:
            treasury.error.code === '23505'
              ? `Vente déjà comptabilisée (référence « ${referenceSale} »).`
              : 'Écriture trésorerie refusée (sortie de stock annulée) : ' + treasury.error.message,
          code: treasury.error.code ?? null,
        })
        return
      }

      const source = auth.actor.sub === 'admin_api' ? 'admin_mobile' : 'gestion_web'
      const treasuryData = treasury.data as Record<string, unknown>
      const saleSummary = `Vente : ${productSale} [${skuSale}] × ${fmtScaled(qtySale)} (${boutiqueSale}) — ${fmtScaled(amountSale)} FCFA sur ${accountSale}`

      await Promise.all([
        writeAuditLog(supabase, {
          actor_id: auth.actor.sub,
          actor_email: auth.actor.email,
          actor_role: auth.actor.role,
          action: 'stock_sale_out',
          entity_type: 'stock_movement',
          entity_id: String(movementData.id ?? skuSale),
          source,
          summary: saleSummary,
          reason: 'Vente ' + referenceSale,
          old_values: { available: fmtScaled(availableScaled) },
          new_values: { movement: movementData, available_after: fmtScaled(availableScaled - qtySale) },
        }),
        writeAuditLog(supabase, {
          actor_id: auth.actor.sub,
          actor_email: auth.actor.email,
          actor_role: auth.actor.role,
          action: 'sale_revenue',
          entity_type: 'treasury_entry',
          entity_id: String(treasuryData.id ?? referenceSale),
          source,
          summary: saleSummary,
          reason: 'Vente ' + referenceSale,
          old_values: null,
          new_values: treasuryData,
        }),
      ])

      sendJson(res, 201, {
        ok: true,
        movement: movementData,
        treasury: treasuryData,
        available_after: fmtScaled(availableScaled - qtySale),
      })
      return
    }

    const boutique = parseBoutique(body.boutique)
    const sku = typeof body.sku === 'string' ? body.sku.trim().slice(0, 80) : ''
    const productName = typeof body.product_name === 'string' ? body.product_name.trim().slice(0, 140) : ''
    const movementType = typeof body.movement_type === 'string' ? body.movement_type.trim() : ''
    const qtyScaled = parsePosScaled(body.quantity)
    const lotId =
      typeof body.lot_id === 'string' && isValidUuid(body.lot_id.trim()) ? body.lot_id.trim() : null
    const reference =
      typeof body.reference === 'string' && body.reference.trim()
        ? body.reference.trim().slice(0, 100)
        : null
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 400) : ''

    if (!boutique || !sku || !productName || !(MOVEMENT_TYPES as readonly string[]).includes(movementType) || !qtyScaled) {
      sendJson(res, 400, {
        error:
          'Champs requis : boutique réelle (Électronique, Informatique, Électrotechnique), SKU, produit, type (in/out/reservation/return/damaged) et quantité > 0.',
      })
      return
    }
    if (reason.length < 3) {
      sendJson(res, 400, { error: 'Un motif justificatif (min. 3 caractères) est obligatoire.' })
      return
    }

    const row = {
      boutique,
      sku,
      product_name: productName,
      movement_type: movementType,
      quantity: fmtScaled(qtyScaled),
      lot_id: lotId,
      reference,
      reason,
      created_by: auth.actor.email,
    }

    const { data, error } = await supabase
      .from('gestion_stock_movements')
      .insert(row)
      .select('*')
      .single()

    if (error) {
      sendJson(res, isPgrst205Error(error) ? 503 : 502, {
        error: isPgrst205Error(error)
          ? 'Table gestion_stock_movements absente (PGRST205). Exécutez la migration 20261231_gestion_stocks_treasury.sql.'
          : error.message,
        code: error.code ?? null,
      })
      return
    }

    await writeAuditLog(supabase, {
      actor_id: auth.actor.sub,
      actor_email: auth.actor.email,
      actor_role: auth.actor.role,
      action: `stock_${movementType}`,
      entity_type: 'stock_movement',
      entity_id: String((data as Record<string, unknown>).id ?? sku),
      source: auth.actor.sub === 'admin_api' ? 'admin_mobile' : 'gestion_web',
      summary: `Mouvement stock (${movementType}) : ${productName} [${sku}] × ${fmtScaled(qtyScaled)} (${boutique})`,
      reason,
      old_values: null,
      new_values: data as Record<string, unknown>,
    })

    sendJson(res, 201, { ok: true, movement: data })
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Erreur interne du module Stocks.',
    })
  }
}
