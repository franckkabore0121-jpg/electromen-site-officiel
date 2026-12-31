import { AlertTriangle, ExternalLink, Plus, RefreshCw, ShieldAlert, Wallet } from 'lucide-react'
import { useState } from 'react'
import { formatDateTime } from './config'
import { submitSale, submitTreasuryEntry } from './dataService'
import type {
  FinanceBoutique,
  FinanceOperation,
  StockBalanceRow,
  TreasuryAccount,
  TreasuryCategory,
  TreasuryOverviewResponse,
} from './types'
const ACCOUNT_LABELS: Record<TreasuryAccount, string> = {
  cash: 'Caisse',
  mobile_money: 'Mobile Money',
  bank: 'Banque',
}
const CATEGORY_LABELS: Record<TreasuryCategory, string> = {
  sale_revenue: 'Encaissement vente (CA)',
  expense: 'Dépense',
  capital_in: 'Apport capital',
  dividend_payout: 'Versement dividende',
  refund: 'Remboursement',
  internal_transfer: 'Transfert interne (exclu CA/dép.)',
  other: 'Autre',
}
function fmtExactFcfa(value: string | number | null | undefined): string {
  const num = Number(value ?? 0)
  if (!Number.isFinite(num)) return `${String(value ?? '0')} FCFA`
  return `${num.toLocaleString('fr-FR', { maximumFractionDigits: 4 })} FCFA`
}
interface TreasuryPanelProps {
  overview: TreasuryOverviewResponse | null
  operations: FinanceOperation[]
  stockBalances?: StockBalanceRow[]
  sessionToken: string | null
  canManage: boolean
  onRefresh: () => Promise<void>
  onNotify: (type: 'success' | 'error', text: string) => void
}
export default function TreasuryPanel({
  overview,
  operations,
  stockBalances = [],
  sessionToken,
  canManage,
  onRefresh,
  onNotify,
}: TreasuryPanelProps) {
  const [account, setAccount] = useState<TreasuryAccount>('cash')
  const [destinationAccount, setDestinationAccount] = useState<TreasuryAccount>('mobile_money')
  const [category, setCategory] = useState<TreasuryCategory>('expense')
  const [direction, setDirection] = useState<'inflow' | 'outflow'>('outflow')
  const [boutique, setBoutique] = useState<'' | FinanceBoutique>('')
  const [operationId, setOperationId] = useState('')
  const [amount, setAmount] = useState('')
  const [label, setLabel] = useState('')
  const [receiptRef, setReceiptRef] = useState('')
  const [receiptUrl, setReceiptUrl] = useState('')
  const [idempotencyKey, setIdempotencyKey] = useState('')
  const [reason, setReason] = useState('')
  const [accountFilter, setAccountFilter] = useState<'all' | TreasuryAccount>('all')
  const [busy, setBusy] = useState(false)
  const [saleBoutique, setSaleBoutique] = useState<FinanceBoutique>('Électronique')
  const [saleSku, setSaleSku] = useState('')
  const [saleProduit, setSaleProduit] = useState('')
  const [saleQty, setSaleQty] = useState('')
  const [saleAmount, setSaleAmount] = useState('')
  const [saleAccount, setSaleAccount] = useState<'caisse' | 'mobile_money' | 'banque'>('caisse')
  const [saleRef, setSaleRef] = useState('')
  const [saleBusy, setSaleBusy] = useState(false)
  const matchedSaleBalance = stockBalances.find(
    (b) =>
      b.boutique === saleBoutique &&
      saleSku.trim().length > 0 &&
      b.sku.trim().toLowerCase() === saleSku.trim().toLowerCase(),
  )
  const handleSaleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const qty = Number(saleQty.replace(',', '.'))
    const montant = Number(saleAmount.replace(',', '.'))
    if (!saleSku.trim() || !saleProduit.trim() || !saleRef.trim()) {
      onNotify('error', 'SKU, produit et référence client/reçu sont obligatoires.')
      return
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      onNotify('error', 'Quantité invalide (doit être > 0).')
      return
    }
    if (!Number.isFinite(montant) || montant <= 0) {
      onNotify('error', 'Montant invalide (doit être > 0).')
      return
    }
    if (matchedSaleBalance) {
      const available = Number(matchedSaleBalance.available)
      if (Number.isFinite(available) && qty > available) {
        onNotify(
          'error',
          `Stock insuffisant pour ${matchedSaleBalance.sku} (${saleBoutique}) : disponible ${available.toLocaleString('fr-FR', { maximumFractionDigits: 4 })}, demandé ${qty.toLocaleString('fr-FR', { maximumFractionDigits: 4 })}.`,
        )
        return
      }
    }
    setSaleBusy(true)
    const res = await submitSale(
      {
        boutique: saleBoutique,
        sku: saleSku.trim(),
        produit: saleProduit.trim(),
        quantite: qty,
        montant,
        compte: saleAccount,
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
    onNotify('success', 'Vente enregistrée, stock décrémenté et CA crédité en trésorerie.')
    setSaleSku('')
    setSaleProduit('')
    setSaleQty('')
    setSaleAmount('')
    setSaleRef('')
    await onRefresh()
  }
  const entries = (overview?.entries ?? []).filter(
    (e) => accountFilter === 'all' || e.account === accountFilter,
  )
  const balances = overview?.balances
  const missingTables = overview?.missingTables ?? []
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const res = await submitTreasuryEntry(
      {
        account,
        entry_category: category,
        direction:
          category === 'sale_revenue' || category === 'capital_in'
            ? 'inflow'
            : category === 'expense' || category === 'dividend_payout' || category === 'refund'
              ? 'outflow'
              : direction,
        destination_account: category === 'internal_transfer' ? destinationAccount : undefined,
        boutique: boutique || undefined,
        operation_id: operationId || undefined,
        amount_fcfa: amount,
        label,
        receipt_reference: receiptRef.trim() || undefined,
        receipt_url: receiptUrl.trim() || undefined,
        idempotency_key: idempotencyKey.trim() || undefined,
        reason,
      },
      sessionToken,
    )
    setBusy(false)
    if (!res.ok) {
      onNotify('error', res.error || 'Écriture trésorerie refusée.')
      return
    }
    onNotify(
      'success',
      res.idempotentReplay
        ? 'Écriture déjà enregistrée (idempotence respectée).'
        : category === 'internal_transfer'
          ? 'Transfert interne enregistré (exclu des CA et dépenses).'
          : 'Mouvement de trésorerie enregistré et audité.',
    )
    setAmount('')
    setLabel('')
    setReceiptRef('')
    setReceiptUrl('')
    setIdempotencyKey('')
    setReason('')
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
              <p className="font-semibold text-[#1C1917]">Module Trésorerie &amp; Dépenses indisponible</p>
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
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {[
          { label: 'Caisse', value: fmtExactFcfa(balances?.cash), tone: 'text-[#1C1917]' },
          { label: 'Mobile Money', value: fmtExactFcfa(balances?.mobile_money), tone: 'text-[#1C1917]' },
          { label: 'Banque', value: fmtExactFcfa(balances?.bank), tone: 'text-[#1C1917]' },
          { label: 'Liquidités totales', value: fmtExactFcfa(balances?.total_liquidity), tone: 'text-[#8F6518]' },
          { label: 'CA (hors transferts)', value: fmtExactFcfa(balances?.revenue_excl_transfers), tone: 'text-emerald-700' },
          { label: 'Dépenses (hors transf.)', value: fmtExactFcfa(balances?.expenses_excl_transfers), tone: 'text-rose-700' },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-2xl border border-[#F3D06B] bg-white p-4">
            <p className="text-[11px] font-medium text-stone-500">{kpi.label}</p>
            <p className={`mt-1 font-mono text-[15px] font-bold tabular-nums ${kpi.tone}`}>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>
      {canManage && (
        <form
          onSubmit={(e) => void handleSaleSubmit(e)}
          className="rounded-2xl border border-[#F3D06B] bg-white p-5"
        >
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
            <Plus size={15} className="text-[#C89B2B]" />
            Enregistrer une vente (sortie de stock contrôlée + CA hors transferts)
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select
              value={saleBoutique}
              onChange={(e) => setSaleBoutique(e.target.value as FinanceBoutique)}
              className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs font-medium outline-none focus:border-[#D4AF37]"
            >
              <option value="Électronique">Électronique</option>
              <option value="Informatique">Informatique</option>
              <option value="Électrotechnique">Électrotechnique</option>
            </select>
            <input
              required
              value={saleSku}
              onChange={(e) => setSaleSku(e.target.value)}
              placeholder="SKU / référence"
              className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 font-mono text-xs outline-none focus:border-[#D4AF37] focus:bg-white"
            />
            <input
              required
              value={saleProduit}
              onChange={(e) => setSaleProduit(e.target.value)}
              placeholder="Nom du produit"
              className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37] focus:bg-white"
            />
            <input
              required
              type="number"
              min={0.0001}
              step="any"
              value={saleQty}
              onChange={(e) => setSaleQty(e.target.value)}
              placeholder="Quantité (> 0)"
              className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 font-mono text-xs outline-none focus:border-[#D4AF37] focus:bg-white"
            />
            <input
              required
              type="number"
              min={1}
              step="any"
              value={saleAmount}
              onChange={(e) => setSaleAmount(e.target.value)}
              placeholder="Montant (FCFA)"
              className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 font-mono text-xs outline-none focus:border-[#D4AF37] focus:bg-white"
            />
            <select
              value={saleAccount}
              onChange={(e) => setSaleAccount(e.target.value as 'caisse' | 'mobile_money' | 'banque')}
              className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs font-medium outline-none focus:border-[#D4AF37]"
            >
              <option value="caisse">Compte : Caisse</option>
              <option value="mobile_money">Compte : Mobile Money</option>
              <option value="banque">Compte : Banque</option>
            </select>
            <input
              required
              value={saleRef}
              onChange={(e) => setSaleRef(e.target.value)}
              placeholder="Référence client / reçu"
              className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37] focus:bg-white sm:col-span-2"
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
                {Number(matchedSaleBalance.available).toLocaleString('fr-FR', { maximumFractionDigits: 4 })}
              </span>
            </p>
          )}
          <button
            type="submit"
            disabled={saleBusy}
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#C89B2B] px-4 text-xs font-semibold text-white transition hover:bg-[#B28722] disabled:opacity-60"
          >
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
            Nouveau mouvement de trésorerie / dépense / transfert interne
          </h3>
          <p className="mt-1 text-[11px] text-stone-500">
            Les transferts internes entre Caisse, Mobile Money et Banque sont appariés et strictement exclus des totaux CA et Dépenses.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as TreasuryCategory)}
              className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs font-medium outline-none focus:border-[#D4AF37]"
            >
              {(Object.keys(CATEGORY_LABELS) as TreasuryCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
            <select
              value={account}
              onChange={(e) => setAccount(e.target.value as TreasuryAccount)}
              className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs font-medium outline-none focus:border-[#D4AF37]"
            >
              <option value="cash">Compte source : Caisse</option>
              <option value="mobile_money">Compte source : Mobile Money</option>
              <option value="bank">Compte source : Banque</option>
            </select>
            {category === 'internal_transfer' ? (
              <select
                value={destinationAccount}
                onChange={(e) => setDestinationAccount(e.target.value as TreasuryAccount)}
                className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs font-medium outline-none focus:border-[#D4AF37]"
              >
                <option value="cash">Vers : Caisse</option>
                <option value="mobile_money">Vers : Mobile Money</option>
                <option value="bank">Vers : Banque</option>
              </select>
            ) : category === 'other' ? (
              <select
                value={direction}
                onChange={(e) => setDirection(e.target.value as 'inflow' | 'outflow')}
                className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs font-medium outline-none focus:border-[#D4AF37]"
              >
                <option value="inflow">Entrée</option>
                <option value="outflow">Sortie</option>
              </select>
            ) : (
              <select
                value={boutique}
                onChange={(e) => setBoutique(e.target.value as '' | FinanceBoutique)}
                className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs font-medium outline-none focus:border-[#D4AF37]"
              >
                <option value="">Boutique (optionnel)</option>
                <option value="Électronique">Électronique</option>
                <option value="Informatique">Informatique</option>
                <option value="Électrotechnique">Électrotechnique</option>
              </select>
            )}
            <input
              required
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Montant exact (FCFA)"
              className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 font-mono text-xs outline-none focus:border-[#D4AF37] focus:bg-white"
            />
            <input
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Libellé"
              className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37] focus:bg-white"
            />
            <input
              value={receiptRef}
              onChange={(e) => setReceiptRef(e.target.value)}
              placeholder="Réf. justificatif / reçu (opt.)"
              className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37] focus:bg-white"
            />
            <input
              type="url"
              value={receiptUrl}
              onChange={(e) => setReceiptUrl(e.target.value)}
              placeholder="URL justificatif https://… (opt.)"
              className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37] focus:bg-white"
            />
            <select
              value={operationId}
              onChange={(e) => setOperationId(e.target.value)}
              className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
            >
              <option value="">Opération liée (optionnel)</option>
              {operations.map((op) => (
                <option key={op.id} value={op.id}>
                  {op.code} — {op.title}
                </option>
              ))}
            </select>
            <input
              value={idempotencyKey}
              onChange={(e) => setIdempotencyKey(e.target.value)}
              placeholder="Clé idempotence unique (opt.)"
              className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 font-mono text-xs outline-none focus:border-[#D4AF37] focus:bg-white"
            />
            <input
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Motif justificatif obligatoire"
              className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37] focus:bg-white sm:col-span-2 lg:col-span-3"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#C89B2B] px-4 text-xs font-semibold text-white transition hover:bg-[#B28722] disabled:opacity-60"
          >
            Enregistrer
          </button>
        </form>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'cash', 'mobile_money', 'bank'] as const).map((acct) => (
            <button
              key={acct}
              type="button"
              onClick={() => setAccountFilter(acct)}
              className={`h-8 rounded-lg border px-3 text-xs font-semibold transition ${
                accountFilter === acct
                  ? 'border-[#C89B2B] bg-[#C89B2B] text-white'
                  : 'border-[#F3D06B] bg-white text-stone-600 hover:bg-stone-50'
              }`}
            >
              {acct === 'all' ? 'Tous les comptes' : ACCOUNT_LABELS[acct]}
            </button>
          ))}
        </div>
        <span className="font-mono text-[11px] text-stone-500">
          Volume transferts internes : {fmtExactFcfa(balances?.internal_transfers_volume)}
        </span>
      </div>
      <section className="overflow-hidden rounded-2xl border border-[#F3D06B] bg-white">
        <div className="border-b border-[#F0EDE6] px-5 py-3">
          <h3 className="flex items-center gap-2 text-xs font-bold text-[#1C1917]">
            <Wallet size={14} className="text-[#C89B2B]" />
            Journal de trésorerie ({entries.length})
          </h3>
        </div>
        {entries.length === 0 ? (
          <p className="px-6 py-10 text-center text-xs text-stone-500">
            Aucun mouvement de trésorerie enregistré.
          </p>
        ) : (
          <ul className="divide-y divide-[#F0EDE6] text-xs">
            {entries.map((entry) => {
              const isTransfer = entry.is_internal_transfer
              const isIn = entry.direction === 'inflow'
              return (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                          isTransfer
                            ? 'border-stone-200 bg-stone-50 text-stone-700'
                            : isIn
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-rose-200 bg-rose-50 text-rose-800'
                        }`}
                      >
                        {ACCOUNT_LABELS[entry.account as TreasuryAccount] ?? entry.account}
                        {isTransfer ? ' · Transfert interne' : ''}
                      </span>
                      <span className="font-semibold text-[#1C1917]">{entry.label}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-stone-600">
                      {CATEGORY_LABELS[entry.entry_category as TreasuryCategory] ?? entry.entry_category} · Motif : {entry.reason} · par {entry.created_by}
                    </p>
                    {(entry.receipt_reference || entry.receipt_url) && (
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px]">
                        {entry.receipt_reference && (
                          <span className="font-mono text-stone-500">
                            Justificatif : {entry.receipt_reference}
                          </span>
                        )}
                        {entry.receipt_url && (
                          <a
                            href={entry.receipt_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#8F6518] hover:underline"
                          >
                            <ExternalLink size={11} />
                            Voir le justificatif
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={`font-mono font-bold tabular-nums ${
                        isTransfer
                          ? 'text-stone-600'
                          : isIn
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                      }`}
                    >
                      {isIn ? '+' : '-'}
                      {fmtExactFcfa(entry.amount_fcfa)}
                    </p>
                    <p className="font-mono text-[10px] text-stone-500">
                      {formatDateTime(entry.created_at)}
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