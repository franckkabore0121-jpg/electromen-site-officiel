import { AlertTriangle, Boxes, Plus, RefreshCw, ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import { formatDateTime } from './config'
import { submitSale, submitStockMovement } from './dataService'
import type { FinanceBoutique, StockMovementType, StocksOverviewResponse } from './types'
const BOUTIQUES: readonly FinanceBoutique[] = [
  'Électronique',
  'Informatique',
  'Électrotechnique',
]
const MOVEMENT_META: Record<StockMovementType, { label: string; badge: string }> = {
  in: { label: 'Entrée', badge: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  out: { label: 'Sortie', badge: 'border-sky-200 bg-sky-50 text-sky-800' },
  reservation: { label: 'Réservation', badge: 'border-amber-200 bg-amber-50 text-amber-800' },
  return: { label: 'Retour', badge: 'border-stone-200 bg-stone-50 text-stone-700' },
  damaged: { label: 'Endommagé', badge: 'border-rose-200 bg-rose-50 text-rose-800' },
}
function fmtQty(value: string | number | null | undefined): string {
  const num = Number(value ?? 0)
  if (!Number.isFinite(num)) return String(value ?? '0')
  return num.toLocaleString('fr-FR', { maximumFractionDigits: 4 })
}
interface StocksPanelProps {
  overview: StocksOverviewResponse | null
  sessionToken: string | null
  canManage: boolean
  onRefresh: () => Promise<void>
  onNotify: (type: 'success' | 'error', text: string) => void
}
export default function StocksPanel({
  overview,
  sessionToken,
  canManage,
  onRefresh,
  onNotify,
}: StocksPanelProps) {
  const [boutique, setBoutique] = useState<FinanceBoutique>('Électronique')
  const [sku, setSku] = useState('')
  const [productName, setProductName] = useState('')
  const [movementType, setMovementType] = useState<StockMovementType>('in')
  const [quantity, setQuantity] = useState('')
  const [reference, setReference] = useState('')
  const [reason, setReason] = useState('')
  const [filterBoutique, setFilterBoutique] = useState<'all' | FinanceBoutique>('all')
  const [busy, setBusy] = useState(false)
  const movements = (overview?.movements ?? []).filter(
    (m) => filterBoutique === 'all' || m.boutique === filterBoutique,
  )
  const balances = (overview?.balances ?? []).filter(
    (b) => filterBoutique === 'all' || b.boutique === filterBoutique,
  )
  const rupturesCount = balances.filter((b) => Number(b.available) <= 0).length
  const totals = overview?.totals
  const missingTables = overview?.missingTables ?? []
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const res = await submitStockMovement(
      {
        boutique,
        sku,
        product_name: productName,
        movement_type: movementType,
        quantity,
        reference: reference.trim() || null,
        reason,
      },
      sessionToken,
    )
    setBusy(false)
    if (!res.ok) {
      onNotify('error', res.error || 'Mouvement de stock refusé.')
      return
    }
    onNotify('success', `Mouvement « ${MOVEMENT_META[movementType].label} » enregistré et audité.`)
    setSku('')
    setProductName('')
    setQuantity('')
    setReference('')
    setReason('')
    await onRefresh()
  }
  const [saleBoutique, setSaleBoutique] = useState<FinanceBoutique>('Électronique')
  const [saleSku, setSaleSku] = useState('')
  const [saleProductName, setSaleProductName] = useState('')
  const [saleQuantity, setSaleQuantity] = useState('')
  const [saleMode, setSaleMode] = useState<'caisse' | 'mobile_money' | 'banque'>('caisse')
  const [saleRef, setSaleRef] = useState('')
  const [saleMontant, setSaleMontant] = useState('')
  const [saleBusy, setSaleBusy] = useState(false)
  const matchedSaleBalance = (overview?.balances ?? []).find(
    (b) =>
      b.boutique === saleBoutique &&
      saleSku.trim().length > 0 &&
      b.sku.trim().toLowerCase() === saleSku.trim().toLowerCase(),
  )
  const handleSubmitSale = async (e: React.FormEvent) => {
    e.preventDefault()
    const qty = Number(saleQuantity.replace(',', '.'))
    const montant = Number(saleMontant.replace(',', '.'))
    if (!saleSku.trim() || !saleProductName.trim() || !saleRef.trim()) {
      onNotify('error', 'SKU, produit et référence client/reçu sont obligatoires.')
      return
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      onNotify('error', 'Quantité invalide (doit être strictement positive).')
      return
    }
    if (!Number.isFinite(montant) || montant <= 0) {
      onNotify('error', 'Montant invalide (doit être strictement positif).')
      return
    }
    if (matchedSaleBalance) {
      const available = Number(matchedSaleBalance.available)
      if (Number.isFinite(available) && qty > available) {
        onNotify(
          'error',
          `Stock insuffisant pour ${matchedSaleBalance.sku} (${saleBoutique}) : disponible ${fmtQty(available)}, demandé ${fmtQty(qty)}.`,
        )
        return
      }
    }
    setSaleBusy(true)
    const res = await submitSale(
      {
        boutique: saleBoutique,
        sku: saleSku.trim(),
        produit: saleProductName.trim(),
        quantite: qty,
        montant,
        compte: saleMode,
        reference: saleRef.trim(),
        mode: 'sale',
      },
      sessionToken,
    )
    setSaleBusy(false)
    if (!res.ok) {
      onNotify('error', res.error || 'Vente refusée.')
      return
    }
    onNotify('success', 'Vente enregistrée, stock décrémenté et trésorerie mise à jour.')
    setSaleSku('')
    setSaleProductName('')
    setSaleQuantity('')
    setSaleRef('')
    setSaleMontant('')
    await onRefresh()
  }
  return (
    <div className="space-y-5">
      {overview?.error && (
        <div
          role="alert"
          className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#F3D06B] bg-white px-4 py-3 text-xs text-stone-700"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold text-[#1C1917]">Module Stocks indisponible</p>
              <p className="mt-0.5 text-stone-600">{overview.error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#F3D06B] bg-white px-3 text-[11px] font-semibold text-[#8F6518] hover:border-[#C89B2B] hover:bg-[#FAF7EE]"
          >
            <RefreshCw size={12} />
            Réessayer
          </button>
        </div>
      )}
      {missingTables.length > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#F3D06B] bg-white px-4 py-3 text-xs text-stone-700"
        >
          <div>
            <div className="flex items-center gap-2 font-semibold text-[#1C1917]">
              <ShieldAlert size={15} className="shrink-0 text-rose-600" />
              <span>Table manquante (PGRST205 — aucune donnée fictive)</span>
            </div>
            <ul className="mt-1.5 space-y-0.5 font-mono text-[11px] text-stone-600">
              {missingTables.map((m) => (
                <li key={m.table}>
                  public.{m.table} · {m.code} — {m.message}
                </li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#F3D06B] bg-white px-3 text-[11px] font-semibold text-[#8F6518] hover:border-[#C89B2B] hover:bg-[#FAF7EE]"
          >
            <RefreshCw size={12} />
            Réessayer
          </button>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
        {[
          { label: 'Entrées', value: fmtQty(totals?.total_in), tone: 'text-emerald-700' },
          { label: 'Sorties', value: fmtQty(totals?.total_out), tone: 'text-sky-700' },
          { label: 'Réservations', value: fmtQty(totals?.total_reserved), tone: 'text-amber-700' },
          { label: 'Retours', value: fmtQty(totals?.total_returned), tone: 'text-stone-700' },
          { label: 'Pertes / Endom.', value: fmtQty(totals?.total_damaged), tone: 'text-rose-700' },
          { label: 'Net disponible', value: fmtQty(totals?.net_available), tone: 'text-[#8F6518]' },
          {
            label: 'Ruptures',
            value: String(rupturesCount),
            tone: rupturesCount > 0 ? 'text-rose-700' : 'text-emerald-700',
          },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-2xl border border-[#F3D06B] bg-white p-4">
            <p className="text-[11px] font-medium text-stone-500">{kpi.label}</p>
            <p className={`mt-1 font-mono text-xl font-bold tabular-nums ${kpi.tone}`}>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>
      {canManage && (
        <form
          onSubmit={(e) => void handleSubmitSale(e)}
          className="rounded-2xl border border-[#F3D06B] bg-white p-5"
        >
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
            <Plus size={15} className="text-[#C89B2B]" />
            Enregistrer une vente (sortie de stock contrôlée + CA)
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select
              value={saleBoutique}
              onChange={(e) => setSaleBoutique(e.target.value as FinanceBoutique)}
              className="h-10 rounded-lg border border-[#F3D06B] bg-white px-3 text-xs"
            >
              {BOUTIQUES.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
            <input
              required
              value={saleSku}
              onChange={(e) => setSaleSku(e.target.value)}
              placeholder="SKU / référence"
              className="h-10 rounded-lg border border-[#F3D06B] bg-white px-3 text-xs"
            />
            <input
              required
              value={saleProductName}
              onChange={(e) => setSaleProductName(e.target.value)}
              placeholder="Produit"
              className="h-10 rounded-lg border border-[#F3D06B] bg-white px-3 text-xs"
            />
            <input
              required
              type="number"
              min={0.0001}
              step="any"
              value={saleQuantity}
              onChange={(e) => setSaleQuantity(e.target.value)}
              placeholder="Quantité (> 0)"
              className="h-10 rounded-lg border border-[#F3D06B] bg-white px-3 text-xs"
            />
            <input
              required
              type="number"
              min={1}
              step="any"
              value={saleMontant}
              onChange={(e) => setSaleMontant(e.target.value)}
              placeholder="Montant (FCFA)"
              className="h-10 rounded-lg border border-[#F3D06B] bg-white px-3 text-xs"
            />
            <select
              value={saleMode}
              onChange={(e) => setSaleMode(e.target.value as 'caisse' | 'mobile_money' | 'banque')}
              className="h-10 rounded-lg border border-[#F3D06B] bg-white px-3 text-xs"
            >
              <option value="caisse">Caisse</option>
              <option value="mobile_money">Mobile Money</option>
              <option value="banque">Banque</option>
            </select>
            <input
              required
              value={saleRef}
              onChange={(e) => setSaleRef(e.target.value)}
              placeholder="Référence client / reçu"
              className="h-10 rounded-lg border border-[#F3D06B] bg-white px-3 text-xs sm:col-span-2"
            />
          </div>
          {matchedSaleBalance && (
            <p
              className={`mt-2 text-[11px] font-medium ${
                Number(matchedSaleBalance.available) <= 0 ? 'text-rose-700' : 'text-stone-600'
              }`}
            >
              Stock disponible pour {matchedSaleBalance.sku} ({saleBoutique}) :{' '}
              <span className="font-mono font-bold tabular-nums">
                {fmtQty(matchedSaleBalance.available)}
              </span>
            </p>
          )}
          <button
            type="submit"
            disabled={saleBusy}
            className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#C89B2B] px-3.5 text-[11px] font-semibold text-white hover:bg-[#B28722] disabled:opacity-60"
          >
            <Boxes size={14} />
            Enregistrer la vente
          </button>
        </form>
      )}
      {canManage && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="rounded-2xl border border-[#F3D06B] bg-white p-5"
        >
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
            <Plus size={15} className="text-[#C89B2B]" />
            Enregistrer un mouvement de stock (historique justifié sans suppression)
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select
              value={boutique}
              onChange={(e) => setBoutique(e.target.value as FinanceBoutique)}
              className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs font-medium outline-none focus:border-[#D4AF37]"
            >
              {BOUTIQUES.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
            <select
              value={movementType}
              onChange={(e) => setMovementType(e.target.value as StockMovementType)}
              className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs font-medium outline-none focus:border-[#D4AF37]"
            >
              <option value="in">Entrée</option>
              <option value="out">Sortie</option>
              <option value="reservation">Réservation</option>
              <option value="return">Retour</option>
              <option value="damaged">Endommagé / Perte</option>
            </select>
            <input
              required
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              placeholder="SKU / Référence"
              className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 font-mono text-xs outline-none focus:border-[#D4AF37] focus:bg-white"
            />
            <input
              required
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              placeholder="Nom du produit"
              className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37] focus:bg-white"
            />
            <input
              required
              inputMode="decimal"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="Quantité (> 0)"
              className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 font-mono text-xs outline-none focus:border-[#D4AF37] focus:bg-white"
            />
            <input
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="N° bon / commande (opt.)"
              className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37] focus:bg-white"
            />
            <input
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Motif justificatif obligatoire"
              className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37] focus:bg-white sm:col-span-2"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#C89B2B] px-4 text-xs font-semibold text-white transition hover:bg-[#B28722] disabled:opacity-60"
          >
            Valider le mouvement
          </button>
        </form>
      )}
      <div className="flex flex-wrap gap-1.5">
        {(['all', ...BOUTIQUES] as const).map((b) => (
          <button
            key={b}
            type="button"
            onClick={() => setFilterBoutique(b)}
            className={`h-8 rounded-lg border px-3 text-xs font-semibold transition ${
              filterBoutique === b
                ? 'border-[#C89B2B] bg-[#C89B2B] text-white'
                : 'border-[#F3D06B] bg-white text-stone-600 hover:bg-stone-50'
            }`}
          >
            {b === 'all' ? 'Toutes les boutiques' : b}
          </button>
        ))}
      </div>
      <section className="overflow-hidden rounded-2xl border border-[#F3D06B] bg-white">
        <div className="border-b border-[#F0EDE6] px-5 py-3">
          <h3 className="flex items-center gap-2 text-xs font-bold text-[#1C1917]">
            <Boxes size={14} className="text-[#C89B2B]" />
            Soldes par référence
          </h3>
        </div>
        {balances.length === 0 ? (
          <p className="px-6 py-10 text-center text-xs text-stone-500">
            Aucun solde de stock enregistré pour ce périmètre.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-xs">
              <thead className="border-b border-[#F0EDE6] bg-[#FCFCFB] text-[10.5px] uppercase tracking-[0.06em] text-stone-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Produit / SKU</th>
                  <th className="px-4 py-3 font-semibold">Boutique</th>
                  <th className="px-4 py-3 text-right font-semibold">Entrées</th>
                  <th className="px-4 py-3 text-right font-semibold">Sorties</th>
                  <th className="px-4 py-3 text-right font-semibold">Réservés</th>
                  <th className="px-4 py-3 text-right font-semibold">Retours</th>
                  <th className="px-4 py-3 text-right font-semibold">Endom.</th>
                  <th className="px-4 py-3 text-right font-semibold">Disponible</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6]">
                {balances.map((b) => (
                  <tr key={`${b.boutique}-${b.sku}`} className="hover:bg-[#FCFCFB]">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#1C1917]">{b.product_name}</p>
                      <p className="font-mono text-[10.5px] text-stone-500">{b.sku}</p>
                    </td>
                    <td className="px-4 py-3 text-stone-600">{b.boutique}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                      {fmtQty(b.qty_in)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-sky-700">
                      {fmtQty(b.qty_out)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-amber-700">
                      {fmtQty(b.qty_reserved)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-stone-600">
                      {fmtQty(b.qty_returned)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-rose-700">
                      {fmtQty(b.qty_damaged)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#8F6518]">
                      <span>{fmtQty(b.available)}</span>
                      {Number(b.available) <= 0 && (
                        <span className="ml-1.5 inline-flex rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-rose-700">
                          Rupture
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="overflow-hidden rounded-2xl border border-[#F3D06B] bg-white">
        <div className="border-b border-[#F0EDE6] px-5 py-3">
          <h3 className="text-xs font-bold text-[#1C1917]">
            Historique justifié des mouvements ({movements.length})
          </h3>
        </div>
        {movements.length === 0 ? (
          <p className="px-6 py-10 text-center text-xs text-stone-500">
            Aucun mouvement de stock enregistré.
          </p>
        ) : (
          <ul className="divide-y divide-[#F0EDE6] text-xs">
            {movements.map((m) => {
              const meta =
                MOVEMENT_META[m.movement_type as StockMovementType] ?? MOVEMENT_META.in
              return (
                <li
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-5 py-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${meta.badge}`}
                      >
                        {meta.label}
                      </span>
                      <span className="font-semibold text-[#1C1917]">{m.product_name}</span>
                      <span className="font-mono text-[10.5px] text-stone-500">
                        [{m.sku}] · {m.boutique}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-stone-600">
                      Motif : {m.reason}
                      {m.reference ? ` · Réf: ${m.reference}` : ''} · par {m.created_by}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono font-bold tabular-nums text-[#1C1917]">
                      {fmtQty(m.quantity)}
                    </p>
                    <p className="font-mono text-[10px] text-stone-500">
                      {formatDateTime(m.created_at)}
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}