import { AlertCircle, CheckCircle2, Plus, Trash2, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { formatFcfa } from './config'
import { submitOrderAdjustmentAndPayment } from './dataService'
import type {
  FinanceBoutique,
  FinanceLot,
  GestionCatalogProduct,
  GestionOrderItem,
  GestionOrderRecord,
  StockBalanceRow,
} from './types'

interface EditableOrderItem extends GestionOrderItem {
  real_cost_input: string
}

interface OrderAdjustPanelProps {
  order: GestionOrderRecord
  stockBalances: StockBalanceRow[]
  lots: FinanceLot[]
  catalogProducts: GestionCatalogProduct[]
  actorEmail: string
  onClose: () => void
  onSaved: () => Promise<void>
  onNotify: (type: 'success' | 'error', text: string) => void
}

const INPUT_CLS =
  'h-9 w-full rounded-lg border border-[#E6D5A3] bg-white px-2.5 text-xs text-[#1C1917] outline-none focus:border-[#C89B2B]'

function norm(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase()
}

function findRealUnitCost(sku: string, productName: string | undefined, lots: FinanceLot[]): number | null {
  const s = norm(sku)
  const n = norm(productName)
  const lot = lots.find(
    (l) => (s && norm(l.label).includes(s)) || (n && norm(l.label).includes(n)),
  )
  if (!lot) return null
  const val = Number(lot.unit_landed_cost_fcfa ?? lot.unit_purchase_fcfa ?? '')
  return Number.isFinite(val) && val >= 0 ? val : null
}

export default function OrderAdjustPanel({
  order,
  stockBalances,
  lots,
  catalogProducts,
  actorEmail,
  onClose,
  onSaved,
  onNotify,
}: OrderAdjustPanelProps) {
  const [items, setItems] = useState<EditableOrderItem[]>(() =>
    (order.items.length > 0 ? order.items : [{ sku: '', quantity: 1, price_fcfa: 0 }]).map(
      (it) => {
        const matchedCost =
          it.real_cost_fcfa !== undefined && Number.isFinite(it.real_cost_fcfa)
            ? it.real_cost_fcfa
            : findRealUnitCost(it.sku, it.product_name, lots)
        return {
          ...it,
          real_cost_input: matchedCost !== null ? String(matchedCost) : '',
        }
      },
    ),
  )
  const [status, setStatus] = useState<string>(order.status)
  const [collectPayment, setCollectPayment] = useState(false)
  const [collectedAmount, setCollectedAmount] = useState<string>(
    String(order.total_fcfa > 0 ? order.total_fcfa : ''),
  )
  const [account, setAccount] = useState<'cash' | 'mobile_money' | 'bank'>('cash')
  const [boutique, setBoutique] = useState<FinanceBoutique>('Électronique')
  const [receiptRef, setReceiptRef] = useState<string>(`REC-${order.order_code}`)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const computedSaleTotal = useMemo(
    () =>
      items.reduce(
        (sum, it) => sum + (Number(it.quantity) || 0) * (Number(it.price_fcfa) || 0),
        0,
      ),
    [items],
  )

  const computedRealCostTotal = useMemo(() => {
    let anyProvided = false
    const total = items.reduce((sum, it) => {
      const parsed = Number(it.real_cost_input.replace(',', '.'))
      if (it.real_cost_input.trim() !== '' && Number.isFinite(parsed) && parsed >= 0) {
        anyProvided = true
        return sum + parsed * (Number(it.quantity) || 0)
      }
      return sum
    }, 0)
    return anyProvided ? Math.round(total * 100) / 100 : null
  }, [items])

  const effectiveCollected =
    collectedAmount.trim() !== '' && Number.isFinite(Number(collectedAmount.replace(',', '.')))
      ? Number(collectedAmount.replace(',', '.'))
      : computedSaleTotal

  const realProfit =
    computedRealCostTotal !== null
      ? Math.round((effectiveCollected - computedRealCostTotal) * 100) / 100
      : null

  const updateItem = (idx: number, patch: Partial<EditableOrderItem>) => {
    setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)))
  }

  const handleSkuLink = (idx: number, nextSku: string) => {
    const s = norm(nextSku)
    const stockMatch = stockBalances.find((b) => norm(b.sku) === s)
    const catMatch = catalogProducts.find((p) => norm(p.sku) === s)
    const costMatch = findRealUnitCost(nextSku, stockMatch?.product_name ?? catMatch?.name, lots)
    updateItem(idx, {
      sku: nextSku,
      product_name: stockMatch?.product_name ?? catMatch?.name ?? items[idx]?.product_name,
      price_fcfa:
        items[idx]?.price_fcfa && items[idx].price_fcfa > 0
          ? items[idx].price_fcfa
          : catMatch?.price_fcfa ?? 0,
      real_cost_input:
        items[idx]?.real_cost_input.trim() !== ''
          ? items[idx].real_cost_input
          : costMatch !== null
            ? String(costMatch)
            : '',
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFeedback(null)

    const cleanedItems: GestionOrderItem[] = items.map((it) => {
      const parsedCost = Number(it.real_cost_input.replace(',', '.'))
      return {
        sku: it.sku.trim(),
        quantity: Number(it.quantity),
        price_fcfa: Number(it.price_fcfa),
        ...(it.product_name ? { product_name: it.product_name } : {}),
        ...(it.real_cost_input.trim() !== '' && Number.isFinite(parsedCost) && parsedCost >= 0
          ? { real_cost_fcfa: parsedCost }
          : {}),
      }
    })

    if (collectPayment && computedRealCostTotal === null) {
      setFeedback({
        type: 'error',
        text: 'Renseignez le coût réel unitaire (prix d’achat) de chaque produit pour calculer le bénéfice réel avant encaissement.',
      })
      return
    }

    setBusy(true)
    const res = await submitOrderAdjustmentAndPayment(
      {
        orderId: order.id,
        orderCode: order.order_code,
        items: cleanedItems,
        totalFcfa: computedSaleTotal > 0 ? computedSaleTotal : order.total_fcfa,
        status: collectPayment && status === 'pending' ? 'paid' : status,
        collectPayment,
        collectedAmountFcfa: effectiveCollected,
        realCostFcfa: computedRealCostTotal ?? 0,
        account,
        boutique,
        receiptRef,
        stockBalances,
      },
      actorEmail,
    )
    setBusy(false)

    if (!res.ok) {
      const msg = res.error || 'Mise à jour de la commande refusée.'
      setFeedback({ type: 'error', text: msg })
      onNotify('error', msg)
      return
    }

    const okMsg = collectPayment
      ? `Commande ${order.order_code} encaissée (bénéfice réel : ${formatFcfa(res.realProfitFcfa ?? 0)}) et stock déduit.`
      : `Commande ${order.order_code} ajustée avec succès.`
    onNotify('success', okMsg)
    await onSaved()
    onClose()
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="mt-3 space-y-3 rounded-xl border border-[#F3D06B] bg-[#FCF9F0]/60 p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-bold text-[#1C1917]">
          Ajuster les articles &amp; séparer coût réel / bénéfice — {order.order_code}
        </h4>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#EAE7DF] bg-white text-stone-500 hover:bg-stone-50"
          aria-label="Fermer"
        >
          <X size={13} />
        </button>
      </div>

      <datalist id={`order-stock-skus-${order.id}`}>
        {stockBalances.map((b) => (
          <option key={`${b.boutique}-${b.sku}`} value={b.sku}>
            {b.product_name} ({b.available} dispo)
          </option>
        ))}
        {catalogProducts.map((p) => (
          <option key={`cat-${p.id}`} value={p.sku}>
            {p.name}
          </option>
        ))}
      </datalist>

      <div className="space-y-2">
        {items.map((it, idx) => {
          const stockMatch = stockBalances.find((b) => norm(b.sku) === norm(it.sku))
          const avail = stockMatch ? Number(stockMatch.available) : null
          return (
            <div
              key={idx}
              className="grid grid-cols-1 gap-2 rounded-lg border border-[#EAE7DF] bg-white p-2.5 sm:grid-cols-12 sm:items-end"
            >
              <div className="sm:col-span-4">
                <label className="mb-1 block text-[10px] font-semibold text-stone-500">
                  SKU / Produit lié au stock
                </label>
                <input
                  list={`order-stock-skus-${order.id}`}
                  value={it.sku}
                  onChange={(e) => handleSkuLink(idx, e.target.value)}
                  placeholder="ex. EL-TV-55"
                  className={`${INPUT_CLS} font-mono`}
                />
                {stockMatch && (
                  <p
                    className={`mt-0.5 font-mono text-[10px] ${
                      avail !== null && avail < it.quantity ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    Stock dispo ({stockMatch.boutique}) : {stockMatch.available}
                  </p>
                )}
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[10px] font-semibold text-stone-500">Qté</label>
                <input
                  type="number"
                  min={0.0001}
                  step="any"
                  value={it.quantity}
                  onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) })}
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[10px] font-semibold text-stone-500">
                  Prix vente unit. (F)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={it.price_fcfa}
                  onChange={(e) => updateItem(idx, { price_fcfa: Number(e.target.value) })}
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
              <div className="sm:col-span-3">
                <label className="mb-1 block text-[10px] font-semibold text-stone-500">
                  Coût réel unit. (F)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={it.real_cost_input}
                  onChange={(e) => updateItem(idx, { real_cost_input: e.target.value })}
                  placeholder="Prix d’achat réel"
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
              <div className="flex justify-end sm:col-span-1">
                <button
                  type="button"
                  disabled={items.length <= 1}
                  onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#EAE7DF] text-stone-500 hover:text-rose-700 disabled:opacity-40"
                  aria-label="Retirer l’article"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          )
        })}
        <button
          type="button"
          onClick={() =>
            setItems((prev) => [...prev, { sku: '', quantity: 1, price_fcfa: 0, real_cost_input: '' }])
          }
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E6D5A3] bg-white px-2.5 text-[11px] font-semibold text-[#8F6518] hover:bg-[#FAF7EE]"
        >
          <Plus size={12} />
          Ajouter un article
        </button>
      </div>

      {/* Explicit real cost vs profit breakdown */}
      <div className="grid grid-cols-1 gap-2 rounded-xl border border-[#E6D5A3] bg-white p-3 sm:grid-cols-3">
        <div>
          <p className="text-[10.5px] text-stone-500">Total vente / CA encaissé</p>
          <p className="font-mono text-sm font-bold text-[#1C1917]">
            {formatFcfa(collectPayment ? effectiveCollected : computedSaleTotal)}
          </p>
        </div>
        <div>
          <p className="text-[10.5px] text-stone-500">Coût réel produits</p>
          <p className="font-mono text-sm font-bold text-stone-700">
            {computedRealCostTotal !== null ? formatFcfa(computedRealCostTotal) : '—'}
          </p>
        </div>
        <div>
          <p className="text-[10.5px] text-stone-500">Bénéfice réel (CA − Coût réel)</p>
          <p
            className={`font-mono text-sm font-bold ${
              realProfit === null
                ? 'text-stone-400'
                : realProfit >= 0
                  ? 'text-emerald-700'
                  : 'text-rose-700'
            }`}
          >
            {realProfit !== null ? formatFcfa(realProfit) : '—'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="mb-1 block text-[10px] font-semibold text-stone-500">
            Nouveau statut
          </label>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={INPUT_CLS}>
            <option value="pending">En attente</option>
            <option value="partial_paid">Paiement partiel</option>
            <option value="paid">Payée</option>
            <option value="confirmed">Confirmée</option>
            <option value="completed">Terminée</option>
            <option value="cancelled">Annulée</option>
            <option value="refunded">Remboursée</option>
          </select>
        </div>
        <label className="flex items-center gap-2 self-end rounded-lg border border-[#E6D5A3] bg-white px-3 py-2 text-xs font-semibold text-[#1C1917]">
          <input
            type="checkbox"
            checked={collectPayment}
            onChange={(e) => {
              setCollectPayment(e.target.checked)
              if (e.target.checked && !collectedAmount) {
                setCollectedAmount(String(computedSaleTotal))
              }
            }}
          />
          Encaisser + déduire le stock
        </label>
        {collectPayment && (
          <>
            <div>
              <label className="mb-1 block text-[10px] font-semibold text-stone-500">
                Montant encaissé (FCFA)
              </label>
              <input
                type="number"
                min={1}
                step="any"
                value={collectedAmount}
                onChange={(e) => setCollectedAmount(e.target.value)}
                placeholder={String(computedSaleTotal)}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-semibold text-stone-500">
                Compte d’encaissement
              </label>
              <select
                value={account}
                onChange={(e) => setAccount(e.target.value as 'cash' | 'mobile_money' | 'bank')}
                className={INPUT_CLS}
              >
                <option value="cash">Caisse</option>
                <option value="mobile_money">Mobile Money</option>
                <option value="bank">Banque</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-semibold text-stone-500">
                Boutique source stock
              </label>
              <select
                value={boutique}
                onChange={(e) => setBoutique(e.target.value as FinanceBoutique)}
                className={INPUT_CLS}
              >
                <option value="Électronique">Électronique</option>
                <option value="Informatique">Informatique</option>
                <option value="Électrotechnique">Électrotechnique</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-semibold text-stone-500">
                Référence reçu
              </label>
              <input
                value={receiptRef}
                onChange={(e) => setReceiptRef(e.target.value)}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
          </>
        )}
      </div>

      {feedback && (
        <p
          role="status"
          className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
          ) : (
            <AlertCircle size={14} className="mt-0.5 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-9 items-center rounded-lg bg-[#C89B2B] px-4 text-xs font-semibold text-white hover:bg-[#B28722] disabled:opacity-60"
        >
          {busy
            ? 'Validation…'
            : collectPayment
              ? 'Enregistrer encaissement & sortie stock'
              : 'Enregistrer l’ajustement'}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-9 items-center rounded-lg border border-[#EAE7DF] bg-white px-4 text-xs font-semibold text-stone-600 hover:bg-stone-50"
        >
          Annuler
        </button>
      </div>
    </form>
  )
}
