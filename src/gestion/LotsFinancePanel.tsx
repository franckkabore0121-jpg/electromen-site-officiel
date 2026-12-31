import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Download,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Scale,
  ShieldAlert,
} from 'lucide-react'
import { useState } from 'react'
import { formatDateTime } from './config'
import { submitFinanceAction } from './dataService'
import type { FinanceBoutique, FinanceOverviewResponse } from './types'
const BOUTIQUES: readonly FinanceBoutique[] = [
  'Électronique',
  'Informatique',
  'Électrotechnique',
]
function fmtExactFcfa(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '0 FCFA'
  const num = Number(value)
  if (!Number.isFinite(num)) return `${String(value)} FCFA`
  return `${num.toLocaleString('fr-FR', { maximumFractionDigits: 4 })} FCFA`
}
export type FinanceSubView = 'operations' | 'lots' | 'pricing' | 'payments' | 'ledger'
interface LotsFinancePanelProps {
  overview: FinanceOverviewResponse | null
  sessionToken: string | null
  canManageFinance: boolean
  canManageDividends: boolean
  activeSubView?: FinanceSubView
  onSubViewChange?: (view: FinanceSubView) => void
  onRefresh: () => Promise<void>
  onNotify: (type: 'success' | 'error', text: string) => void
}
function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '')
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str
  return `"${safe.replace(/"/g, '""')}"`
}
export default function LotsFinancePanel({
  overview,
  sessionToken,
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
  // New operation form
  const [opCode, setOpCode] = useState('')
  const [opTitle, setOpTitle] = useState('')
  const [opBoutique, setOpBoutique] = useState<FinanceBoutique>('Électronique')
  const [opCapital, setOpCapital] = useState('')
  const [opSharePct, setOpSharePct] = useState('15')
  const [opReason, setOpReason] = useState('')
  // Update operation figures / share policy / early withdrawal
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
  const runAction = async (
    payload: Record<string, unknown>,
    successMsg: string,
    onDone?: () => void,
  ) => {
    setBusy(true)
    const res = await submitFinanceAction(payload, sessionToken)
    setBusy(false)
    if (!res.ok) {
      onNotify('error', res.error || 'Opération financière refusée.')
      return
    }
    onNotify(
      'success',
      res.idempotentReplay ? 'Paiement déjà enregistré (idempotence respectée).' : successMsg,
    )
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
  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#F3D06B] bg-white px-4 py-3.5 sm:px-5">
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
          <span>Périmètre : Électronique, Informatique, Électrotechnique</span>
        </div>
      </section>
      {overview?.error && (
        <div
          role="alert"
          className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#F3D06B] bg-white px-4 py-3 text-xs text-stone-700"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold text-[#1C1917]">Module Lots &amp; Finance indisponible</p>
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
              <span>Tables manquantes détectées (PGRST205 — aucune donnée fictive)</span>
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
            Réessayer
          </button>
        </div>
      )}
      {schemaWarnings.length > 0 && (
        <div
          role="status"
          className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#F3D06B] bg-white px-4 py-3 text-xs text-stone-700"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold text-[#1C1917]">Repli de compatibilité schéma actif</p>
              <ul className="mt-1 space-y-0.5 font-mono text-[11px] text-stone-600">
                {schemaWarnings.map((warn, idx) => (
                  <li key={`${idx}-${warn}`}>{warn}</li>
                ))}
              </ul>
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
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Capital engagé', value: fmtExactFcfa(summary?.total_capital_invested_fcfa) },
          { label: 'Capital récupéré / déduit', value: fmtExactFcfa(capitalRecoveredNum) },
          { label: 'Capital restant', value: fmtExactFcfa(summary?.total_remaining_capital_fcfa) },
          {
            label: 'Part investisseurs (12–18 %)',
            value: fmtExactFcfa(summary?.total_investor_share_fcfa),
            accent: 'text-[#8F6518]',
          },
          { label: 'CA encaissé', value: fmtExactFcfa(summary?.total_cash_collected_fcfa) },
          { label: 'COGS', value: fmtExactFcfa(summary?.total_cogs_fcfa) },
          { label: 'Dépenses imputables', value: fmtExactFcfa(summary?.total_expenses_fcfa) },
          {
            label: 'Résultat net',
            value: fmtExactFcfa(summary?.total_net_result_fcfa),
            accent:
              Number(summary?.total_net_result_fcfa ?? 0) > 0
                ? 'text-emerald-700'
                : Number(summary?.total_net_result_fcfa ?? 0) < 0
                  ? 'text-rose-700'
                  : 'text-[#1C1917]',
          },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-2xl border border-[#F3D06B] bg-white p-4">
            <p className="text-[11px] font-medium text-stone-500">{kpi.label}</p>
            <p
              className={`mt-1.5 font-mono text-[15px] font-bold tabular-nums ${kpi.accent ?? 'text-[#1C1917]'}`}
            >
              {kpi.value}
            </p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: 'operations', label: `Capital & Clôture (${operations.length})` },
            { id: 'lots', label: `Approvisionnements & Lots (${lots.length})` },
            { id: 'pricing', label: `Prix & Coefficients (${snapshots.length})` },
            { id: 'payments', label: `Paiements idempotents (${payments.length})` },
            { id: 'ledger', label: `Remboursements & Corrections (${ledger.length + refundPayments.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSubView(item.id)}
            className={`relative h-9 rounded-lg px-3.5 text-xs font-semibold transition ${
              subView === item.id
                ? 'border border-[#C89B2B] bg-[#FAF7EE] text-[#8F6518]'
                : 'border border-[#F3D06B] bg-white text-stone-600 hover:bg-stone-50 hover:text-[#1C1917]'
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
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#F3D06B] bg-white px-3 text-xs font-semibold text-[#1C1917] transition hover:bg-stone-50"
            >
              <Download size={13} className="text-[#C89B2B]" />
              Rapport CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubView('lots')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#C89B2B] px-3.5 text-xs font-semibold text-white transition hover:bg-[#B28722]"
          >
            <Plus size={14} />
            Nouvel approvisionnement
          </button>
        </div>
      </div>
      {subView === 'operations' && (
        <div className="space-y-4">
          {canManageFinance && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void runAction(
                  {
                    action: 'create_operation',
                    code: opCode,
                    title: opTitle,
                    boutique: opBoutique,
                    capital_invested_fcfa: opCapital,
                    investor_share_pct: opSharePct,
                    reason: opReason,
                  },
                  `Opération ${opCode} créée.`,
                  () => {
                    setOpCode('')
                    setOpTitle('')
                    setOpCapital('')
                    setOpReason('')
                  },
                )
              }}
              className="rounded-2xl border border-[#F3D06B] bg-white p-5"
            >
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
                <Plus size={15} className="text-[#C89B2B]" />
                Ouvrir une opération (hors prêt)
              </h3>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <input
                  required
                  value={opCode}
                  onChange={(e) => setOpCode(e.target.value)}
                  placeholder="Code (ex. OP-2026-01)"
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37] focus:bg-white"
                />
                <input
                  required
                  value={opTitle}
                  onChange={(e) => setOpTitle(e.target.value)}
                  placeholder="Intitulé de l’opération"
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37] focus:bg-white"
                />
                <select
                  value={opBoutique}
                  onChange={(e) => setOpBoutique(e.target.value as FinanceBoutique)}
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs font-medium outline-none focus:border-[#D4AF37]"
                >
                  {BOUTIQUES.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <input
                  required
                  inputMode="decimal"
                  value={opCapital}
                  onChange={(e) => setOpCapital(e.target.value)}
                  placeholder="Capital investi exact (NUMERIC)"
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 font-mono text-xs outline-none focus:border-[#D4AF37] focus:bg-white"
                />
                <input
                  required
                  inputMode="decimal"
                  value={opSharePct}
                  onChange={(e) => setOpSharePct(e.target.value)}
                  placeholder="Part investisseurs (12 à 18 %)"
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 font-mono text-xs outline-none focus:border-[#D4AF37] focus:bg-white"
                />
                <input
                  value={opReason}
                  onChange={(e) => setOpReason(e.target.value)}
                  placeholder="Motif / référence"
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37] focus:bg-white"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#C89B2B] px-4 text-xs font-semibold text-white transition hover:bg-[#B28722] disabled:opacity-60"
              >
                Créer l’opération
              </button>
            </form>
          )}
          <div className="overflow-hidden rounded-2xl border border-[#F3D06B] bg-white">
            {operations.length === 0 ? (
              <p className="px-6 py-12 text-center text-xs text-stone-500">
                Aucune opération financière enregistrée dans la base.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-xs">
                  <thead className="border-b border-[#F0EDE6] bg-[#FCFCFB] text-[10.5px] uppercase tracking-[0.06em] text-stone-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Opération</th>
                      <th className="px-4 py-3 font-semibold">Boutique</th>
                      <th className="px-4 py-3 text-right font-semibold">CA encaissé</th>
                      <th className="px-4 py-3 text-right font-semibold">COGS / Dép.</th>
                      <th className="px-4 py-3 text-right font-semibold">Résultat net</th>
                      <th className="px-4 py-3 text-right font-semibold">Part inv.</th>
                      <th className="px-4 py-3 text-right font-semibold">Capital restant</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0EDE6]">
                    {operations.map((op) => {
                      const netNum = Number(op.net_result_fcfa ?? 0)
                      return (
                        <tr key={op.id} className="hover:bg-[#FCFCFB]">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#1C1917]">{op.title}</p>
                            <p className="font-mono text-[10.5px] text-stone-500">
                              {op.code} · {op.status}
                              {op.is_override_active ? ` · Dérogation ${op.active_share_pct}%` : ` · ${op.active_share_pct}%`}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-stone-700">{op.boutique}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {fmtExactFcfa(op.cash_collected_fcfa)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-stone-600">
                            {fmtExactFcfa(op.cogs_fcfa)} / {fmtExactFcfa(op.expenses_fcfa)}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-mono font-bold tabular-nums ${
                              netNum > 0
                                ? 'text-emerald-700'
                                : netNum < 0
                                  ? 'text-rose-700'
                                  : 'text-[#1C1917]'
                            }`}
                          >
                            {fmtExactFcfa(op.net_result_fcfa)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#8F6518]">
                            {fmtExactFcfa(op.investor_share_fcfa)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                            {fmtExactFcfa(op.remaining_capital_fcfa)}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          {operations.length > 0 && canManageFinance && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void runAction(
                    {
                      action: 'update_operation_figures',
                      operation_id: selectedOpId || operations[0]?.id,
                      cash_collected_fcfa: figCash || undefined,
                      cogs_fcfa: figCogs || undefined,
                      expenses_fcfa: figExpenses || undefined,
                      reason: figReason,
                    },
                    'Montants opération mis à jour et audités.',
                    () => {
                      setFigCash('')
                      setFigCogs('')
                      setFigExpenses('')
                      setFigReason('')
                    },
                  )
                }}
                className="space-y-3 rounded-2xl border border-[#F3D06B] bg-white p-5"
              >
                <h4 className="text-xs font-bold text-[#1C1917]">
                  Mettre à jour CA / COGS / Dépenses (imputation auto des pertes)
                </h4>
                <select
                  value={selectedOpId || operations[0]?.id || ''}
                  onChange={(e) => setSelectedOpId(e.target.value)}
                  className="h-9 w-full rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
                >
                  {operations.map((op) => (
                    <option key={op.id} value={op.id}>
                      {op.code} — {op.title}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    inputMode="decimal"
                    value={figCash}
                    onChange={(e) => setFigCash(e.target.value)}
                    placeholder="CA encaissé"
                    className="h-9 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-2.5 font-mono text-xs outline-none focus:border-[#D4AF37]"
                  />
                  <input
                    inputMode="decimal"
                    value={figCogs}
                    onChange={(e) => setFigCogs(e.target.value)}
                    placeholder="COGS"
                    className="h-9 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-2.5 font-mono text-xs outline-none focus:border-[#D4AF37]"
                  />
                  <input
                    inputMode="decimal"
                    value={figExpenses}
                    onChange={(e) => setFigExpenses(e.target.value)}
                    placeholder="Dépenses"
                    className="h-9 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-2.5 font-mono text-xs outline-none focus:border-[#D4AF37]"
                  />
                </div>
                <input
                  required
                  value={figReason}
                  onChange={(e) => setFigReason(e.target.value)}
                  placeholder="Motif obligatoire (journalisé dans public.audit_logs)"
                  className="h-9 w-full rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex h-9 items-center rounded-lg bg-[#C89B2B] px-3.5 text-xs font-semibold text-white hover:bg-[#B28722] disabled:opacity-60"
                >
                  Enregistrer
                </button>
              </form>
              <div className="space-y-4">
                {canManageDividends && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      void runAction(
                        {
                          action: 'update_share_policy',
                          operation_id: selectedOpId || operations[0]?.id,
                          investor_share_pct: policyPct,
                          override_enabled: overrideEnabled,
                          override_pct: overrideEnabled ? overridePct : undefined,
                          reason: policyReason,
                        },
                        'Politique de partage mise à jour et auditée.',
                        () => setPolicyReason(''),
                      )
                    }}
                    className="space-y-3 rounded-2xl border border-[#F3D06B] bg-white p-5"
                  >
                    <h4 className="text-xs font-bold text-[#1C1917]">
                      Politique de partage (12–18 % standard ou dérogation auditée)
                    </h4>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        inputMode="decimal"
                        value={policyPct}
                        onChange={(e) => setPolicyPct(e.target.value)}
                        placeholder="Standard (12 à 18 %)"
                        className="h-9 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-2.5 font-mono text-xs outline-none focus:border-[#D4AF37]"
                      />
                      <label className="flex items-center gap-2 text-xs text-stone-700">
                        <input
                          type="checkbox"
                          checked={overrideEnabled}
                          onChange={(e) => setOverrideEnabled(e.target.checked)}
                        />
                        Dérogation explicite
                      </label>
                    </div>
                    {overrideEnabled && (
                      <input
                        required
                        inputMode="decimal"
                        value={overridePct}
                        onChange={(e) => setOverridePct(e.target.value)}
                        placeholder="Taux dérogatoire (%)"
                        className="h-9 w-full rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 font-mono text-xs outline-none focus:border-[#D4AF37]"
                      />
                    )}
                    <input
                      required={overrideEnabled}
                      value={policyReason}
                      onChange={(e) => setPolicyReason(e.target.value)}
                      placeholder="Justification obligatoire pour toute dérogation"
                      className="h-9 w-full rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex h-9 items-center rounded-lg border border-[#D4AF37] bg-white px-3.5 text-xs font-semibold text-[#8F6518] hover:bg-[#FCF9F0] disabled:opacity-60"
                    >
                      Appliquer la règle
                    </button>
                  </form>
                )}
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    void runAction(
                      {
                        action: 'record_early_withdrawal',
                        operation_id: selectedOpId || operations[0]?.id,
                        amount_fcfa: withdrawAmount,
                        reason: withdrawReason,
                      },
                      'Retrait anticipé manuel enregistré.',
                      () => {
                        setWithdrawAmount('')
                        setWithdrawReason('')
                      },
                    )
                  }}
                  className="space-y-3 rounded-2xl border border-[#F3D06B] bg-white p-5"
                >
                  <h4 className="text-xs font-bold text-[#1C1917]">Retrait anticipé manuel</h4>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      required
                      inputMode="decimal"
                      value={withdrawAmount}
                      onChange={(e) => setWithdrawAmount(e.target.value)}
                      placeholder="Montant exact (FCFA)"
                      className="h-9 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 font-mono text-xs outline-none focus:border-[#D4AF37]"
                    />
                    <input
                      required
                      value={withdrawReason}
                      onChange={(e) => setWithdrawReason(e.target.value)}
                      placeholder="Motif obligatoire"
                      className="h-9 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex h-9 items-center rounded-lg border border-stone-300 bg-white px-3.5 text-xs font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-60"
                  >
                    Enregistrer le retrait
                  </button>
                </form>
                {(() => {
                  const activeOp = operations.find(
                    (op) => op.id === (selectedOpId || operations[0]?.id),
                  )
                  const alreadyClosed = activeOp?.status === 'closed'
                  return (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        if (!activeOp || alreadyClosed) return
                        void runAction(
                          {
                            action: 'close_operation',
                            operation_id: activeOp.id,
                            reason: closeReason,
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
                          Clôturer l’opération ({activeOp?.code ?? '—'})
                        </h4>
                        {alreadyClosed && (
                          <span className="rounded-md border border-stone-300 bg-white px-2 py-0.5 text-[10.5px] font-semibold text-stone-600">
                            Déjà clôturée
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-stone-600">
                        Inscrit la part investisseurs (si bénéfice net positif) ou l’imputation de perte au grand livre et journalise la clôture dans <span className="font-mono">public.audit_logs</span>.
                      </p>
                      <input
                        required
                        minLength={5}
                        disabled={alreadyClosed}
                        value={closeReason}
                        onChange={(e) => setCloseReason(e.target.value)}
                        placeholder="Motif de clôture obligatoire (min. 5 caractères)"
                        className="h-9 w-full rounded-xl border border-[#F3D06B] bg-white px-3 text-xs outline-none focus:border-[#D4AF37] disabled:bg-stone-100"
                      />
                      <button
                        type="submit"
                        disabled={busy || alreadyClosed || closeReason.trim().length < 5}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#C89B2B] px-3.5 text-xs font-semibold text-white hover:bg-[#B28722] disabled:opacity-50"
                      >
                        <Lock size={13} />
                        Clôturer l’opération
                      </button>
                    </form>
                  )
                })()}
              </div>
            </div>
          )}
        </div>
      )}
      {subView === 'lots' && (
        <div className="space-y-4">
          {canManageFinance && operations.length > 0 && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void runAction(
                  {
                    action: 'create_lot',
                    operation_id: lotOpId || operations[0]?.id,
                    boutique: lotBoutique,
                    label: lotLabel,
                    quantity: lotQty,
                    unit_purchase_fcfa: lotUnitPurchase,
                    transport_fcfa: lotTransport,
                    customs_fcfa: lotCustoms,
                    other_fees_fcfa: lotOtherFees,
                    pricing_coefficient: lotCoeff,
                  },
                  `Lot « ${lotLabel} » ajouté (NUMERIC exact).`,
                  () => {
                    setLotLabel('')
                    setLotQty('')
                    setLotUnitPurchase('')
                  },
                )
              }}
              className="rounded-2xl border border-[#F3D06B] bg-white p-5"
            >
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
                <Layers size={15} className="text-[#C89B2B]" />
                + Nouvel approvisionnement / lot (NUMERIC exact sans arrondi prématuré)
              </h3>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <select
                  value={lotOpId || operations[0]?.id || ''}
                  onChange={(e) => setLotOpId(e.target.value)}
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
                >
                  {operations.map((op) => (
                    <option key={op.id} value={op.id}>
                      {op.code} — {op.title}
                    </option>
                  ))}
                </select>
                <select
                  value={lotBoutique}
                  onChange={(e) => setLotBoutique(e.target.value as FinanceBoutique)}
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
                >
                  {BOUTIQUES.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <input
                  required
                  value={lotLabel}
                  onChange={(e) => setLotLabel(e.target.value)}
                  placeholder="Désignation du lot"
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37] sm:col-span-2"
                />
                <input
                  required
                  inputMode="decimal"
                  value={lotQty}
                  onChange={(e) => setLotQty(e.target.value)}
                  placeholder="Quantité"
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 font-mono text-xs outline-none focus:border-[#D4AF37]"
                />
                <input
                  required
                  inputMode="decimal"
                  value={lotUnitPurchase}
                  onChange={(e) => setLotUnitPurchase(e.target.value)}
                  placeholder="Prix achat unit. (FCFA)"
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 font-mono text-xs outline-none focus:border-[#D4AF37]"
                />
                <input
                  inputMode="decimal"
                  value={lotTransport}
                  onChange={(e) => setLotTransport(e.target.value)}
                  placeholder="Transport (FCFA)"
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 font-mono text-xs outline-none focus:border-[#D4AF37]"
                />
                <input
                  inputMode="decimal"
                  value={lotCustoms}
                  onChange={(e) => setLotCustoms(e.target.value)}
                  placeholder="Douane (FCFA)"
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 font-mono text-xs outline-none focus:border-[#D4AF37]"
                />
                <input
                  inputMode="decimal"
                  value={lotOtherFees}
                  onChange={(e) => setLotOtherFees(e.target.value)}
                  placeholder="Autres frais (FCFA)"
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 font-mono text-xs outline-none focus:border-[#D4AF37]"
                />
                <input
                  required
                  inputMode="decimal"
                  value={lotCoeff}
                  onChange={(e) => setLotCoeff(e.target.value)}
                  placeholder="Coefficient (ex. 1.25)"
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 font-mono text-xs outline-none focus:border-[#D4AF37]"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#C89B2B] px-4 text-xs font-semibold text-white hover:bg-[#B28722] disabled:opacity-60"
              >
                Enregistrer le lot
              </button>
            </form>
          )}
          <div className="overflow-hidden rounded-2xl border border-[#F3D06B] bg-white">
            {lots.length === 0 ? (
              <p className="px-6 py-12 text-center text-xs text-stone-500">
                Aucun lot enregistré.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] text-left text-xs">
                  <thead className="border-b border-[#F0EDE6] bg-[#FCFCFB] text-[10.5px] uppercase tracking-[0.06em] text-stone-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Lot</th>
                      <th className="px-4 py-3 text-right font-semibold">Qté</th>
                      <th className="px-4 py-3 text-right font-semibold">Coût rendu total</th>
                      <th className="px-4 py-3 text-right font-semibold">Coût unit. rendu</th>
                      <th className="px-4 py-3 text-right font-semibold">Coeff / Prix vente</th>
                      <th className="px-4 py-3 text-right font-semibold">Nouveau coeff (snapshot)</th>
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
                                value={coeffDrafts[lot.id] ?? ''}
                                onChange={(e) =>
                                  setCoeffDrafts((p) => ({ ...p, [lot.id]: e.target.value }))
                                }
                                placeholder="ex. 1.32"
                                className="h-8 w-20 rounded-lg border border-[#F3D06B] px-2 font-mono text-[11px]"
                              />
                              <input
                                value={coeffReasons[lot.id] ?? ''}
                                onChange={(e) =>
                                  setCoeffReasons((p) => ({ ...p, [lot.id]: e.target.value }))
                                }
                                placeholder="Motif"
                                className="h-8 w-28 rounded-lg border border-[#F3D06B] px-2 text-[11px]"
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
            )}
          </div>
          <section className="rounded-2xl border border-[#F3D06B] bg-white p-5">
            <h4 className="flex items-center gap-2 text-xs font-bold text-[#1C1917]">
              <Calculator size={14} className="text-[#C89B2B]" />
              Historique immuable des coefficients
            </h4>
            {snapshots.length === 0 ? (
              <p className="py-6 text-center text-xs text-stone-500">Aucun snapshot enregistré.</p>
            ) : (
              <ul className="mt-3 divide-y divide-[#F0EDE6] text-xs">
                {snapshots.map((snap) => (
                  <li key={snap.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <p className="font-mono font-semibold text-[#1C1917]">
                        {snap.old_coefficient ?? 'initial'} → {snap.new_coefficient} · Prix snapshot :{' '}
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
      {subView === 'pricing' && (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl border border-[#F3D06B] bg-white">
            <div className="border-b border-[#F0EDE6] px-5 py-3.5">
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
                <Calculator size={15} className="text-[#C89B2B]" />
                Prix &amp; Coefficients par lot / produit
              </h3>
              <p className="mt-0.5 text-[11px] text-stone-500">
                Toute modification fige un snapshot immuable — les anciennes ventes conservent leur prix historique.
              </p>
            </div>
            {lots.length === 0 ? (
              <p className="px-6 py-12 text-center text-xs text-stone-500">
                Aucun lot enregistré pour ajuster les coefficients.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-xs">
                  <thead className="border-b border-[#F0EDE6] bg-[#FCFCFB] text-[10.5px] uppercase tracking-[0.06em] text-stone-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Produit / Lot</th>
                      <th className="px-4 py-3 text-right font-semibold">Coût unit. rendu (exact)</th>
                      <th className="px-4 py-3 text-right font-semibold">Coeff actuel</th>
                      <th className="px-4 py-3 text-right font-semibold">Prix vente unit.</th>
                      <th className="px-4 py-3 text-right font-semibold">Marge unit.</th>
                      <th className="px-4 py-3 text-right font-semibold">Nouveau coeff (snapshot)</th>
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
                                  value={coeffDrafts[lot.id] ?? ''}
                                  onChange={(e) =>
                                    setCoeffDrafts((p) => ({ ...p, [lot.id]: e.target.value }))
                                  }
                                  placeholder="ex. 1.32"
                                  className="h-8 w-20 rounded-lg border border-[#F3D06B] px-2 font-mono text-[11px]"
                                />
                                <input
                                  value={coeffReasons[lot.id] ?? ''}
                                  onChange={(e) =>
                                    setCoeffReasons((p) => ({ ...p, [lot.id]: e.target.value }))
                                  }
                                  placeholder="Motif"
                                  className="h-8 w-28 rounded-lg border border-[#F3D06B] px-2 text-[11px]"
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
          <section className="rounded-2xl border border-[#F3D06B] bg-white p-5">
            <h4 className="flex items-center gap-2 text-xs font-bold text-[#1C1917]">
              <Lock size={14} className="text-[#C89B2B]" />
              Historique figé sur les anciennes ventes ({snapshots.length})
            </h4>
            {snapshots.length === 0 ? (
              <p className="py-6 text-center text-xs text-stone-500">Aucun snapshot enregistré.</p>
            ) : (
              <ul className="mt-3 divide-y divide-[#F0EDE6] text-xs">
                {snapshots.map((snap) => (
                  <li key={snap.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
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
          {canManageFinance && operations.length > 0 && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void runAction(
                  {
                    action: 'validate_payment',
                    operation_id: payOpId || operations[0]?.id,
                    investor_id: payInvestorId || null,
                    amount_fcfa: payAmount,
                    payment_type: payType,
                    idempotency_key: payKey,
                    reason: payReason,
                  },
                  'Paiement validé et inscrit au grand livre.',
                  () => {
                    setPayAmount('')
                    setPayKey('')
                    setPayReason('')
                  },
                )
              }}
              className="rounded-2xl border border-[#F3D06B] bg-white p-5"
            >
              <h3 className="text-sm font-bold text-[#1C1917]">
                Validation manuelle idempotente
              </h3>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <select
                  value={payOpId || operations[0]?.id || ''}
                  onChange={(e) => setPayOpId(e.target.value)}
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
                >
                  {operations.map((op) => (
                    <option key={op.id} value={op.id}>
                      {op.code} — {op.title}
                    </option>
                  ))}
                </select>
                <select
                  value={payType}
                  onChange={(e) => setPayType(e.target.value as typeof payType)}
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
                >
                  <option value="capital_in">Apport capital</option>
                  <option value="dividend_payout">Versement dividende</option>
                  <option value="early_withdrawal">Retrait anticipé</option>
                  <option value="refund">Remboursement</option>
                  <option value="expense_settlement">Règlement dépense</option>
                </select>
                <input
                  required
                  inputMode="decimal"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="Montant exact (FCFA)"
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 font-mono text-xs outline-none focus:border-[#D4AF37]"
                />
                <input
                  required
                  value={payKey}
                  onChange={(e) => setPayKey(e.target.value)}
                  placeholder="Clé d’idempotence unique (ex. PAY-2026-001)"
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 font-mono text-xs outline-none focus:border-[#D4AF37]"
                />
                <input
                  value={payInvestorId}
                  onChange={(e) => setPayInvestorId(e.target.value)}
                  placeholder="ID / e-mail investisseur (optionnel)"
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
                />
                <input
                  required
                  value={payReason}
                  onChange={(e) => setPayReason(e.target.value)}
                  placeholder="Motif obligatoire"
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="mt-4 inline-flex h-9 items-center rounded-lg bg-[#C89B2B] px-4 text-xs font-semibold text-white hover:bg-[#B28722] disabled:opacity-60"
              >
                Valider le paiement
              </button>
            </form>
          )}
          <div className="overflow-hidden rounded-2xl border border-[#F3D06B] bg-white">
            {payments.length === 0 ? (
              <p className="px-6 py-12 text-center text-xs text-stone-500">
                Aucun paiement financier enregistré.
              </p>
            ) : (
              <ul className="divide-y divide-[#F0EDE6] text-xs">
                {payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5">
                    <div>
                      <p className="font-semibold text-[#1C1917]">
                        {p.payment_type} · {fmtExactFcfa(p.amount_fcfa)}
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
          {canManageFinance && operations.length > 0 && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void runAction(
                  {
                    action: 'record_correction',
                    operation_id: corrOpId || operations[0]?.id,
                    related_entry_id: corrRelatedId || null,
                    amount_fcfa: corrAmount,
                    reason: corrReason,
                  },
                  'Écriture corrective compensatoire enregistrée.',
                  () => {
                    setCorrAmount('')
                    setCorrRelatedId('')
                    setCorrReason('')
                  },
                )
              }}
              className="rounded-2xl border border-[#F3D06B] bg-white p-5"
            >
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
                <Lock size={14} className="text-[#C89B2B]" />
                Écriture corrective compensatoire (aucune suppression autorisée)
              </h3>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <select
                  value={corrOpId || operations[0]?.id || ''}
                  onChange={(e) => setCorrOpId(e.target.value)}
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
                >
                  {operations.map((op) => (
                    <option key={op.id} value={op.id}>
                      {op.code} — {op.title}
                    </option>
                  ))}
                </select>
                <input
                  required
                  inputMode="decimal"
                  value={corrAmount}
                  onChange={(e) => setCorrAmount(e.target.value)}
                  placeholder="Montant (+ ou -)"
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 font-mono text-xs outline-none focus:border-[#D4AF37]"
                />
                <input
                  value={corrRelatedId}
                  onChange={(e) => setCorrRelatedId(e.target.value)}
                  placeholder="UUID écriture corrigée (opt.)"
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 font-mono text-xs outline-none focus:border-[#D4AF37]"
                />
                <input
                  required
                  value={corrReason}
                  onChange={(e) => setCorrReason(e.target.value)}
                  placeholder="Motif obligatoire"
                  className="h-10 rounded-xl border border-[#F3D06B] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="mt-4 inline-flex h-9 items-center rounded-lg bg-[#C89B2B] px-4 text-xs font-semibold text-white hover:bg-[#B28722] disabled:opacity-60"
              >
                Ajouter la correction
              </button>
            </form>
          )}
          <div className="overflow-hidden rounded-2xl border border-[#F3D06B] bg-white">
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
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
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
          <div className="overflow-hidden rounded-2xl border border-[#F3D06B] bg-white">
            <div className="border-b border-[#F0EDE6] px-5 py-3">
              <h4 className="text-xs font-bold text-[#1C1917]">
                Écritures du grand livre immuable ({ledger.length}) — aucune suppression d’historique
              </h4>
            </div>
            {ledger.length === 0 ? (
              <p className="px-6 py-12 text-center text-xs text-stone-500">
                Aucune écriture dans le grand livre immuable.
              </p>
            ) : (
              <ul className="divide-y divide-[#F0EDE6] text-xs">
                {ledger.map((entry) => (
                  <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5">
                    <div>
                      <p className="font-semibold text-[#1C1917]">
                        {entry.entry_type} ·{' '}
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