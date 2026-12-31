import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShoppingCart,
  Wallet,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { formatDateTime } from './config'
import { submitSale, submitTreasuryEntry } from './dataService'
import type {
  FinanceBoutique,
  FinanceOperation,
  FinancePayment,
  GestionInvestmentRecord,
  GestionInvestorAccount,
  GestionPaymentRecord,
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

type OpenTreasuryForm = 'none' | 'sale' | 'entry'

const INPUT_CLASS =
  'h-10 w-full rounded-xl border border-[#E6D5A3] bg-[#FCFCFB] px-3 text-xs text-[#1C1917] outline-none transition placeholder:text-stone-400 focus:border-[#C89B2B] focus:bg-white'
const LABEL_CLASS = 'mb-1 block text-[11px] font-semibold text-stone-600'

function fmtExactFcfa(value: string | number | null | undefined): string {
  const num = Number(value ?? 0)
  if (!Number.isFinite(num)) return `${String(value ?? '0')} FCFA`
  return `${num.toLocaleString('fr-FR', { maximumFractionDigits: 4 })} FCFA`
}

interface TreasuryPanelProps {
  overview: TreasuryOverviewResponse | null
  operations: FinanceOperation[]
  stockBalances?: StockBalanceRow[]
  investments?: GestionInvestmentRecord[]
  investors?: GestionInvestorAccount[]
  payments?: GestionPaymentRecord[]
  financePayments?: FinancePayment[]
  canViewInvestments?: boolean
  canViewInvestors?: boolean
  canManageDividends?: boolean
  sessionToken: string | null
  actorEmail?: string
  canManage: boolean
  onRefresh: () => Promise<void>
  onNotify: (type: 'success' | 'error', text: string) => void
}

export default function TreasuryPanel({
  overview,
  operations,
  stockBalances = [],
  investments = [],
  investors = [],
  payments = [],
  financePayments = [],
  canViewInvestments = false,
  canViewInvestors = false,
  canManageDividends = false,
  sessionToken,
  actorEmail = 'gestion-web@electromen',
  canManage,
  onRefresh,
  onNotify,
}: TreasuryPanelProps) {
  // All forms CLOSED by default
  const [openForm, setOpenForm] = useState<OpenTreasuryForm>('none')

  // Treasury entry state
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
  const [busy, setBusy] = useState(false)
  const [entryFeedback, setEntryFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Sale state
  const [saleBoutique, setSaleBoutique] = useState<FinanceBoutique>('Électronique')
  const [saleSku, setSaleSku] = useState('')
  const [saleProduit, setSaleProduit] = useState('')
  const [saleQty, setSaleQty] = useState('')
  const [saleUnitPrice, setSaleUnitPrice] = useState('')
  const [saleAmount, setSaleAmount] = useState('')
  const [saleAccount, setSaleAccount] = useState<'caisse' | 'mobile_money' | 'banque'>('caisse')
  const [saleRef, setSaleRef] = useState('')
  const [saleBusy, setSaleBusy] = useState(false)
  const [saleFeedback, setSaleFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const [accountFilter, setAccountFilter] = useState<'all' | TreasuryAccount>('all')

  const matchedSaleBalance = stockBalances.find(
    (b) =>
      b.boutique === saleBoutique &&
      saleSku.trim().length > 0 &&
      b.sku.trim().toLowerCase() === saleSku.trim().toLowerCase(),
  )

  const handleSaleQtyChange = (raw: string) => {
    setSaleQty(raw)
    const q = Number(raw.replace(',', '.'))
    const u = Number(saleUnitPrice.replace(',', '.'))
    if (Number.isFinite(q) && q > 0 && Number.isFinite(u) && u > 0) {
      setSaleAmount(String(Math.round(q * u * 100) / 100))
    }
  }

  const handleSaleUnitChange = (raw: string) => {
    setSaleUnitPrice(raw)
    const q = Number(saleQty.replace(',', '.'))
    const u = Number(raw.replace(',', '.'))
    if (Number.isFinite(q) && q > 0 && Number.isFinite(u) && u > 0) {
      setSaleAmount(String(Math.round(q * u * 100) / 100))
    }
  }

  const handleSaleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaleFeedback(null)

    const qty = Number(saleQty.replace(',', '.'))
    const montant = Number(saleAmount.replace(',', '.'))
    if (!saleSku.trim() || !saleProduit.trim() || !saleRef.trim()) {
      const msg = 'SKU, produit et référence client/reçu sont obligatoires.'
      setSaleFeedback({ type: 'error', text: msg })
      onNotify('error', msg)
      return
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      const msg = 'Quantité invalide (doit être > 0).'
      setSaleFeedback({ type: 'error', text: msg })
      onNotify('error', msg)
      return
    }
    if (!Number.isFinite(montant) || montant <= 0) {
      const msg = 'Montant total FCFA invalide (doit être > 0).'
      setSaleFeedback({ type: 'error', text: msg })
      onNotify('error', msg)
      return
    }
    if (matchedSaleBalance) {
      const available = Number(matchedSaleBalance.available)
      if (Number.isFinite(available) && qty > available) {
        const msg = `Stock insuffisant pour ${matchedSaleBalance.sku} (${saleBoutique}) : disponible ${available.toLocaleString('fr-FR', { maximumFractionDigits: 4 })}, demandé ${qty.toLocaleString('fr-FR', { maximumFractionDigits: 4 })}.`
        setSaleFeedback({ type: 'error', text: msg })
        onNotify('error', msg)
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
      actorEmail,
    )
    setSaleBusy(false)

    if (!res.ok) {
      const msg = res.error || 'Vente refusée.'
      setSaleFeedback({ type: 'error', text: msg })
      onNotify('error', msg)
      return
    }
    const okMsg = 'Vente enregistrée, stock déduit et CA crédité en trésorerie.'
    setSaleFeedback({ type: 'success', text: okMsg })
    onNotify('success', okMsg)
    setSaleSku('')
    setSaleProduit('')
    setSaleQty('')
    setSaleUnitPrice('')
    setSaleAmount('')
    setSaleRef('')
    setOpenForm('none')
    await onRefresh()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setEntryFeedback(null)

    const amountNum = Number(amount.replace(',', '.'))
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      const msg = 'Le montant FCFA doit être strictement supérieur à 0.'
      setEntryFeedback({ type: 'error', text: msg })
      onNotify('error', msg)
      return
    }
    if (category === 'internal_transfer' && destinationAccount === account) {
      const msg = 'Le compte destination doit être différent du compte source.'
      setEntryFeedback({ type: 'error', text: msg })
      onNotify('error', msg)
      return
    }
    if (!label.trim() || reason.trim().length < 3) {
      const msg = 'Libellé et motif justificatif (min. 3 caractères) obligatoires.'
      setEntryFeedback({ type: 'error', text: msg })
      onNotify('error', msg)
      return
    }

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
        amount_fcfa: amountNum,
        label: label.trim(),
        receipt_reference: receiptRef.trim() || undefined,
        receipt_url: receiptUrl.trim() || undefined,
        idempotency_key: idempotencyKey.trim() || undefined,
        reason: reason.trim(),
      },
      sessionToken,
      actorEmail,
    )
    setBusy(false)

    if (!res.ok) {
      const msg = res.error || 'Écriture trésorerie refusée.'
      setEntryFeedback({ type: 'error', text: msg })
      onNotify('error', msg)
      return
    }
    const okMsg = res.idempotentReplay
      ? 'Écriture déjà enregistrée (idempotence respectée).'
      : category === 'internal_transfer'
        ? 'Transfert interne enregistré (exclu des CA et dépenses).'
        : 'Mouvement de trésorerie enregistré dans la base et audité.'
    setEntryFeedback({ type: 'success', text: okMsg })
    onNotify('success', okMsg)
    setAmount('')
    setLabel('')
    setReceiptRef('')
    setReceiptUrl('')
    setIdempotencyKey('')
    setReason('')
    setOpenForm('none')
    await onRefresh()
  }

  const entries = (overview?.entries ?? []).filter(
    (e) => accountFilter === 'all' || e.account === accountFilter,
  )
  const balances = overview?.balances
  const missingTables = overview?.missingTables ?? []
  const hasData = overview !== null && overview.ok && !overview.error && missingTables.length === 0

  // Linked real summaries (permission-gated)
  const saleEntries = (overview?.entries ?? []).filter((e) => e.entry_category === 'sale_revenue' && !e.is_internal_transfer)
  const salesTotal = saleEntries.reduce((sum, e) => sum + (Number(e.amount_fcfa) || 0), 0)

  const pendingInvestments = investments.filter((i) => /pending|attente|wait/i.test(i.status))
  const confirmedInvestmentsTotal = investments
    .filter((i) => /confirm|approv|valid|paid/i.test(i.status))
    .reduce((sum, i) => sum + (Number(i.amountFcfa) || 0), 0)

  const investorsBalanceTotal = investors.reduce((sum, i) => sum + (Number(i.balanceFcfa) || 0), 0)
  const investorsCount = investors.length

  const dividendPaymentsFromFeed = payments.filter((p) => p.category === 'dividend' || p.kind === 'dividend')
  const dividendFinancePayments = financePayments.filter((p) => p.payment_type === 'dividend_payout')
  const dividendsTotal =
    dividendPaymentsFromFeed.reduce((sum, p) => sum + (Number(p.amountFcfa) || 0), 0) +
    dividendFinancePayments.reduce((sum, p) => sum + (Number(p.amount_fcfa) || 0), 0)

  return (
    <div className="space-y-4">
      {overview?.error && (
        <div
          role="alert"
          className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#F3D06B] bg-white px-4 py-3 text-xs text-stone-700"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold text-[#1C1917]">Erreur de synchronisation Trésorerie</p>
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
              <span>Table SQL manquante (exécutez la migration Trésorerie)</span>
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

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {[
          { label: 'Caisse', value: hasData ? fmtExactFcfa(balances?.cash) : '—', tone: 'text-[#1C1917]' },
          { label: 'Mobile Money', value: hasData ? fmtExactFcfa(balances?.mobile_money) : '—', tone: 'text-[#1C1917]' },
          { label: 'Banque', value: hasData ? fmtExactFcfa(balances?.bank) : '—', tone: 'text-[#1C1917]' },
          { label: 'Liquidités totales', value: hasData ? fmtExactFcfa(balances?.total_liquidity) : '—', tone: 'text-[#8F6518]' },
          { label: 'CA (hors transferts)', value: hasData ? fmtExactFcfa(balances?.revenue_excl_transfers) : '—', tone: 'text-emerald-700' },
          { label: 'Dépenses (hors transf.)', value: hasData ? fmtExactFcfa(balances?.expenses_excl_transfers) : '—', tone: 'text-rose-700' },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-2xl border border-[#EAE7DF] bg-white p-3.5">
            <p className="text-[11px] font-medium text-stone-500">{kpi.label}</p>
            <p className={`mt-1 font-mono text-[14px] font-bold tabular-nums ${hasData ? kpi.tone : 'text-stone-400'}`}>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Linked flows according to granted permissions */}
      <section className="rounded-2xl border border-[#EAE7DF] bg-white p-4">
        <h3 className="text-xs font-bold text-[#1C1917]">
          Flux liés (selon vos droits)
        </h3>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] p-3">
            <p className="text-[11px] font-medium text-stone-500">Ventes encaissées</p>
            <p className="mt-1 font-mono text-sm font-bold text-emerald-700">
              {hasData ? fmtExactFcfa(salesTotal) : '—'}
            </p>
            <p className="mt-0.5 text-[10.5px] text-stone-500">
              {hasData ? `${saleEntries.length} écriture(s)` : 'Non disponible'}
            </p>
          </div>

          {canViewInvestments && (
            <div className="rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] p-3">
              <p className="text-[11px] font-medium text-stone-500">
                Approbations crédit / investissements
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-[#8F6518]">
                {investments.length > 0 ? fmtExactFcfa(confirmedInvestmentsTotal) : '—'}
              </p>
              <p className="mt-0.5 text-[10.5px] text-stone-500">
                {pendingInvestments.length > 0
                  ? `${pendingInvestments.length} en attente de validation`
                  : investments.length > 0
                    ? 'Aucune demande en attente'
                    : 'Aucun enregistrement'}
              </p>
            </div>
          )}

          {canViewInvestors && (
            <div className="rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] p-3">
              <p className="text-[11px] font-medium text-stone-500">Comptes investisseurs</p>
              <p className="mt-1 font-mono text-sm font-bold text-[#1C1917]">
                {investorsCount > 0 ? fmtExactFcfa(investorsBalanceTotal) : '—'}
              </p>
              <p className="mt-0.5 text-[10.5px] text-stone-500">
                {investorsCount > 0 ? `${investorsCount} compte(s) actif(s)` : 'Aucun compte'}
              </p>
            </div>
          )}

          {canManageDividends && (
            <div className="rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] p-3">
              <p className="text-[11px] font-medium text-stone-500">
                Partages de bénéfices / dividendes
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-[#1C1917]">
                {dividendPaymentsFromFeed.length + dividendFinancePayments.length > 0
                  ? fmtExactFcfa(dividendsTotal)
                  : '—'}
              </p>
              <p className="mt-0.5 text-[10.5px] text-stone-500">
                {dividendPaymentsFromFeed.length + dividendFinancePayments.length > 0
                  ? `${dividendPaymentsFromFeed.length + dividendFinancePayments.length} versement(s)`
                  : 'Aucun versement'}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Action bar — forms CLOSED by default */}
      {canManage && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#EAE7DF] bg-white px-4 py-3">
          <p className="text-xs font-medium text-stone-600">
            Opérations de trésorerie (formulaires repliés par défaut)
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setSaleFeedback(null)
                setOpenForm((cur) => (cur === 'sale' ? 'none' : 'sale'))
              }}
              aria-expanded={openForm === 'sale'}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition ${
                openForm === 'sale'
                  ? 'bg-[#C89B2B] text-white'
                  : 'border border-[#D4AF37] bg-[#FCF9F0] text-[#8F6518] hover:bg-[#F5E9C4]'
              }`}
            >
              <ShoppingCart size={14} />
              {openForm === 'sale' ? 'Fermer la vente' : 'Enregistrer une vente'}
            </button>
            <button
              type="button"
              onClick={() => {
                setEntryFeedback(null)
                setOpenForm((cur) => (cur === 'entry' ? 'none' : 'entry'))
              }}
              aria-expanded={openForm === 'entry'}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition ${
                openForm === 'entry'
                  ? 'bg-[#1C1917] text-white'
                  : 'border border-[#EAE7DF] bg-white text-[#1C1917] hover:border-[#C89B2B]'
              }`}
            >
              <Plus size={14} />
              {openForm === 'entry' ? 'Fermer le mouvement' : 'Dépense / Transfert'}
            </button>
          </div>
        </div>
      )}

      {/* Persistent feedback outside closed forms */}
      {saleFeedback && openForm !== 'sale' && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
            saleFeedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {saleFeedback.type === 'success' ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
            {saleFeedback.text}
          </span>
          <button type="button" onClick={() => setSaleFeedback(null)} aria-label="Fermer">
            <X size={13} />
          </button>
        </div>
      )}
      {entryFeedback && openForm !== 'entry' && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
            entryFeedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {entryFeedback.type === 'success' ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
            {entryFeedback.text}
          </span>
          <button type="button" onClick={() => setEntryFeedback(null)} aria-label="Fermer">
            <X size={13} />
          </button>
        </div>
      )}

      {/* Form 1: Enregistrer une vente (closed by default) */}
      {canManage && openForm === 'sale' && (
        <form
          onSubmit={(e) => void handleSaleSubmit(e)}
          className="rounded-2xl border border-[#F3D06B] bg-white p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
                <ShoppingCart size={16} className="text-[#C89B2B]" />
                Enregistrer une vente
              </h3>
              <p className="mt-0.5 text-[11px] text-stone-500">
                Déduit le stock automatiquement (bloqué si insuffisant) et crédite le CA hors transferts internes.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {matchedSaleBalance && (
                <span
                  className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold ${
                    Number(matchedSaleBalance.available) <= 0
                      ? 'border-rose-200 bg-rose-50 text-rose-700'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  }`}
                >
                  Dispo : {Number(matchedSaleBalance.available).toLocaleString('fr-FR', { maximumFractionDigits: 4 })}
                </span>
              )}
              <button
                type="button"
                onClick={() => setOpenForm('none')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#EAE7DF] text-stone-500 hover:bg-stone-50"
                aria-label="Fermer le formulaire"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="treasury-sale-boutique" className={LABEL_CLASS}>
                Catégorie / Boutique *
              </label>
              <select
                id="treasury-sale-boutique"
                value={saleBoutique}
                onChange={(e) => setSaleBoutique(e.target.value as FinanceBoutique)}
                className={INPUT_CLASS}
              >
                <option value="Électronique">Électronique</option>
                <option value="Informatique">Informatique</option>
                <option value="Électrotechnique">Électrotechnique</option>
              </select>
            </div>
            <div>
              <label htmlFor="treasury-sale-sku" className={LABEL_CLASS}>
                SKU / Référence *
              </label>
              <input
                id="treasury-sale-sku"
                required
                value={saleSku}
                onChange={(e) => setSaleSku(e.target.value)}
                placeholder="ex. EL-TV-55"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="treasury-sale-product" className={LABEL_CLASS}>
                Produit *
              </label>
              <input
                id="treasury-sale-product"
                required
                value={saleProduit}
                onChange={(e) => setSaleProduit(e.target.value)}
                placeholder="Nom du produit"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="treasury-sale-qty" className={LABEL_CLASS}>
                Quantité (&gt; 0) *
              </label>
              <input
                id="treasury-sale-qty"
                required
                type="number"
                min={0.0001}
                step="any"
                value={saleQty}
                onChange={(e) => handleSaleQtyChange(e.target.value)}
                placeholder="ex. 1"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="treasury-sale-unit" className={LABEL_CLASS}>
                Prix unitaire (FCFA)
              </label>
              <input
                id="treasury-sale-unit"
                type="number"
                min={0}
                step="any"
                value={saleUnitPrice}
                onChange={(e) => handleSaleUnitChange(e.target.value)}
                placeholder="Calcul auto du total"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="treasury-sale-amount" className={LABEL_CLASS}>
                Montant total (FCFA) *
              </label>
              <input
                id="treasury-sale-amount"
                required
                type="number"
                min={1}
                step="any"
                value={saleAmount}
                onChange={(e) => setSaleAmount(e.target.value)}
                placeholder="ex. 95000"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="treasury-sale-account" className={LABEL_CLASS}>
                Compte d’encaissement *
              </label>
              <select
                id="treasury-sale-account"
                value={saleAccount}
                onChange={(e) => setSaleAccount(e.target.value as 'caisse' | 'mobile_money' | 'banque')}
                className={INPUT_CLASS}
              >
                <option value="caisse">Caisse</option>
                <option value="mobile_money">Mobile Money</option>
                <option value="banque">Banque</option>
              </select>
            </div>
            <div>
              <label htmlFor="treasury-sale-ref" className={LABEL_CLASS}>
                Nom / Référence client ou reçu *
              </label>
              <input
                id="treasury-sale-ref"
                required
                value={saleRef}
                onChange={(e) => setSaleRef(e.target.value)}
                placeholder="ex. RECU-2026-042"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {saleFeedback && (
            <p
              role="status"
              className={`mt-3 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                saleFeedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              {saleFeedback.type === 'success' ? (
                <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
              ) : (
                <AlertCircle size={14} className="mt-0.5 shrink-0" />
              )}
              <span>{saleFeedback.text}</span>
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={saleBusy}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#C89B2B] px-4 text-xs font-semibold text-white transition hover:bg-[#B28722] disabled:opacity-60"
            >
              {saleBusy ? 'Enregistrement…' : 'Enregistrer la vente'}
            </button>
            <button
              type="button"
              onClick={() => setOpenForm('none')}
              className="inline-flex h-10 items-center rounded-xl border border-[#EAE7DF] bg-white px-4 text-xs font-semibold text-stone-600 hover:bg-stone-50"
            >
              Annuler
            </button>
          </div>
        </form>
      )}

      {/* Form 2: Trésorerie / Dépense / Transfert interne (closed by default) */}
      {canManage && openForm === 'entry' && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="rounded-2xl border border-[#F3D06B] bg-white p-5"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
                <Plus size={16} className="text-[#C89B2B]" />
                Trésorerie / Dépense / Transfert interne
              </h3>
              <p className="mt-0.5 text-[11px] text-stone-500">
                Les transferts internes entre Caisse, Mobile Money et Banque sont appariés et exclus des totaux CA et Dépenses.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpenForm('none')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#EAE7DF] text-stone-500 hover:bg-stone-50"
              aria-label="Fermer le formulaire"
            >
              <X size={14} />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="tr-category" className={LABEL_CLASS}>
                Type d’opération *
              </label>
              <select
                id="tr-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as TreasuryCategory)}
                className={INPUT_CLASS}
              >
                {(Object.keys(CATEGORY_LABELS) as TreasuryCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="tr-account" className={LABEL_CLASS}>
                Compte source *
              </label>
              <select
                id="tr-account"
                value={account}
                onChange={(e) => setAccount(e.target.value as TreasuryAccount)}
                className={INPUT_CLASS}
              >
                <option value="cash">Caisse</option>
                <option value="mobile_money">Mobile Money</option>
                <option value="bank">Banque</option>
              </select>
            </div>
            {category === 'internal_transfer' ? (
              <div>
                <label htmlFor="tr-dest" className={LABEL_CLASS}>
                  Compte destination *
                </label>
                <select
                  id="tr-dest"
                  value={destinationAccount}
                  onChange={(e) => setDestinationAccount(e.target.value as TreasuryAccount)}
                  className={INPUT_CLASS}
                >
                  <option value="cash">Caisse</option>
                  <option value="mobile_money">Mobile Money</option>
                  <option value="bank">Banque</option>
                </select>
              </div>
            ) : category === 'other' ? (
              <div>
                <label htmlFor="tr-dir" className={LABEL_CLASS}>
                  Sens *
                </label>
                <select
                  id="tr-dir"
                  value={direction}
                  onChange={(e) => setDirection(e.target.value as 'inflow' | 'outflow')}
                  className={INPUT_CLASS}
                >
                  <option value="inflow">Entrée (+)</option>
                  <option value="outflow">Sortie (−)</option>
                </select>
              </div>
            ) : (
              <div>
                <label htmlFor="tr-boutique" className={LABEL_CLASS}>
                  Boutique (optionnel)
                </label>
                <select
                  id="tr-boutique"
                  value={boutique}
                  onChange={(e) => setBoutique(e.target.value as '' | FinanceBoutique)}
                  className={INPUT_CLASS}
                >
                  <option value="">Toutes / générale</option>
                  <option value="Électronique">Électronique</option>
                  <option value="Informatique">Informatique</option>
                  <option value="Électrotechnique">Électrotechnique</option>
                </select>
              </div>
            )}
            <div>
              <label htmlFor="tr-amount" className={LABEL_CLASS}>
                Montant (FCFA) *
              </label>
              <input
                id="tr-amount"
                required
                type="number"
                min={0.01}
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="ex. 25000"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="tr-label" className={LABEL_CLASS}>
                Libellé *
              </label>
              <input
                id="tr-label"
                required
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="ex. Loyer dépôt, dépôt banque…"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="tr-ref" className={LABEL_CLASS}>
                Référence justificatif (optionnel)
              </label>
              <input
                id="tr-ref"
                value={receiptRef}
                onChange={(e) => setReceiptRef(e.target.value)}
                placeholder="ex. FACT-2026-09"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="tr-url" className={LABEL_CLASS}>
                Lien justificatif (optionnel)
              </label>
              <input
                id="tr-url"
                type="url"
                value={receiptUrl}
                onChange={(e) => setReceiptUrl(e.target.value)}
                placeholder="https://…"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="tr-op" className={LABEL_CLASS}>
                Opération liée (optionnel)
              </label>
              <select
                id="tr-op"
                value={operationId}
                onChange={(e) => setOperationId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Aucune</option>
                {operations.map((op) => (
                  <option key={op.id} value={op.id}>
                    {op.code} — {op.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="tr-key" className={LABEL_CLASS}>
                Clé idempotence (optionnel)
              </label>
              <input
                id="tr-key"
                value={idempotencyKey}
                onChange={(e) => setIdempotencyKey(e.target.value)}
                placeholder="ex. TR-2026-001"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label htmlFor="tr-reason" className={LABEL_CLASS}>
                Motif justificatif obligatoire *
              </label>
              <input
                id="tr-reason"
                required
                minLength={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Justification comptable auditée (min. 3 caractères)"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {entryFeedback && (
            <p
              role="status"
              className={`mt-3 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                entryFeedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              {entryFeedback.type === 'success' ? (
                <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
              ) : (
                <AlertCircle size={14} className="mt-0.5 shrink-0" />
              )}
              <span>{entryFeedback.text}</span>
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#C89B2B] px-4 text-xs font-semibold text-white transition hover:bg-[#B28722] disabled:opacity-60"
            >
              {busy ? 'Enregistrement…' : 'Enregistrer le mouvement'}
            </button>
            <button
              type="button"
              onClick={() => setOpenForm('none')}
              className="inline-flex h-10 items-center rounded-xl border border-[#EAE7DF] bg-white px-4 text-xs font-semibold text-stone-600 hover:bg-stone-50"
            >
              Annuler
            </button>
          </div>
        </form>
      )}

      {/* Filter & Journal */}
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
                  : 'border-[#EAE7DF] bg-white text-stone-600 hover:border-[#D4AF37]'
              }`}
            >
              {acct === 'all' ? 'Tous les comptes' : ACCOUNT_LABELS[acct]}
            </button>
          ))}
        </div>
        <span className="font-mono text-[11px] text-stone-500">
          Volume transferts internes : {hasData ? fmtExactFcfa(balances?.internal_transfers_volume) : '—'}
        </span>
      </div>

      <section className="overflow-hidden rounded-2xl border border-[#EAE7DF] bg-white">
        <div className="border-b border-[#F0EDE6] px-5 py-3">
          <h3 className="flex items-center gap-2 text-xs font-bold text-[#1C1917]">
            <Wallet size={14} className="text-[#C89B2B]" />
            Journal de trésorerie ({entries.length})
          </h3>
        </div>
        {entries.length === 0 ? (
          <p className="px-6 py-8 text-center text-xs text-stone-500">
            Aucune écriture. Utilisez « Enregistrer une vente » ou « Dépense / Transfert » pour alimenter le journal.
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