import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Download,
  Info,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Scale,
  ShieldAlert,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { formatDateTime } from './config'
import { submitFinanceAction } from './dataService'
import type { FinanceBoutique, FinanceOverviewResponse } from './types'

const BOUTIQUES: readonly FinanceBoutique[] = [
  'Électronique',
  'Informatique',
  'Électrotechnique',
]

const PAYMENT_TYPE_LABELS: Record<string, string> = {
  capital_in: 'Apport capital',
  dividend_payout: 'Versement dividende',
  early_withdrawal: 'Retrait anticipé',
  refund: 'Remboursement',
  expense_settlement: 'Règlement dépense',
}

const LEDGER_ENTRY_LABELS: Record<string, string> = {
  capital_in: 'Apport capital',
  loss_imputation: 'Imputation de perte',
  investor_share: 'Part investisseurs',
  early_withdrawal: 'Retrait anticipé',
  refund: 'Remboursement',
  correction: 'Écriture corrective',
  closure: 'Clôture d’opération',
  dividend_payout: 'Versement dividende',
  expense_settlement: 'Règlement dépense',
}

const OP_STATUS_LABELS: Record<string, string> = {
  active: 'Active',
  open: 'Ouverte',
  closed: 'Clôturée',
  draft: 'Brouillon',
}

function fmtExactFcfa(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '0 FCFA'
  const num = Number(value)
  if (!Number.isFinite(num)) return `${String(value)} FCFA`
  return `${num.toLocaleString('fr-FR', { maximumFractionDigits: 4 })} FCFA`
}

function parseNumeric(value: string): number {
  const normalized = value.trim().replace(/\s+/g, '').replace(',', '.')
  if (!normalized) return Number.NaN
  return Number(normalized)
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '')
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str
  return `"${safe.replace(/"/g, '""')}"`
}

export type FinanceSubView = 'operations' | 'lots' | 'pricing' | 'payments' | 'ledger'

interface LotsFinancePanelProps {
  overview: FinanceOverviewResponse | null
  sessionToken: string | null
  actorEmail?: string
  canManageFinance: boolean
  canManageDividends: boolean
  activeSubView?: FinanceSubView
  onSubViewChange?: (view: FinanceSubView) => void
  onRefresh: () => Promise<void>
  onNotify: (type: 'success' | 'error', text: string) => void
}

const FIELD_CLS =
  'h-10 w-full rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs text-[#1C1917] outline-none transition focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#D4AF37]/20 disabled:bg-stone-100 disabled:text-stone-500'

const LABEL_CLS = 'mb-1 block text-[11px] font-semibold text-stone-700'

export default function LotsFinancePanel({
  overview,
  sessionToken,
  actorEmail = 'gestion-web@electromen',
  canManageFinance,
  canManageDividends,
  activeSubView,
  onSubViewChange,
  onRefresh,
  onNotify,
}: LotsFinancePanelProps) {
  const [internalSubView, setInternalSubView] = useState<FinanceSubView>('operations')
  const subView = activeSubView ?? internalSubView
  const setSubView = (next: FinanceSubView) => {
    setInternalSubView(next)
    onSubViewChange?.(next)
  }

  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // All forms CLOSED by default — opened only when the user clicks the dedicated button
  const [openForms, setOpenForms] = useState({
    createOperation: false,
    updateFigures: false,
    sharePolicy: false,
    earlyWithdrawal: false,
    closeOperation: false,
    createLot: false,
    validatePayment: false,
    recordCorrection: false,
  })
  const toggleForm = (key: keyof typeof openForms) =>
    setOpenForms((prev) => ({ ...prev, [key]: !prev[key] }))
  const closeForm = (key: keyof typeof openForms) =>
    setOpenForms((prev) => ({ ...prev, [key]: false }))

  // New operation form
  const [opCode, setOpCode] = useState('')
  const [opTitle, setOpTitle] = useState('')
  const [opBoutique, setOpBoutique] = useState<FinanceBoutique>('Électronique')
  const [opCapital, setOpCapital] = useState('')
  const [opSharePct, setOpSharePct] = useState('15')
  const [opReason, setOpReason] = useState('')

  // Update operation figures / share policy / early withdrawal / closure
  const [selectedOpId, setSelectedOpId] = useState('')
  const [figCash, setFigCash] = useState('')
  const [figCogs, setFigCogs] = useState('')
  const [figExpenses, setFigExpenses] = useState('')
  const [figReason, setFigReason] = useState('')
  const [policyPct, setPolicyPct] = useState('15')
  const [overrideEnabled, setOverrideEnabled] = useState(false)
  const [overridePct, setOverridePct] = useState('')
  const [policyReason, setPolicyReason] = useState('')
  const [withdrawAmount, setWithdrawAmount] = useState('')
  const [withdrawReason, setWithdrawReason] = useState('')
  const [closeReason, setCloseReason] = useState('')

  // New lot form (exact NUMERIC)
  const [lotOpId, setLotOpId] = useState('')
  const [lotBoutique, setLotBoutique] = useState<FinanceBoutique>('Électronique')
  const [lotLabel, setLotLabel] = useState('')
  const [lotQty, setLotQty] = useState('')
  const [lotUnitPurchase, setLotUnitPurchase] = useState('')
  const [lotTransport, setLotTransport] = useState('0')
  const [lotCustoms, setLotCustoms] = useState('0')
  const [lotOtherFees, setLotOtherFees] = useState('0')
  const [lotCoeff, setLotCoeff] = useState('1.25')

  // Coefficient update snapshot form
  const [coeffDrafts, setCoeffDrafts] = useState<Record<string, string>>({})
  const [coeffReasons, setCoeffReasons] = useState<Record<string, string>>({})

  // Idempotent payment form
  const [payOpId, setPayOpId] = useState('')
  const [payInvestorId, setPayInvestorId] = useState('')
  const [payAmount, setPayAmount] = useState('')
  const [payType, setPayType] = useState<
    'capital_in' | 'dividend_payout' | 'early_withdrawal' | 'refund' | 'expense_settlement'
  >('dividend_payout')
  const [payKey, setPayKey] = useState('')
  const [payReason, setPayReason] = useState('')

  // Compensating corrective ledger entry form (no DELETE)
  const [corrOpId, setCorrOpId] = useState('')
  const [corrRelatedId, setCorrRelatedId] = useState('')
  const [corrAmount, setCorrAmount] = useState('')
  const [corrReason, setCorrReason] = useState('')

  const operations = overview?.operations ?? []
  const lots = overview?.lots ?? []
  const snapshots = overview?.snapshots ?? []
  const payments = overview?.payments ?? []
  const ledger = overview?.ledger ?? []
  const missingTables = overview?.missingTables ?? []
  const schemaWarnings = overview?.schemaWarnings ?? []
  const summary = overview?.summary

  const activeOpId = selectedOpId || operations[0]?.id || ''
  const activeOp = operations.find((op) => op.id === activeOpId) ?? null
  const alreadyClosed = activeOp?.status === 'closed'

  const lotPreview = useMemo(() => {
    const qty = parseNumeric(lotQty)
    const unit = parseNumeric(lotUnitPurchase)
    const transport = parseNumeric(lotTransport || '0') || 0
    const customs = parseNumeric(lotCustoms || '0') || 0
    const fees = parseNumeric(lotOtherFees || '0') || 0
    const coeff = parseNumeric(lotCoeff)
    if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(unit) || unit < 0) {
      return null
    }
    const totalLanded = qty * unit + transport + customs + fees
    const unitLanded = totalLanded / qty
    const sellingUnit = Number.isFinite(coeff) && coeff > 0 ? unitLanded * coeff : null
    return { totalLanded, unitLanded, sellingUnit }
  }, [lotQty, lotUnitPurchase, lotTransport, lotCustoms, lotOtherFees, lotCoeff])

  const runAction = async (
    payload: Record<string, unknown>,
    successMsg: string,
    onDone?: () => void,
  ) => {
    setFeedback(null)
    setBusy(true)
    const res = await submitFinanceAction(payload, sessionToken, actorEmail)
    setBusy(false)
    if (!res.ok) {
      const msg = res.error || 'Opération financière refusée.'
      setFeedback({ type: 'error', text: msg })
      onNotify('error', msg)
      return
    }
    const msg = res.idempotentReplay
      ? 'Paiement déjà enregistré (clé d’idempotence respectée).'
      : successMsg
    setFeedback({ type: 'success', text: msg })
    onNotify('success', msg)
    onDone?.()
    await onRefresh()
  }

  const capitalEngagedNum = Number(summary?.total_capital_invested_fcfa ?? 0)
  const capitalRemainingNum = Number(summary?.total_remaining_capital_fcfa ?? 0)
  const capitalRecoveredNum = Math.max(0, capitalEngagedNum - capitalRemainingNum)
  const refundPayments = payments.filter((p) => p.payment_type === 'refund')

  const handleExportCsv = () => {
    const header = [
      'Code',
      'Operation',
      'Boutique',
      'Statut',
      'Capital_engage_FCFA',
      'Capital_restant_FCFA',
      'CA_encaisse_FCFA',
      'COGS_FCFA',
      'Depenses_FCFA',
      'Resultat_net_FCFA',
      'Taux_part_investisseurs_pct',
      'Part_investisseurs_FCFA',
    ]
    const rows = operations.map((op) => [
      op.code,
      op.title,
      op.boutique,
      op.status,
      op.capital_invested_fcfa,
      op.remaining_capital_fcfa,
      op.cash_collected_fcfa,
      op.cogs_fcfa,
      op.expenses_fcfa,
      op.net_result_fcfa,
      op.active_share_pct,
      op.investor_share_fcfa,
    ])
    const csv = [header, ...rows].map((r) => r.map(escapeCsvCell).join(';')).join('\n')
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `electromen-rapport-finance-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    onNotify('success', 'Rapport CSV exporté depuis les données réelles.')
  }

  const renderOperationMissingNotice = () => {
    if (operations.length > 0) return null
    return (
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F3D06B] bg-[#FCF9F0] px-3.5 py-2.5 text-[11.5px] text-stone-700">
        <span className="inline-flex items-center gap-1.5">
          <Info size={14} className="shrink-0 text-[#C89B2B]" />
          Aucune opération active trouvée : créez d’abord une opération dans « Capital &amp; Clôture » pour rattacher cette écriture.
        </span>
        <button
          type="button"
          onClick={() => setSubView('operations')}
          className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#D4AF37] bg-white px-2.5 text-[11px] font-semibold text-[#8F6518] hover:bg-[#FAF7EE]"
        >
          <Plus size={12} />
          Ouvrir une opération
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#EAE7DF] bg-white px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-stone-700">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#1C1917]">
            <Scale size={14} className="text-[#C89B2B]" />
            Règles financières actives
          </span>
          <span>Investissement ≠ prêt</span>
          <span className="text-stone-300">·</span>
          <span>
            Part investisseurs par défaut : <strong className="text-[#1C1917]">12 % à 18 %</strong> du bénéfice net positif uniquement
          </span>
          <span className="text-stone-300">·</span>
          <span>Écritures correctives sans suppression</span>
          <span className="text-stone-300">·</span>
          <span>Électronique · Informatique · Électrotechnique</span>
        </div>
      </section>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-xs ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <div className="flex items-start gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle size={15} className="mt-0.5 shrink-0 text-rose-600" />
            )}
            <span className="font-medium">{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] font-semibold opacity-70 hover:opacity-100"
          >
            Fermer
          </button>
        </div>
      )}

      {overview?.error && (
        <div
          role="alert"
          className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#F3D06B] bg-white px-4 py-3 text-xs text-stone-700"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold text-[#1C1917]">Diagnostic de chargement financier</p>
              <p className="mt-0.5 text-stone-600">{overview.error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#F3D06B] bg-white px-3 text-[11px] font-semibold text-[#8F6518] hover:border-[#C89B2B] hover:bg-[#FAF7EE]"
          >
            <RefreshCw size={12} />
            Actualiser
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
              <span>Tables financières absentes (PGRST205)</span>
            </div>
            <ul className="mt-2 space-y-1 font-mono text-[11px] text-stone-600">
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
            Revérifier
          </button>
        </div>
      )}

      {schemaWarnings.length > 0 && (
        <div
          role="status"
          className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#EAE7DF] bg-[#FCF9F0]/60 px-4 py-3 text-xs text-stone-700"
        >
          <div className="flex items-start gap-2.5">
            <Info size={15} className="mt-0.5 shrink-0 text-[#C89B2B]" />
            <div>
              <p className="font-semibold text-[#1C1917]">Adaptation automatique du schéma SQL</p>
              <ul className="mt-1 space-y-0.5 text-[11px] text-stone-600">
                {schemaWarnings.map((warn, idx) => (
                  <li key={`${idx}-${warn}`}>{warn}</li>
                ))}
              </ul>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#EAE7DF] bg-white px-3 text-[11px] font-semibold text-[#8F6518] hover:border-[#C89B2B]"
          >
            <RefreshCw size={12} />
            Revérifier
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(() => {
          const hasData = overview !== null && overview.ok && !overview.error && missingTables.length === 0
          const dash = '—'
          return [
            {
              label: 'Capital engagé',
              value: hasData ? fmtExactFcfa(summary?.total_capital_invested_fcfa) : dash,
            },
            {
              label: 'Capital récupéré / déduit',
              value: hasData ? fmtExactFcfa(capitalRecoveredNum) : dash,
            },
            {
              label: 'Capital restant',
              value: hasData ? fmtExactFcfa(summary?.total_remaining_capital_fcfa) : dash,
            },
            {
              label: 'Part investisseurs (12–18 %)',
              value: hasData ? fmtExactFcfa(summary?.total_investor_share_fcfa) : dash,
              accent: 'text-[#8F6518]',
            },
            {
              label: 'CA encaissé',
              value: hasData ? fmtExactFcfa(summary?.total_cash_collected_fcfa) : dash,
            },
            {
              label: 'COGS',
              value: hasData ? fmtExactFcfa(summary?.total_cogs_fcfa) : dash,
            },
            {
              label: 'Dépenses imputables',
              value: hasData ? fmtExactFcfa(summary?.total_expenses_fcfa) : dash,
            },
            {
              label: 'Résultat net',
              value: hasData ? fmtExactFcfa(summary?.total_net_result_fcfa) : dash,
              accent: !hasData
                ? 'text-stone-400'
                : Number(summary?.total_net_result_fcfa ?? 0) > 0
                  ? 'text-emerald-700'
                  : Number(summary?.total_net_result_fcfa ?? 0) < 0
                    ? 'text-rose-700'
                    : 'text-[#1C1917]',
            },
          ].map((kpi) => (
            <div key={kpi.label} className="rounded-2xl border border-[#EAE7DF] bg-white p-4">
              <p className="text-[11px] font-medium text-stone-500">{kpi.label}</p>
              <p
                className={`mt-1.5 font-mono text-[15px] font-bold tabular-nums ${
                  hasData ? (kpi.accent ?? 'text-[#1C1917]') : 'text-stone-400'
                }`}
              >
                {kpi.value}
              </p>
            </div>
          ))
        })()}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: 'operations', label: `Capital & Clôture (${operations.length})` },
            { id: 'lots', label: `Approvisionnements & Lots (${lots.length})` },
            { id: 'pricing', label: `Prix & Coefficients (${snapshots.length})` },
            { id: 'payments', label: `Paiements idempotents (${payments.length})` },
            {
              id: 'ledger',
              label: `Remboursements & Corrections (${ledger.length + refundPayments.length})`,
            },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSubView(item.id)}
            className={`relative h-9 rounded-lg px-3.5 text-xs font-semibold transition ${
              subView === item.id
                ? 'border border-[#C89B2B] bg-[#FAF7EE] text-[#8F6518]'
                : 'border border-[#EAE7DF] bg-white text-stone-600 hover:border-[#F3D06B] hover:text-[#1C1917]'
            }`}
          >
            {item.label}
          </button>
        ))}
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {operations.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#EAE7DF] bg-white px-3 text-xs font-semibold text-[#1C1917] transition hover:border-[#C89B2B] hover:bg-stone-50"
            >
              <Download size={13} className="text-[#C89B2B]" />
              Rapport CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSubView('lots')
              setOpenForms((prev) => ({ ...prev, createLot: true }))
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#C89B2B] px-3.5 text-xs font-semibold text-white transition hover:bg-[#B28722]"
          >
            <Plus size={14} />
            Nouveau lot
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] font-semibold opacity-75 hover:opacity-100"
          >
            Fermer
          </button>
        </div>
      )}

      {subView === 'operations' && (
        <div className="space-y-4">
          {canManageFinance && (
            <div className="flex flex-wrap gap-2 rounded-2xl border border-[#EAE7DF] bg-white px-4 py-3">
              <button
                type="button"
                onClick={() => toggleForm('createOperation')}
                aria-expanded={openForms.createOperation}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition ${
                  openForms.createOperation
                    ? 'bg-[#C89B2B] text-white'
                    : 'border border-[#D4AF37] bg-[#FCF9F0] text-[#8F6518] hover:bg-[#F5E9C4]'
                }`}
              >
                <Plus size={14} />
                {openForms.createOperation ? 'Fermer l’ouverture' : 'Nouvelle opération'}
              </button>
              <button
                type="button"
                onClick={() => toggleForm('updateFigures')}
                aria-expanded={openForms.updateFigures}
                className={`inline-flex h-9 items-center rounded-xl border px-3 text-xs font-semibold transition ${
                  openForms.updateFigures
                    ? 'border-[#1C1917] bg-[#1C1917] text-white'
                    : 'border-[#EAE7DF] bg-white text-[#1C1917] hover:border-[#C89B2B]'
                }`}
              >
                {openForms.updateFigures ? 'Fermer CA / COGS' : 'Mettre à jour CA / COGS'}
              </button>
              {canManageDividends && (
                <button
                  type="button"
                  onClick={() => toggleForm('sharePolicy')}
                  aria-expanded={openForms.sharePolicy}
                  className={`inline-flex h-9 items-center rounded-xl border px-3 text-xs font-semibold transition ${
                    openForms.sharePolicy
                      ? 'border-[#1C1917] bg-[#1C1917] text-white'
                      : 'border-[#EAE7DF] bg-white text-[#1C1917] hover:border-[#C89B2B]'
                  }`}
                >
                  {openForms.sharePolicy ? 'Fermer partage' : 'Politique de partage'}
                </button>
              )}
              <button
                type="button"
                onClick={() => toggleForm('earlyWithdrawal')}
                aria-expanded={openForms.earlyWithdrawal}
                className={`inline-flex h-9 items-center rounded-xl border px-3 text-xs font-semibold transition ${
                  openForms.earlyWithdrawal
                    ? 'border-[#1C1917] bg-[#1C1917] text-white'
                    : 'border-[#EAE7DF] bg-white text-[#1C1917] hover:border-[#C89B2B]'
                }`}
              >
                {openForms.earlyWithdrawal ? 'Fermer retrait' : 'Retrait anticipé'}
              </button>
              <button
                type="button"
                onClick={() => toggleForm('closeOperation')}
                aria-expanded={openForms.closeOperation}
                className={`inline-flex h-9 items-center rounded-xl border px-3 text-xs font-semibold transition ${
                  openForms.closeOperation
                    ? 'border-[#C89B2B] bg-[#C89B2B] text-white'
                    : 'border-[#EAE7DF] bg-white text-[#8F6518] hover:border-[#C89B2B]'
                }`}
              >
                {openForms.closeOperation ? 'Fermer clôture' : 'Clôturer une opération'}
              </button>
            </div>
          )}

          {canManageFinance && openForms.createOperation && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const capNum = parseNumeric(opCapital)
                const shareNum = parseNumeric(opSharePct)
                if (!Number.isFinite(capNum) || capNum <= 0) {
                  setFeedback({
                    type: 'error',
                    text: 'Le capital investi doit être un nombre strictement positif.',
                  })
                  return
                }
                if (!Number.isFinite(shareNum) || shareNum <= 0 || shareNum > 100) {
                  setFeedback({
                    type: 'error',
                    text: 'Le taux de part investisseurs doit être compris entre 1 et 100 %.',
                  })
                  return
                }
                void runAction(
                  {
                    action: 'create_operation',
                    code: opCode.trim(),
                    title: opTitle.trim(),
                    boutique: opBoutique,
                    capital_invested_fcfa: opCapital.trim(),
                    investor_share_pct: opSharePct.trim(),
                    reason: opReason.trim(),
                  },
                  `Opération ${opCode.trim()} créée et enregistrée.`,
                  () => {
                    setOpCode('')
                    setOpTitle('')
                    setOpCapital('')
                    setOpReason('')
                    closeForm('createOperation')
                  },
                )
              }}
              className="rounded-2xl border border-[#EAE7DF] bg-white p-5"
            >
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
                <Plus size={15} className="text-[#C89B2B]" />
                Ouvrir une opération (investissement hors prêt)
              </h3>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label htmlFor="fin-op-code" className={LABEL_CLS}>
                    Code opération *
                  </label>
                  <input
                    id="fin-op-code"
                    required
                    value={opCode}
                    onChange={(e) => setOpCode(e.target.value)}
                    placeholder="ex. OP-2026-01"
                    className={FIELD_CLS}
                  />
                </div>
                <div>
                  <label htmlFor="fin-op-title" className={LABEL_CLS}>
                    Intitulé de l’opération *
                  </label>
                  <input
                    id="fin-op-title"
                    required
                    value={opTitle}
                    onChange={(e) => setOpTitle(e.target.value)}
                    placeholder="ex. Import Lot Onduleurs Q1"
                    className={FIELD_CLS}
                  />
                </div>
                <div>
                  <label htmlFor="fin-op-boutique" className={LABEL_CLS}>
                    Catégorie / Boutique *
                  </label>
                  <select
                    id="fin-op-boutique"
                    value={opBoutique}
                    onChange={(e) => setOpBoutique(e.target.value as FinanceBoutique)}
                    className={FIELD_CLS}
                  >
                    {BOUTIQUES.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="fin-op-capital" className={LABEL_CLS}>
                    Capital investi exact (FCFA) *
                  </label>
                  <input
                    id="fin-op-capital"
                    required
                    inputMode="decimal"
                    value={opCapital}
                    onChange={(e) => setOpCapital(e.target.value)}
                    placeholder="ex. 2500000"
                    className={`${FIELD_CLS} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="fin-op-share" className={LABEL_CLS}>
                    Part investisseurs (12 à 18 %) *
                  </label>
                  <input
                    id="fin-op-share"
                    required
                    inputMode="decimal"
                    value={opSharePct}
                    onChange={(e) => setOpSharePct(e.target.value)}
                    placeholder="15"
                    className={`${FIELD_CLS} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="fin-op-reason" className={LABEL_CLS}>
                    Motif / référence
                  </label>
                  <input
                    id="fin-op-reason"
                    value={opReason}
                    onChange={(e) => setOpReason(e.target.value)}
                    placeholder="Référence dossier ou PV"
                    className={FIELD_CLS}
                  />
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#C89B2B] px-4 text-xs font-semibold text-white transition hover:bg-[#B28722] disabled:opacity-60"
                >
                  <Plus size={14} />
                  {busy ? 'Enregistrement…' : 'Créer l’opération'}
                </button>
              </div>
            </form>
          )}

          {operations.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#EAE7DF] bg-white px-6 py-10 text-center text-xs text-stone-500">
              Aucune opération financière enregistrée dans la base.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {operations.map((op) => {
                const netNum = Number(op.net_result_fcfa ?? 0)
                const isSelected = activeOp?.id === op.id
                return (
                  <article
                    key={op.id}
                    className={`rounded-2xl border bg-white p-4 transition ${
                      isSelected ? 'border-[#C89B2B]' : 'border-[#EAE7DF] hover:border-[#F3D06B]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#1C1917]">{op.title}</p>
                        <p className="mt-0.5 font-mono text-[11px] text-stone-500">
                          {op.code} · {op.boutique} ·{' '}
                          {OP_STATUS_LABELS[op.status] ?? op.status}
                          {op.is_override_active
                            ? ` · Dérogation ${op.active_share_pct}%`
                            : ` · Part ${op.active_share_pct}%`}
                        </p>
                      </div>
                      {canManageFinance && (
                        <button
                          type="button"
                          onClick={() => setSelectedOpId(op.id)}
                          className={`h-7 rounded-lg border px-2.5 text-[11px] font-semibold transition ${
                            isSelected
                              ? 'border-[#C89B2B] bg-[#FAF7EE] text-[#8F6518]'
                              : 'border-[#EAE7DF] bg-white text-stone-700 hover:border-[#C89B2B]'
                          }`}
                        >
                          {isSelected ? 'Sélectionnée' : 'Piloter'}
                        </button>
                      )}
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#F0EDE6] pt-3 sm:grid-cols-3">
                      <div>
                        <p className="text-[10.5px] text-stone-500">Capital restant</p>
                        <p className="font-mono text-xs font-bold tabular-nums text-[#1C1917]">
                          {fmtExactFcfa(op.remaining_capital_fcfa)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10.5px] text-stone-500">CA encaissé</p>
                        <p className="font-mono text-xs font-semibold tabular-nums text-[#1C1917]">
                          {fmtExactFcfa(op.cash_collected_fcfa)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10.5px] text-stone-500">COGS / Dépenses</p>
                        <p className="font-mono text-xs tabular-nums text-stone-700">
                          {fmtExactFcfa(op.cogs_fcfa)} / {fmtExactFcfa(op.expenses_fcfa)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10.5px] text-stone-500">Résultat net</p>
                        <p
                          className={`font-mono text-xs font-bold tabular-nums ${
                            netNum > 0
                              ? 'text-emerald-700'
                              : netNum < 0
                                ? 'text-rose-700'
                                : 'text-[#1C1917]'
                          }`}
                        >
                          {fmtExactFcfa(op.net_result_fcfa)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10.5px] text-stone-500">Part investisseurs</p>
                        <p className="font-mono text-xs font-bold tabular-nums text-[#8F6518]">
                          {fmtExactFcfa(op.investor_share_fcfa)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10.5px] text-stone-500">Capital engagé</p>
                        <p className="font-mono text-xs tabular-nums text-stone-700">
                          {fmtExactFcfa(op.capital_invested_fcfa)}
                        </p>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}

          {canManageFinance && (openForms.updateFigures || openForms.sharePolicy || openForms.earlyWithdrawal || openForms.closeOperation) && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {openForms.updateFigures && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!activeOp) {
                    setFeedback({
                      type: 'error',
                      text: 'Créez ou sélectionnez une opération avant de mettre à jour ses montants.',
                    })
                    return
                  }
                  if (!figCash.trim() && !figCogs.trim() && !figExpenses.trim()) {
                    setFeedback({
                      type: 'error',
                      text: 'Renseignez au moins un montant (CA, COGS ou Dépenses).',
                    })
                    return
                  }
                  void runAction(
                    {
                      action: 'update_operation_figures',
                      operation_id: activeOp.id,
                      cash_collected_fcfa: figCash.trim() || undefined,
                      cogs_fcfa: figCogs.trim() || undefined,
                      expenses_fcfa: figExpenses.trim() || undefined,
                      reason: figReason.trim(),
                    },
                    `Montants de ${activeOp.code} mis à jour et audités.`,
                    () => {
                      setFigCash('')
                      setFigCogs('')
                      setFigExpenses('')
                      setFigReason('')
                    },
                  )
                }}
                className="space-y-3 rounded-2xl border border-[#EAE7DF] bg-white p-5"
              >
                <h4 className="text-xs font-bold text-[#1C1917]">
                  Mettre à jour CA / COGS / Dépenses (imputation auto des pertes)
                </h4>
                <div>
                  <label htmlFor="fin-fig-op" className={LABEL_CLS}>
                    Opération concernée *
                  </label>
                  <select
                    id="fin-fig-op"
                    value={activeOpId}
                    onChange={(e) => setSelectedOpId(e.target.value)}
                    disabled={operations.length === 0}
                    className={FIELD_CLS}
                  >
                    {operations.length === 0 ? (
                      <option value="">Aucune opération disponible</option>
                    ) : (
                      operations.map((op) => (
                        <option key={op.id} value={op.id}>
                          {op.code} — {op.title}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div>
                    <label htmlFor="fin-fig-cash" className={LABEL_CLS}>
                      CA encaissé (FCFA)
                    </label>
                    <input
                      id="fin-fig-cash"
                      inputMode="decimal"
                      value={figCash}
                      onChange={(e) => setFigCash(e.target.value)}
                      placeholder="ex. 3200000"
                      className={`${FIELD_CLS} font-mono`}
                    />
                  </div>
                  <div>
                    <label htmlFor="fin-fig-cogs" className={LABEL_CLS}>
                      COGS (FCFA)
                    </label>
                    <input
                      id="fin-fig-cogs"
                      inputMode="decimal"
                      value={figCogs}
                      onChange={(e) => setFigCogs(e.target.value)}
                      placeholder="ex. 2100000"
                      className={`${FIELD_CLS} font-mono`}
                    />
                  </div>
                  <div>
                    <label htmlFor="fin-fig-exp" className={LABEL_CLS}>
                      Dépenses (FCFA)
                    </label>
                    <input
                      id="fin-fig-exp"
                      inputMode="decimal"
                      value={figExpenses}
                      onChange={(e) => setFigExpenses(e.target.value)}
                      placeholder="ex. 250000"
                      className={`${FIELD_CLS} font-mono`}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="fin-fig-reason" className={LABEL_CLS}>
                    Motif obligatoire (audit) *
                  </label>
                  <input
                    id="fin-fig-reason"
                    required
                    value={figReason}
                    onChange={(e) => setFigReason(e.target.value)}
                    placeholder="Justificatif de la mise à jour"
                    className={FIELD_CLS}
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex h-9 items-center rounded-xl bg-[#C89B2B] px-4 text-xs font-semibold text-white hover:bg-[#B28722] disabled:opacity-60"
                >
                  Enregistrer les montants
                </button>
              </form>
              )}

              <div className="space-y-4">
                {canManageDividends && openForms.sharePolicy && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (!activeOp) {
                        setFeedback({
                          type: 'error',
                          text: 'Créez ou sélectionnez une opération pour modifier la politique de partage.',
                        })
                        return
                      }
                      void runAction(
                        {
                          action: 'update_share_policy',
                          operation_id: activeOp.id,
                          investor_share_pct: policyPct.trim(),
                          override_enabled: overrideEnabled,
                          override_pct: overrideEnabled ? overridePct.trim() : undefined,
                          reason: policyReason.trim(),
                        },
                        `Politique de partage mise à jour pour ${activeOp.code}.`,
                        () => setPolicyReason(''),
                      )
                    }}
                    className="space-y-3 rounded-2xl border border-[#EAE7DF] bg-white p-5"
                  >
                    <h4 className="text-xs font-bold text-[#1C1917]">
                      Politique de partage (12–18 % standard ou dérogation auditée)
                    </h4>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label htmlFor="fin-policy-pct" className={LABEL_CLS}>
                          Taux standard (%)
                        </label>
                        <input
                          id="fin-policy-pct"
                          inputMode="decimal"
                          value={policyPct}
                          onChange={(e) => setPolicyPct(e.target.value)}
                          placeholder="15"
                          className={`${FIELD_CLS} font-mono`}
                        />
                      </div>
                      <label className="mt-5 flex items-center gap-2 text-xs font-medium text-stone-700">
                        <input
                          type="checkbox"
                          checked={overrideEnabled}
                          onChange={(e) => setOverrideEnabled(e.target.checked)}
                        />
                        Dérogation explicite
                      </label>
                    </div>
                    {overrideEnabled && (
                      <div>
                        <label htmlFor="fin-override-pct" className={LABEL_CLS}>
                          Taux dérogatoire (%) *
                        </label>
                        <input
                          id="fin-override-pct"
                          required
                          inputMode="decimal"
                          value={overridePct}
                          onChange={(e) => setOverridePct(e.target.value)}
                          placeholder="ex. 20"
                          className={`${FIELD_CLS} font-mono`}
                        />
                      </div>
                    )}
                    <div>
                      <label htmlFor="fin-policy-reason" className={LABEL_CLS}>
                        Justification {overrideEnabled ? '*' : '(optionnelle)'}
                      </label>
                      <input
                        id="fin-policy-reason"
                        required={overrideEnabled}
                        value={policyReason}
                        onChange={(e) => setPolicyReason(e.target.value)}
                        placeholder="Justification obligatoire pour toute dérogation"
                        className={FIELD_CLS}
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex h-9 items-center rounded-xl border border-[#D4AF37] bg-white px-4 text-xs font-semibold text-[#8F6518] hover:bg-[#FCF9F0] disabled:opacity-60"
                    >
                      Appliquer la règle
                    </button>
                  </form>
                )}

                {openForms.earlyWithdrawal && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (!activeOp) {
                      setFeedback({
                        type: 'error',
                        text: 'Créez ou sélectionnez une opération avant d’enregistrer un retrait anticipé.',
                      })
                      return
                    }
                    const amt = parseNumeric(withdrawAmount)
                    if (!Number.isFinite(amt) || amt <= 0) {
                      setFeedback({
                        type: 'error',
                        text: 'Le montant du retrait doit être strictement positif.',
                      })
                      return
                    }
                    void runAction(
                      {
                        action: 'record_early_withdrawal',
                        operation_id: activeOp.id,
                        amount_fcfa: withdrawAmount.trim(),
                        reason: withdrawReason.trim(),
                      },
                      `Retrait anticipé enregistré sur ${activeOp.code}.`,
                      () => {
                        setWithdrawAmount('')
                        setWithdrawReason('')
                      },
                    )
                  }}
                  className="space-y-3 rounded-2xl border border-[#EAE7DF] bg-white p-5"
                >
                  <h4 className="text-xs font-bold text-[#1C1917]">Retrait anticipé manuel</h4>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="fin-wd-amount" className={LABEL_CLS}>
                        Montant exact (FCFA) *
                      </label>
                      <input
                        id="fin-wd-amount"
                        required
                        inputMode="decimal"
                        value={withdrawAmount}
                        onChange={(e) => setWithdrawAmount(e.target.value)}
                        placeholder="ex. 100000"
                        className={`${FIELD_CLS} font-mono`}
                      />
                    </div>
                    <div>
                      <label htmlFor="fin-wd-reason" className={LABEL_CLS}>
                        Motif obligatoire *
                      </label>
                      <input
                        id="fin-wd-reason"
                        required
                        value={withdrawReason}
                        onChange={(e) => setWithdrawReason(e.target.value)}
                        placeholder="Demande investisseur / PV"
                        className={FIELD_CLS}
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex h-9 items-center rounded-xl border border-stone-300 bg-white px-4 text-xs font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-60"
                  >
                    Enregistrer le retrait
                  </button>
                </form>
                )}

                {openForms.closeOperation && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (!activeOp || alreadyClosed) {
                      setFeedback({
                        type: 'error',
                        text: activeOp
                          ? 'Cette opération est déjà clôturée.'
                          : 'Créez ou sélectionnez une opération à clôturer.',
                      })
                      return
                    }
                    void runAction(
                      {
                        action: 'close_operation',
                        operation_id: activeOp.id,
                        reason: closeReason.trim(),
                      },
                      `Opération ${activeOp.code} clôturée et auditée.`,
                      () => setCloseReason(''),
                    )
                  }}
                  className="space-y-3 rounded-2xl border border-[#E6D5A3] bg-[#FCF9F0]/60 p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="flex items-center gap-1.5 text-xs font-bold text-[#1C1917]">
                      <CheckCircle2 size={14} className="text-[#C89B2B]" />
                      Clôturer l’opération ({activeOp?.code ?? 'aucune sélectionnée'})
                    </h4>
                    {alreadyClosed && (
                      <span className="rounded-md border border-stone-300 bg-white px-2 py-0.5 text-[10.5px] font-semibold text-stone-600">
                        Déjà clôturée
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-stone-600">
                    Inscrit la part investisseurs (si bénéfice net positif) ou l’imputation de perte au grand livre et journalise la clôture.
                  </p>
                  <div>
                    <label htmlFor="fin-close-reason" className={LABEL_CLS}>
                      Motif de clôture (min. 5 caractères) *
                    </label>
                    <input
                      id="fin-close-reason"
                      required
                      minLength={5}
                      disabled={alreadyClosed}
                      value={closeReason}
                      onChange={(e) => setCloseReason(e.target.value)}
                      placeholder="Bilan validé, vente du lot soldée…"
                      className={`${FIELD_CLS} bg-white`}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy || alreadyClosed || closeReason.trim().length < 5}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#C89B2B] px-4 text-xs font-semibold text-white hover:bg-[#B28722] disabled:opacity-50"
                  >
                    <Lock size={13} />
                    Clôturer l’opération
                  </button>
                </form>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {subView === 'lots' && (
        <div className="space-y-4">
          {canManageFinance && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#EAE7DF] bg-white px-4 py-3">
              <p className="text-xs font-medium text-stone-600">
                Approvisionnements &amp; lots (formulaire replié par défaut)
              </p>
              <button
                type="button"
                onClick={() => toggleForm('createLot')}
                aria-expanded={openForms.createLot}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition ${
                  openForms.createLot
                    ? 'bg-[#C89B2B] text-white'
                    : 'border border-[#D4AF37] bg-[#FCF9F0] text-[#8F6518] hover:bg-[#F5E9C4]'
                }`}
              >
                <Plus size={14} />
                {openForms.createLot ? 'Fermer le formulaire lot' : 'Nouveau lot'}
              </button>
            </div>
          )}

          {canManageFinance && openForms.createLot && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const targetOpId = lotOpId || operations[0]?.id
                if (!targetOpId) {
                  setFeedback({
                    type: 'error',
                    text: 'Créez d’abord une opération dans « Capital & Clôture » pour rattacher ce lot.',
                  })
                  return
                }
                const qty = parseNumeric(lotQty)
                const unit = parseNumeric(lotUnitPurchase)
                const coeff = parseNumeric(lotCoeff)
                if (!Number.isFinite(qty) || qty <= 0) {
                  setFeedback({ type: 'error', text: 'La quantité du lot doit être > 0.' })
                  return
                }
                if (!Number.isFinite(unit) || unit < 0) {
                  setFeedback({ type: 'error', text: 'Le prix d’achat unitaire est invalide.' })
                  return
                }
                if (!Number.isFinite(coeff) || coeff <= 0) {
                  setFeedback({ type: 'error', text: 'Le coefficient doit être > 0.' })
                  return
                }
                void runAction(
                  {
                    action: 'create_lot',
                    operation_id: targetOpId,
                    boutique: lotBoutique,
                    label: lotLabel.trim(),
                    quantity: lotQty.trim(),
                    unit_purchase_fcfa: lotUnitPurchase.trim(),
                    transport_fcfa: lotTransport.trim() || '0',
                    customs_fcfa: lotCustoms.trim() || '0',
                    other_fees_fcfa: lotOtherFees.trim() || '0',
                    pricing_coefficient: lotCoeff.trim(),
                  },
                  `Lot « ${lotLabel.trim()} » enregistré.`,
                  () => {
                    setLotLabel('')
                    setLotQty('')
                    setLotUnitPurchase('')
                    setLotTransport('0')
                    setLotCustoms('0')
                    setLotOtherFees('0')
                  },
                )
              }}
              className="rounded-2xl border border-[#EAE7DF] bg-white p-5"
            >
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
                <Layers size={15} className="text-[#C89B2B]" />
                Nouvel approvisionnement / lot (calcul exact sans arrondi prématuré)
              </h3>
              <div className="mt-3">{renderOperationMissingNotice()}</div>
              <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label htmlFor="fin-lot-op" className={LABEL_CLS}>
                    Opération rattachée *
                  </label>
                  <select
                    id="fin-lot-op"
                    value={lotOpId || operations[0]?.id || ''}
                    onChange={(e) => setLotOpId(e.target.value)}
                    disabled={operations.length === 0}
                    className={FIELD_CLS}
                  >
                    {operations.length === 0 ? (
                      <option value="">Aucune opération créée</option>
                    ) : (
                      operations.map((op) => (
                        <option key={op.id} value={op.id}>
                          {op.code} — {op.title}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label htmlFor="fin-lot-boutique" className={LABEL_CLS}>
                    Catégorie / Boutique *
                  </label>
                  <select
                    id="fin-lot-boutique"
                    value={lotBoutique}
                    onChange={(e) => setLotBoutique(e.target.value as FinanceBoutique)}
                    className={FIELD_CLS}
                  >
                    {BOUTIQUES.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="fin-lot-label" className={LABEL_CLS}>
                    Désignation du lot *
                  </label>
                  <input
                    id="fin-lot-label"
                    required
                    value={lotLabel}
                    onChange={(e) => setLotLabel(e.target.value)}
                    placeholder="ex. Lot de 20 PC portables Core i5"
                    className={FIELD_CLS}
                  />
                </div>
                <div>
                  <label htmlFor="fin-lot-qty" className={LABEL_CLS}>
                    Quantité *
                  </label>
                  <input
                    id="fin-lot-qty"
                    required
                    inputMode="decimal"
                    value={lotQty}
                    onChange={(e) => setLotQty(e.target.value)}
                    placeholder="ex. 20"
                    className={`${FIELD_CLS} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="fin-lot-unit" className={LABEL_CLS}>
                    Prix achat unitaire (FCFA) *
                  </label>
                  <input
                    id="fin-lot-unit"
                    required
                    inputMode="decimal"
                    value={lotUnitPurchase}
                    onChange={(e) => setLotUnitPurchase(e.target.value)}
                    placeholder="ex. 180000"
                    className={`${FIELD_CLS} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="fin-lot-transport" className={LABEL_CLS}>
                    Transport (FCFA)
                  </label>
                  <input
                    id="fin-lot-transport"
                    inputMode="decimal"
                    value={lotTransport}
                    onChange={(e) => setLotTransport(e.target.value)}
                    placeholder="0"
                    className={`${FIELD_CLS} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="fin-lot-customs" className={LABEL_CLS}>
                    Douane (FCFA)
                  </label>
                  <input
                    id="fin-lot-customs"
                    inputMode="decimal"
                    value={lotCustoms}
                    onChange={(e) => setLotCustoms(e.target.value)}
                    placeholder="0"
                    className={`${FIELD_CLS} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="fin-lot-fees" className={LABEL_CLS}>
                    Autres frais (FCFA)
                  </label>
                  <input
                    id="fin-lot-fees"
                    inputMode="decimal"
                    value={lotOtherFees}
                    onChange={(e) => setLotOtherFees(e.target.value)}
                    placeholder="0"
                    className={`${FIELD_CLS} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="fin-lot-coeff" className={LABEL_CLS}>
                    Coefficient de vente *
                  </label>
                  <input
                    id="fin-lot-coeff"
                    required
                    inputMode="decimal"
                    value={lotCoeff}
                    onChange={(e) => setLotCoeff(e.target.value)}
                    placeholder="1.25"
                    className={`${FIELD_CLS} font-mono`}
                  />
                </div>
                {lotPreview && (
                  <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[#F3D06B] bg-[#FCF9F0] px-3.5 py-2 text-[11px] sm:col-span-2">
                    <span>
                      Coût rendu total :{' '}
                      <strong className="font-mono text-[#1C1917]">
                        {fmtExactFcfa(lotPreview.totalLanded)}
                      </strong>
                    </span>
                    <span>
                      Coût unit. rendu :{' '}
                      <strong className="font-mono text-[#1C1917]">
                        {fmtExactFcfa(lotPreview.unitLanded)}
                      </strong>
                    </span>
                    {lotPreview.sellingUnit !== null && (
                      <span>
                        Prix vente conseillé :{' '}
                        <strong className="font-mono text-[#8F6518]">
                          {fmtExactFcfa(lotPreview.sellingUnit)}
                        </strong>
                      </span>
                    )}
                  </div>
                )}
              </div>
              <button
                type="submit"
                disabled={busy}
                className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#C89B2B] px-4 text-xs font-semibold text-white hover:bg-[#B28722] disabled:opacity-60"
              >
                <Plus size={14} />
                {busy ? 'Enregistrement…' : 'Enregistrer le lot'}
              </button>
            </form>
          )}

          {lots.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#EAE7DF] bg-white px-6 py-10 text-center text-xs text-stone-500">
              Aucun lot enregistré.
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-[#EAE7DF] bg-white">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] text-left text-xs">
                  <thead className="border-b border-[#F0EDE6] bg-[#FCFCFB] text-[10.5px] uppercase tracking-[0.06em] text-stone-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Lot</th>
                      <th className="px-4 py-3 text-right font-semibold">Qté</th>
                      <th className="px-4 py-3 text-right font-semibold">Coût rendu total</th>
                      <th className="px-4 py-3 text-right font-semibold">Coût unit. rendu</th>
                      <th className="px-4 py-3 text-right font-semibold">Coeff / Prix vente</th>
                      <th className="px-4 py-3 text-right font-semibold">
                        Nouveau coeff (snapshot)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0EDE6]">
                    {lots.map((lot) => (
                      <tr key={lot.id} className="hover:bg-[#FCFCFB]">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#1C1917]">{lot.label}</p>
                          <p className="text-[11px] text-stone-500">{lot.boutique}</p>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {String(lot.quantity)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {fmtExactFcfa(lot.total_landed_cost_fcfa)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {fmtExactFcfa(lot.unit_landed_cost_fcfa)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          <span className="font-semibold text-[#8F6518]">
                            ×{String(lot.pricing_coefficient)}
                          </span>
                          <br />
                          <span className="text-[11px] text-stone-600">
                            {fmtExactFcfa(lot.selling_price_unit_fcfa)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {canManageFinance && (
                            <div className="inline-flex items-center gap-1.5">
                              <input
                                inputMode="decimal"
                                aria-label={`Nouveau coefficient pour ${lot.label}`}
                                value={coeffDrafts[lot.id] ?? ''}
                                onChange={(e) =>
                                  setCoeffDrafts((p) => ({ ...p, [lot.id]: e.target.value }))
                                }
                                placeholder="ex. 1.32"
                                className="h-8 w-20 rounded-lg border border-[#EAE7DF] px-2 font-mono text-[11px] outline-none focus:border-[#D4AF37]"
                              />
                              <input
                                aria-label={`Motif de modification pour ${lot.label}`}
                                value={coeffReasons[lot.id] ?? ''}
                                onChange={(e) =>
                                  setCoeffReasons((p) => ({ ...p, [lot.id]: e.target.value }))
                                }
                                placeholder="Motif"
                                className="h-8 w-28 rounded-lg border border-[#EAE7DF] px-2 text-[11px] outline-none focus:border-[#D4AF37]"
                              />
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void runAction(
                                    {
                                      action: 'update_coefficient',
                                      lot_id: lot.id,
                                      pricing_coefficient: coeffDrafts[lot.id],
                                      reason: coeffReasons[lot.id],
                                    },
                                    'Coefficient mis à jour avec snapshot immuable.',
                                    () => {
                                      setCoeffDrafts((p) => ({ ...p, [lot.id]: '' }))
                                      setCoeffReasons((p) => ({ ...p, [lot.id]: '' }))
                                    },
                                  )
                                }
                                className="h-8 rounded-lg bg-[#C89B2B] px-2.5 text-[11px] font-semibold text-white hover:bg-[#B28722] disabled:opacity-60"
                              >
                                Figer
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <section className="rounded-2xl border border-[#EAE7DF] bg-white p-5">
            <h4 className="flex items-center gap-2 text-xs font-bold text-[#1C1917]">
              <Calculator size={14} className="text-[#C89B2B]" />
              Historique immuable des coefficients ({snapshots.length})
            </h4>
            {snapshots.length === 0 ? (
              <p className="py-6 text-center text-xs text-stone-500">Aucun snapshot enregistré.</p>
            ) : (
              <ul className="mt-3 divide-y divide-[#F0EDE6] text-xs">
                {snapshots.map((snap) => (
                  <li
                    key={snap.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  >
                    <div>
                      <p className="font-mono font-semibold text-[#1C1917]">
                        {snap.old_coefficient ?? 'initial'} → {snap.new_coefficient} · Prix snapshot
                        : {fmtExactFcfa(snap.selling_price_snapshot_fcfa)}
                      </p>
                      <p className="text-[11px] text-stone-600">
                        Motif : {snap.reason || '—'} · par {snap.changed_by || 'Système'}
                      </p>
                    </div>
                    <span className="font-mono text-[10.5px] text-stone-500">
                      {formatDateTime(snap.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {subView === 'pricing' && (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl border border-[#EAE7DF] bg-white">
            <div className="border-b border-[#F0EDE6] px-5 py-3.5">
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
                <Calculator size={15} className="text-[#C89B2B]" />
                Prix &amp; Coefficients par lot / produit
              </h3>
              <p className="mt-0.5 text-[11px] text-stone-500">
                Toute modification fige un snapshot immuable — les anciennes ventes conservent leur
                prix historique.
              </p>
            </div>
            {lots.length === 0 ? (
              <p className="px-6 py-10 text-center text-xs text-stone-500">
                Aucun lot enregistré pour ajuster les coefficients.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-xs">
                  <thead className="border-b border-[#F0EDE6] bg-[#FCFCFB] text-[10.5px] uppercase tracking-[0.06em] text-stone-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Produit / Lot</th>
                      <th className="px-4 py-3 text-right font-semibold">
                        Coût unit. rendu (exact)
                      </th>
                      <th className="px-4 py-3 text-right font-semibold">Coeff actuel</th>
                      <th className="px-4 py-3 text-right font-semibold">Prix vente unit.</th>
                      <th className="px-4 py-3 text-right font-semibold">Marge unit.</th>
                      <th className="px-4 py-3 text-right font-semibold">
                        Nouveau coeff (snapshot)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0EDE6]">
                    {lots.map((lot) => {
                      const cost = Number(lot.unit_landed_cost_fcfa ?? 0)
                      const sell = Number(lot.selling_price_unit_fcfa ?? 0)
                      const margin = sell - cost
                      return (
                        <tr key={lot.id} className="hover:bg-[#FCFCFB]">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#1C1917]">{lot.label}</p>
                            <p className="text-[11px] text-stone-500">{lot.boutique}</p>
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {fmtExactFcfa(lot.unit_landed_cost_fcfa)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-[#8F6518]">
                            ×{String(lot.pricing_coefficient)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                            {fmtExactFcfa(lot.selling_price_unit_fcfa)}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-mono tabular-nums ${
                              margin >= 0 ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {fmtExactFcfa(margin)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {canManageFinance && (
                              <div className="inline-flex items-center gap-1.5">
                                <input
                                  inputMode="decimal"
                                  aria-label={`Nouveau coefficient pour ${lot.label}`}
                                  value={coeffDrafts[lot.id] ?? ''}
                                  onChange={(e) =>
                                    setCoeffDrafts((p) => ({ ...p, [lot.id]: e.target.value }))
                                  }
                                  placeholder="ex. 1.32"
                                  className="h-8 w-20 rounded-lg border border-[#EAE7DF] px-2 font-mono text-[11px] outline-none focus:border-[#D4AF37]"
                                />
                                <input
                                  aria-label={`Motif pour ${lot.label}`}
                                  value={coeffReasons[lot.id] ?? ''}
                                  onChange={(e) =>
                                    setCoeffReasons((p) => ({ ...p, [lot.id]: e.target.value }))
                                  }
                                  placeholder="Motif"
                                  className="h-8 w-28 rounded-lg border border-[#EAE7DF] px-2 text-[11px] outline-none focus:border-[#D4AF37]"
                                />
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void runAction(
                                      {
                                        action: 'update_coefficient',
                                        lot_id: lot.id,
                                        pricing_coefficient: coeffDrafts[lot.id],
                                        reason: coeffReasons[lot.id],
                                      },
                                      'Coefficient mis à jour avec snapshot immuable.',
                                      () => {
                                        setCoeffDrafts((p) => ({ ...p, [lot.id]: '' }))
                                        setCoeffReasons((p) => ({ ...p, [lot.id]: '' }))
                                      },
                                    )
                                  }
                                  className="h-8 rounded-lg bg-[#C89B2B] px-2.5 text-[11px] font-semibold text-white hover:bg-[#B28722] disabled:opacity-60"
                                >
                                  Figer
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <section className="rounded-2xl border border-[#EAE7DF] bg-white p-5">
            <h4 className="flex items-center gap-2 text-xs font-bold text-[#1C1917]">
              <Lock size={14} className="text-[#C89B2B]" />
              Historique figé sur les anciennes ventes ({snapshots.length})
            </h4>
            {snapshots.length === 0 ? (
              <p className="py-6 text-center text-xs text-stone-500">Aucun snapshot enregistré.</p>
            ) : (
              <ul className="mt-3 divide-y divide-[#F0EDE6] text-xs">
                {snapshots.map((snap) => (
                  <li
                    key={snap.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  >
                    <div>
                      <p className="font-mono font-semibold text-[#1C1917]">
                        {snap.old_coefficient ?? 'initial'} → {snap.new_coefficient} · Prix figé :{' '}
                        {fmtExactFcfa(snap.selling_price_snapshot_fcfa)}
                      </p>
                      <p className="text-[11px] text-stone-600">
                        Motif : {snap.reason || '—'} · par {snap.changed_by || 'Système'}
                      </p>
                    </div>
                    <span className="font-mono text-[10.5px] text-stone-500">
                      {formatDateTime(snap.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {subView === 'payments' && (
        <div className="space-y-4">
          {canManageFinance && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#EAE7DF] bg-white px-4 py-3">
              <p className="text-xs font-medium text-stone-600">
                Validation manuelle idempotente (formulaire replié par défaut)
              </p>
              <button
                type="button"
                onClick={() => toggleForm('validatePayment')}
                aria-expanded={openForms.validatePayment}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition ${
                  openForms.validatePayment
                    ? 'bg-[#C89B2B] text-white'
                    : 'border border-[#D4AF37] bg-[#FCF9F0] text-[#8F6518] hover:bg-[#F5E9C4]'
                }`}
              >
                <Plus size={14} />
                {openForms.validatePayment ? 'Fermer le formulaire' : 'Valider un paiement'}
              </button>
            </div>
          )}

          {canManageFinance && openForms.validatePayment && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const targetOpId = payOpId || operations[0]?.id
                if (!targetOpId) {
                  setFeedback({
                    type: 'error',
                    text: 'Créez d’abord une opération dans « Capital & Clôture » pour valider un paiement.',
                  })
                  return
                }
                const amt = parseNumeric(payAmount)
                if (!Number.isFinite(amt) || amt <= 0) {
                  setFeedback({ type: 'error', text: 'Le montant du paiement doit être > 0.' })
                  return
                }
                void runAction(
                  {
                    action: 'validate_payment',
                    operation_id: targetOpId,
                    investor_id: payInvestorId.trim() || null,
                    amount_fcfa: payAmount.trim(),
                    payment_type: payType,
                    idempotency_key: payKey.trim(),
                    reason: payReason.trim(),
                  },
                  'Paiement validé et inscrit au grand livre.',
                  () => {
                    setPayAmount('')
                    setPayKey('')
                    setPayReason('')
                  },
                )
              }}
              className="rounded-2xl border border-[#EAE7DF] bg-white p-5"
            >
              <h3 className="text-sm font-bold text-[#1C1917]">Validation manuelle idempotente</h3>
              <div className="mt-3">{renderOperationMissingNotice()}</div>
              <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label htmlFor="fin-pay-op" className={LABEL_CLS}>
                    Opération rattachée *
                  </label>
                  <select
                    id="fin-pay-op"
                    value={payOpId || operations[0]?.id || ''}
                    onChange={(e) => setPayOpId(e.target.value)}
                    disabled={operations.length === 0}
                    className={FIELD_CLS}
                  >
                    {operations.length === 0 ? (
                      <option value="">Aucune opération créée</option>
                    ) : (
                      operations.map((op) => (
                        <option key={op.id} value={op.id}>
                          {op.code} — {op.title}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label htmlFor="fin-pay-type" className={LABEL_CLS}>
                    Type de paiement *
                  </label>
                  <select
                    id="fin-pay-type"
                    value={payType}
                    onChange={(e) => setPayType(e.target.value as typeof payType)}
                    className={FIELD_CLS}
                  >
                    <option value="capital_in">Apport capital</option>
                    <option value="dividend_payout">Versement dividende</option>
                    <option value="early_withdrawal">Retrait anticipé</option>
                    <option value="refund">Remboursement</option>
                    <option value="expense_settlement">Règlement dépense</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="fin-pay-amount" className={LABEL_CLS}>
                    Montant exact (FCFA) *
                  </label>
                  <input
                    id="fin-pay-amount"
                    required
                    inputMode="decimal"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="ex. 250000"
                    className={`${FIELD_CLS} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="fin-pay-key" className={LABEL_CLS}>
                    Clé d’idempotence unique *
                  </label>
                  <input
                    id="fin-pay-key"
                    required
                    value={payKey}
                    onChange={(e) => setPayKey(e.target.value)}
                    placeholder="ex. PAY-2026-001"
                    className={`${FIELD_CLS} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="fin-pay-inv" className={LABEL_CLS}>
                    ID / e-mail investisseur (opt.)
                  </label>
                  <input
                    id="fin-pay-inv"
                    value={payInvestorId}
                    onChange={(e) => setPayInvestorId(e.target.value)}
                    placeholder="ex. investisseur@domaine.com"
                    className={FIELD_CLS}
                  />
                </div>
                <div>
                  <label htmlFor="fin-pay-reason" className={LABEL_CLS}>
                    Motif obligatoire *
                  </label>
                  <input
                    id="fin-pay-reason"
                    required
                    value={payReason}
                    onChange={(e) => setPayReason(e.target.value)}
                    placeholder="Justification du règlement"
                    className={FIELD_CLS}
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="mt-4 inline-flex h-10 items-center rounded-xl bg-[#C89B2B] px-4 text-xs font-semibold text-white hover:bg-[#B28722] disabled:opacity-60"
              >
                {busy ? 'Validation…' : 'Valider le paiement'}
              </button>
            </form>
          )}

          <div className="overflow-hidden rounded-2xl border border-[#EAE7DF] bg-white">
            {payments.length === 0 ? (
              <p className="px-6 py-10 text-center text-xs text-stone-500">
                Aucun paiement financier enregistré.
              </p>
            ) : (
              <ul className="divide-y divide-[#F0EDE6] text-xs">
                {payments.map((p) => (
                  <li
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5"
                  >
                    <div>
                      <p className="font-semibold text-[#1C1917]">
                        {PAYMENT_TYPE_LABELS[p.payment_type] ?? p.payment_type} ·{' '}
                        <span className="font-mono tabular-nums">
                          {fmtExactFcfa(p.amount_fcfa)}
                        </span>
                      </p>
                      <p className="font-mono text-[10.5px] text-stone-500">
                        Clé : {p.idempotency_key} · {p.validated_by} · {p.reason}
                      </p>
                    </div>
                    <span className="font-mono text-[10.5px] text-stone-500">
                      {formatDateTime(p.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {subView === 'ledger' && (
        <div className="space-y-4">
          {canManageFinance && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#EAE7DF] bg-white px-4 py-3">
              <p className="text-xs font-medium text-stone-600">
                Corrections compensatoires (formulaire replié par défaut)
              </p>
              <button
                type="button"
                onClick={() => toggleForm('recordCorrection')}
                aria-expanded={openForms.recordCorrection}
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition ${
                  openForms.recordCorrection
                    ? 'bg-[#C89B2B] text-white'
                    : 'border border-[#D4AF37] bg-[#FCF9F0] text-[#8F6518] hover:bg-[#F5E9C4]'
                }`}
              >
                <Plus size={14} />
                {openForms.recordCorrection ? 'Fermer le formulaire' : 'Ajouter une correction'}
              </button>
            </div>
          )}

          {canManageFinance && openForms.recordCorrection && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const targetOpId = corrOpId || operations[0]?.id
                if (!targetOpId) {
                  setFeedback({
                    type: 'error',
                    text: 'Créez d’abord une opération dans « Capital & Clôture » pour inscrire une écriture corrective.',
                  })
                  return
                }
                const amt = parseNumeric(corrAmount)
                if (!Number.isFinite(amt) || amt === 0) {
                  setFeedback({
                    type: 'error',
                    text: 'Le montant de correction doit être non nul (+ ou −).',
                  })
                  return
                }
                void runAction(
                  {
                    action: 'record_correction',
                    operation_id: targetOpId,
                    related_entry_id: corrRelatedId.trim() || null,
                    amount_fcfa: corrAmount.trim(),
                    reason: corrReason.trim(),
                  },
                  'Écriture corrective compensatoire enregistrée.',
                  () => {
                    setCorrAmount('')
                    setCorrRelatedId('')
                    setCorrReason('')
                  },
                )
              }}
              className="rounded-2xl border border-[#EAE7DF] bg-white p-5"
            >
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
                <Lock size={14} className="text-[#C89B2B]" />
                Écriture corrective compensatoire (aucune suppression d’historique)
              </h3>
              <div className="mt-3">{renderOperationMissingNotice()}</div>
              <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label htmlFor="fin-corr-op" className={LABEL_CLS}>
                    Opération rattachée *
                  </label>
                  <select
                    id="fin-corr-op"
                    value={corrOpId || operations[0]?.id || ''}
                    onChange={(e) => setCorrOpId(e.target.value)}
                    disabled={operations.length === 0}
                    className={FIELD_CLS}
                  >
                    {operations.length === 0 ? (
                      <option value="">Aucune opération créée</option>
                    ) : (
                      operations.map((op) => (
                        <option key={op.id} value={op.id}>
                          {op.code} — {op.title}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label htmlFor="fin-corr-amount" className={LABEL_CLS}>
                    Montant (+ ou − FCFA) *
                  </label>
                  <input
                    id="fin-corr-amount"
                    required
                    inputMode="decimal"
                    value={corrAmount}
                    onChange={(e) => setCorrAmount(e.target.value)}
                    placeholder="ex. -15000"
                    className={`${FIELD_CLS} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="fin-corr-rel" className={LABEL_CLS}>
                    UUID écriture corrigée (opt.)
                  </label>
                  <input
                    id="fin-corr-rel"
                    value={corrRelatedId}
                    onChange={(e) => setCorrRelatedId(e.target.value)}
                    placeholder="ex. uuid-de-ecriture"
                    className={`${FIELD_CLS} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="fin-corr-reason" className={LABEL_CLS}>
                    Motif obligatoire *
                  </label>
                  <input
                    id="fin-corr-reason"
                    required
                    value={corrReason}
                    onChange={(e) => setCorrReason(e.target.value)}
                    placeholder="Explication comptable"
                    className={FIELD_CLS}
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="mt-4 inline-flex h-10 items-center rounded-xl bg-[#C89B2B] px-4 text-xs font-semibold text-white hover:bg-[#B28722] disabled:opacity-60"
              >
                {busy ? 'Enregistrement…' : 'Ajouter la correction'}
              </button>
            </form>
          )}

          <div className="overflow-hidden rounded-2xl border border-[#EAE7DF] bg-white">
            <div className="border-b border-[#F0EDE6] px-5 py-3">
              <h4 className="text-xs font-bold text-[#1C1917]">
                Remboursements enregistrés ({refundPayments.length})
              </h4>
            </div>
            {refundPayments.length === 0 ? (
              <p className="px-6 py-8 text-center text-xs text-stone-500">
                Aucun remboursement enregistré dans le module financier.
              </p>
            ) : (
              <ul className="divide-y divide-[#F0EDE6] text-xs">
                {refundPayments.map((p) => (
                  <li
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-5 py-3"
                  >
                    <div>
                      <p className="font-semibold text-rose-800">
                        Remboursement ·{' '}
                        <span className="font-mono tabular-nums">
                          {fmtExactFcfa(p.amount_fcfa)}
                        </span>
                      </p>
                      <p className="font-mono text-[10.5px] text-stone-500">
                        Clé : {p.idempotency_key} · {p.validated_by} · {p.reason}
                      </p>
                    </div>
                    <span className="font-mono text-[10.5px] text-stone-500">
                      {formatDateTime(p.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#EAE7DF] bg-white">
            <div className="border-b border-[#F0EDE6] px-5 py-3">
              <h4 className="text-xs font-bold text-[#1C1917]">
                Écritures du grand livre immuable ({ledger.length})
              </h4>
            </div>
            {ledger.length === 0 ? (
              <p className="px-6 py-10 text-center text-xs text-stone-500">
                Aucune écriture dans le grand livre immuable.
              </p>
            ) : (
              <ul className="divide-y divide-[#F0EDE6] text-xs">
                {ledger.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5"
                  >
                    <div>
                      <p className="font-semibold text-[#1C1917]">
                        {LEDGER_ENTRY_LABELS[entry.entry_type] ?? entry.entry_type} ·{' '}
                        <span className="font-mono tabular-nums">
                          {fmtExactFcfa(entry.amount_fcfa)}
                        </span>
                      </p>
                      <p className="text-[11px] text-stone-600">
                        {entry.reason} · par {entry.created_by}
                      </p>
                    </div>
                    <span className="font-mono text-[10.5px] text-stone-500">
                      {formatDateTime(entry.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  )
}