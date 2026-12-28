import {
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  History,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  Search,
  TrendingUp,
  Users,
  X,
  XCircle,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import Logo from '../components/Logo'
import { supabase } from '../lib/supabase'
import {
  GESTION_AUTH_REQUIRED,
  formatDateTime,
  formatFcfa,
  getStatusMeta,
} from './config'
import {
  buildPaymentsFeed,
  fetchGestionAuditLogs,
  fetchGestionInvestments,
  fetchGestionOrders,
  submitInvestmentDecision,
  submitOrderStatusUpdate,
} from './dataService'
import GestionLoginView from './GestionLoginView'
import GestionManagersPanel from './GestionManagersPanel'
import type {
  GestionAuditLog,
  GestionInvestmentRecord,
  GestionOrderRecord,
  GestionSession,
  GestionTab,
} from './types'
import { useGestionPWA } from './useGestionPWA'

const NAV_ITEMS: Array<{
  id: GestionTab
  label: string
  icon: typeof LayoutDashboard
}> = [
  { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
  { id: 'orders', label: 'Commandes', icon: ClipboardList },
  { id: 'payments', label: 'Paiements', icon: CreditCard },
  { id: 'investments', label: 'Investissements', icon: TrendingUp },
  { id: 'managers', label: 'Rôles / Accès', icon: Users },
  { id: 'logs', label: 'Historique / Logs', icon: History },
]

export default function GestionApp() {
  const [session, setSession] = useState<GestionSession | null>(null)
  const [activeTab, setActiveTab] = useState<GestionTab>('dashboard')
  const [investments, setInvestments] = useState<GestionInvestmentRecord[]>([])
  const [orders, setOrders] = useState<GestionOrderRecord[]>([])
  const [logs, setLogs] = useState<GestionAuditLog[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null)
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  )
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const [invFilter, setInvFilter] = useState<'all' | 'pending' | 'confirmed' | 'rejected'>('all')
  const [invSearch, setInvSearch] = useState('')
  const [orderSearch, setOrderSearch] = useState('')
  const [logFilter, setLogFilter] = useState<string>('all')
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({})
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [showIOSGuide, setShowIOSGuide] = useState(false)

  const pwa = useGestionPWA()
  const actorEmail = session?.user.email ?? 'gestion-test@electromen'

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text })
    window.setTimeout(() => {
      setToast((current) => (current?.text === text ? null : current))
    }, 3600)
  }, [])

  const loadAll = useCallback(async () => {
    setIsLoading(true)
    try {
      const [invRes, ordRes, logRes] = await Promise.all([
        fetchGestionInvestments(),
        fetchGestionOrders(),
        fetchGestionAuditLogs(),
      ])
      setInvestments(invRes.items)
      setOrders(ordRes)
      setLogs(logRes)
      setLastSyncedAt(new Date())
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  // Real-time synchronization on the single Supabase database.
  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let timer: number | undefined
    const scheduleReload = () => {
      if (timer !== undefined) window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        timer = undefined
        void loadAll()
      }, 280)
    }

    const channel = client
      .channel('gestion-portal-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, scheduleReload)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'gestion_audit_logs' },
        scheduleReload,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'investments' },
        scheduleReload,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'share_subscriptions' },
        scheduleReload,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'fund_requests' },
        scheduleReload,
      )
      .subscribe()

    return () => {
      if (timer !== undefined) window.clearTimeout(timer)
      void client.removeChannel(channel).catch(() => undefined)
    }
  }, [loadAll])

  const payments = useMemo(() => buildPaymentsFeed(investments, orders), [investments, orders])

  const kpis = useMemo(() => {
    const pendingInv = investments.filter((i) => getStatusMeta(i.status).group === 'pending')
    const confirmedInv = investments.filter((i) => getStatusMeta(i.status).group === 'confirmed')
    const pendingOrders = orders.filter((o) => getStatusMeta(o.status).group === 'pending')
    const paymentsTotal = payments
      .filter((p) => {
        const g = getStatusMeta(p.status).group
        return g === 'confirmed' || g === 'completed'
      })
      .reduce((sum, p) => sum + p.amountFcfa, 0)

    return {
      pendingInvestmentsCount: pendingInv.length,
      pendingInvestmentsAmount: pendingInv.reduce((sum, i) => sum + i.amountFcfa, 0),
      confirmedInvestmentsCount: confirmedInv.length,
      confirmedInvestmentsAmount: confirmedInv.reduce((sum, i) => sum + i.amountFcfa, 0),
      ordersCount: orders.length,
      pendingOrdersCount: pendingOrders.length,
      paymentsCount: payments.length,
      paymentsTotal,
    }
  }, [investments, orders, payments])

  const filteredInvestments = useMemo(() => {
    const q = invSearch.trim().toLocaleLowerCase('fr')
    return investments.filter((item) => {
      if (invFilter !== 'all' && getStatusMeta(item.status).group !== invFilter) return false
      if (!q) return true
      return `${item.investorName} ${item.investorEmail ?? ''} ${item.title} ${item.reference ?? ''} ${item.message ?? ''}`
        .toLocaleLowerCase('fr')
        .includes(q)
    })
  }, [invFilter, invSearch, investments])

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLocaleLowerCase('fr')
    if (!q) return orders
    return orders.filter((order) =>
      `${order.order_code} ${order.customer_name} ${order.customer_phone} ${order.city}`
        .toLocaleLowerCase('fr')
        .includes(q),
    )
  }, [orderSearch, orders])

  const filteredLogs = useMemo(() => {
    if (logFilter === 'all') return logs
    return logs.filter((log) => log.entity_type === logFilter)
  }, [logFilter, logs])

  const handleDecision = async (
    record: GestionInvestmentRecord,
    decision: 'confirmed' | 'rejected',
  ) => {
    const key = `${record.sourceTable}-${record.id}`
    setBusyKey(key)
    const note = decisionNotes[key] ?? ''
    const result = await submitInvestmentDecision({
      record,
      decision,
      note,
      actorEmail,
      sessionToken: session?.token ?? null,
    })
    setBusyKey(null)
    if (!result.ok) {
      showToast('error', result.error || 'Échec de la mise à jour.')
      return
    }
    showToast(
      'success',
      decision === 'confirmed'
        ? 'Investissement confirmé et synchronisé (source: gestion_web).'
        : 'Investissement refusé et synchronisé (source: gestion_web).',
    )
    setDecisionNotes((prev) => ({ ...prev, [key]: '' }))
    await loadAll()
  }

  const handleOrderStatus = async (
    order: GestionOrderRecord,
    status: 'pending' | 'confirmed' | 'completed' | 'cancelled',
  ) => {
    setBusyKey(`ord-${order.order_code || order.id}`)
    const result = await submitOrderStatusUpdate({
      order,
      status,
      actorEmail,
      sessionToken: session?.token ?? null,
    })
    setBusyKey(null)
    if (!result.ok) {
      showToast('error', result.error || 'Impossible de modifier le statut.')
      return
    }
    showToast('success', `Statut commande ${order.order_code} mis à jour.`)
    await loadAll()
  }

  const handleInstallClick = async () => {
    const outcome = await pwa.triggerInstall()
    if (outcome === 'ios') {
      setShowIOSGuide(true)
    }
  }

  if (GESTION_AUTH_REQUIRED && !session) {
    return <GestionLoginView onAuthenticated={setSession} />
  }

  const syncTimeLabel = lastSyncedAt
    ? lastSyncedAt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
    : null

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F7F5] text-[#1C1917]">
      {/* Unified Executive Brand Header */}
      <header className="sticky top-0 z-30 border-b border-[#EAE7DF] bg-white/95 shadow-[0_6px_24px_-20px_rgba(28,25,23,0.18)] backdrop-blur-md">
        <div className="h-[2.5px] w-full bg-gradient-to-r from-[#F3D06B] via-[#D4AF37] to-[#C89B2B]" />

        {/* Primary Banner Row */}
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Logo />
            <span aria-hidden="true" className="hidden h-7 w-px bg-[#EAE7DF] sm:block" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-[15px] font-bold tracking-tight text-[#1C1917] sm:text-base">
                  Espace de Gestion
                </h1>
                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${
                    !isOnline
                      ? 'border-rose-200 bg-rose-50 text-rose-800'
                      : isLoading
                        ? 'border-amber-200 bg-amber-50 text-amber-800'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  }`}
                >
                  <span
                    className={`size-1.5 rounded-full ${
                      !isOnline
                        ? 'bg-rose-500'
                        : isLoading
                          ? 'animate-pulse bg-amber-500'
                          : 'bg-emerald-500'
                    }`}
                  />
                  <span>
                    {!isOnline
                      ? 'Hors ligne'
                      : isLoading
                        ? 'Synchronisation…'
                        : syncTimeLabel
                          ? `Synchronisé · ${syncTimeLabel}`
                          : 'Synchronisé'}
                  </span>
                </span>
              </div>
              <p className="hidden truncate text-[11px] text-stone-500 sm:block">
                Base centrale temps réel · Commandes, paiements, investissements et accès
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {!pwa.isInstalled && (
              <button
                type="button"
                onClick={() => void handleInstallClick()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E6D5A3] bg-[#FCF9F0] px-3 text-[11.5px] font-semibold text-[#7A6126] transition hover:border-[#D4AF37] hover:bg-[#F7EED3] active:scale-[0.98]"
                title="Installer l’application ELECTRO-MEN Gestion"
              >
                <Download size={14} className="shrink-0 text-[#C89B2B]" />
                <span className="hidden md:inline">Installer l’application</span>
                <span className="md:hidden">Installer</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={isLoading}
              aria-label="Actualiser les données"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs font-semibold text-[#1C1917] transition hover:border-[#D4AF37] disabled:opacity-60"
            >
              <RefreshCw
                size={14}
                className={`text-[#C89B2B] ${isLoading ? 'animate-spin' : ''}`}
              />
              <span className="hidden sm:inline">Actualiser</span>
            </button>

            {!GESTION_AUTH_REQUIRED ? (
              <span className="hidden rounded-full border border-amber-200 bg-amber-50/90 px-2.5 py-1 text-[10.5px] font-semibold text-amber-900 lg:inline-flex">
                Mode test
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setSession(null)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#EAE7DF] bg-white px-3 text-xs font-semibold text-stone-600 transition hover:border-stone-300 hover:bg-stone-50"
              >
                <LogOut size={14} />
                <span className="hidden sm:inline">Déconnexion</span>
              </button>
            )}
          </div>
        </div>

        {/* Tab Navigation Row */}
        <div className="border-t border-[#F0EDE6] bg-[#FCFCFB]/80">
          <nav
            aria-label="Navigation Espace de Gestion"
            className="em-no-scrollbar mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 sm:px-6"
          >
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id
              const badgeCount =
                id === 'orders'
                  ? kpis.pendingOrdersCount
                  : id === 'investments'
                    ? kpis.pendingInvestmentsCount
                    : 0
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setActiveTab(id)}
                  className={`relative inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap px-3.5 text-[12.5px] font-semibold transition ${
                    active
                      ? 'text-[#7A6126]'
                      : 'text-stone-600 hover:text-[#1C1917]'
                  }`}
                >
                  <Icon
                    size={15}
                    className={active ? 'text-[#C89B2B]' : 'text-stone-400'}
                  />
                  <span>{label}</span>
                  {badgeCount > 0 && (
                    <span
                      className={`inline-flex min-w-[18px] items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums leading-none ${
                        active
                          ? 'bg-[#D4AF37]/20 text-[#7A6126]'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {badgeCount}
                    </span>
                  )}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2 bottom-0 h-[2.5px] rounded-t-full bg-gradient-to-r from-[#F3D06B] via-[#D4AF37] to-[#C89B2B]"
                    />
                  )}
                </button>
              )
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-4 py-6 sm:px-6">
          {pwa.installFeedback && (
            <div className="flex items-start justify-between gap-3 rounded-2xl border border-[#E6D5A3] bg-[#FCF9F0] px-4 py-3 text-xs text-[#5C4718]">
              <span>{pwa.installFeedback}</span>
              <button
                type="button"
                onClick={pwa.clearInstallFeedback}
                aria-label="Fermer"
                className="text-stone-500 hover:text-[#1C1917]"
              >
                <X size={15} />
              </button>
            </div>
          )}

          {toast && (
            <div
              role="status"
              className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-semibold shadow-sm ${
                toast.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              <span>{toast.text}</span>
              <button type="button" onClick={() => setToast(null)} aria-label="Fermer">
                <X size={14} />
              </button>
            </div>
          )}

          {/* DASHBOARD */}
          {activeTab === 'dashboard' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
                <div className="rounded-2xl border border-[#EAE7DF] bg-white p-4 shadow-[0_6px_24px_-18px_rgba(28,25,23,0.12)] sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-semibold text-stone-500">
                      Inv. en attente
                    </span>
                    <Clock size={16} className="text-[#C89B2B]" />
                  </div>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#1C1917]">
                    {kpis.pendingInvestmentsCount}
                  </p>
                  <p className="mt-1 font-mono text-[11px] tabular-nums text-stone-500">
                    {formatFcfa(kpis.pendingInvestmentsAmount)}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#EAE7DF] bg-white p-4 shadow-[0_6px_24px_-18px_rgba(28,25,23,0.12)] sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-semibold text-stone-500">
                      Inv. confirmés
                    </span>
                    <CheckCircle2 size={16} className="text-emerald-600" />
                  </div>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#1C1917]">
                    {kpis.confirmedInvestmentsCount}
                  </p>
                  <p className="mt-1 font-mono text-[11px] tabular-nums text-emerald-700">
                    {formatFcfa(kpis.confirmedInvestmentsAmount)}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#EAE7DF] bg-white p-4 shadow-[0_6px_24px_-18px_rgba(28,25,23,0.12)] sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-semibold text-stone-500">
                      Commandes
                    </span>
                    <ClipboardList size={16} className="text-[#C89B2B]" />
                  </div>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#1C1917]">
                    {kpis.ordersCount}
                  </p>
                  <p className="mt-1 text-[11px] text-amber-700">
                    {kpis.pendingOrdersCount} en attente
                  </p>
                </div>

                <div className="rounded-2xl border border-[#EAE7DF] bg-white p-4 shadow-[0_6px_24px_-18px_rgba(28,25,23,0.12)] sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-semibold text-stone-500">
                      Paiements
                    </span>
                    <CreditCard size={16} className="text-[#C89B2B]" />
                  </div>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#1C1917]">
                    {kpis.paymentsCount}
                  </p>
                  <p className="mt-1 font-mono text-[11px] tabular-nums text-[#7A6126]">
                    {formatFcfa(kpis.paymentsTotal)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <section className="rounded-2xl border border-[#EAE7DF] bg-white p-5 shadow-[0_6px_24px_-18px_rgba(28,25,23,0.12)]">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[#1C1917]">
                      Investissements récents
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('investments')}
                      className="text-xs font-semibold text-[#7A6126] hover:underline"
                    >
                      Tout voir
                    </button>
                  </div>
                  {investments.length === 0 ? (
                    <p className="py-6 text-center text-xs text-stone-500">
                      Aucun investissement enregistré pour le moment dans la base.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#F0EDE6]">
                      {investments.slice(0, 5).map((item) => {
                        const meta = getStatusMeta(item.status)
                        return (
                          <div
                            key={`${item.sourceTable}-${item.id}`}
                            className="flex items-center justify-between gap-3 py-2.5"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[#1C1917]">
                                {item.investorName}
                              </p>
                              <p className="truncate text-[11px] text-stone-500">{item.title}</p>
                            </div>
                            <div className="shrink-0 text-right">
                              <p className="font-mono text-xs font-semibold tabular-nums text-[#1C1917]">
                                {formatFcfa(item.amountFcfa)}
                              </p>
                              <span
                                className={`mt-0.5 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.className}`}
                              >
                                {meta.label}
                              </span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </section>

                <section className="rounded-2xl border border-[#EAE7DF] bg-white p-5 shadow-[0_6px_24px_-18px_rgba(28,25,23,0.12)]">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[#1C1917]">
                      Dernières actions (Logs)
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('logs')}
                      className="text-xs font-semibold text-[#7A6126] hover:underline"
                    >
                      Historique
                    </button>
                  </div>
                  {logs.length === 0 ? (
                    <p className="py-6 text-center text-xs text-stone-500">
                      Aucune action journalisée pour le moment.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#F0EDE6]">
                      {logs.slice(0, 5).map((log) => (
                        <div key={log.id} className="py-2.5">
                          <p className="text-xs font-medium text-[#1C1917]">{log.summary}</p>
                          <p className="mt-0.5 font-mono text-[10.5px] text-stone-500">
                            {log.actor_email || 'Système'} · {log.source} · {formatDateTime(log.created_at)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* INVESTMENTS */}
          {activeTab === 'investments' && (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 rounded-2xl border border-[#EAE7DF] bg-white p-4 sm:flex-row sm:items-center">
                <label className="relative flex-1">
                  <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                  <input
                    type="search"
                    value={invSearch}
                    onChange={(event) => setInvSearch(event.target.value)}
                    placeholder="Rechercher par investisseur, référence, message…"
                    className="h-10 w-full rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] pl-9 pr-3 text-xs outline-none focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#D4AF37]/25"
                  />
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'Tous' },
                      { id: 'pending', label: 'En attente' },
                      { id: 'confirmed', label: 'Confirmés' },
                      { id: 'rejected', label: 'Refusés' },
                    ] as const
                  ).map((filter) => (
                    <button
                      key={filter.id}
                      type="button"
                      onClick={() => setInvFilter(filter.id)}
                      className={`h-9 rounded-full border px-3 text-xs font-semibold transition ${
                        invFilter === filter.id
                          ? 'border-[#D4AF37] bg-[#FCF9F0] text-[#7A6126]'
                          : 'border-[#EAE7DF] bg-white text-stone-600 hover:bg-stone-50'
                      }`}
                    >
                      {filter.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredInvestments.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#EAE7DF] bg-white px-6 py-14 text-center text-xs text-stone-500">
                  Aucun investissement trouvé pour ce filtre.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredInvestments.map((record) => {
                    const key = `${record.sourceTable}-${record.id}`
                    const meta = getStatusMeta(record.status)
                    const busy = busyKey === key
                    return (
                      <article
                        key={key}
                        className="rounded-2xl border border-[#EAE7DF] bg-white p-4 shadow-[0_6px_22px_-18px_rgba(28,25,23,0.12)] sm:p-5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-bold text-[#1C1917]">
                                {record.investorName}
                              </h3>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold ${meta.className}`}
                              >
                                {meta.label}
                              </span>
                              {record.source && (
                                <span className="rounded-full border border-[#E6D5A3] bg-[#FCF9F0] px-2 py-0.5 font-mono text-[10px] font-medium text-[#7A6126]">
                                  {record.source}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-xs font-medium text-stone-700">{record.title}</p>
                            <p className="mt-0.5 text-[11px] text-stone-500">
                              {[record.investorEmail, record.investorPhone, record.channel, record.reference]
                                .filter(Boolean)
                                .join(' · ') || formatDateTime(record.createdAt)}
                            </p>
                          </div>

                          <div className="text-right">
                            <p className="font-mono text-base font-bold tabular-nums text-[#1C1917]">
                              {formatFcfa(record.amountFcfa)}
                            </p>
                            {record.sharesCount !== null && (
                              <p className="font-mono text-[11px] text-stone-500">
                                {record.sharesCount} part{record.sharesCount > 1 ? 's' : ''}
                              </p>
                            )}
                          </div>
                        </div>

                        {(record.message || record.proofUrl || record.confirmedBy) && (
                          <div className="mt-3 space-y-2 rounded-xl border border-[#F0EDE6] bg-[#FCFCFB] p-3 text-xs text-stone-700">
                            {record.message && <p>{record.message}</p>}
                            {record.proofUrl && (
                              <a
                                href={record.proofUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 font-semibold text-[#7A6126] hover:underline"
                              >
                                <ExternalLink size={13} />
                                <span>Ouvrir la preuve / pièce jointe</span>
                              </a>
                            )}
                            {record.confirmedBy && (
                              <p className="font-mono text-[10.5px] text-stone-500">
                                Traité par {record.confirmedBy} · {formatDateTime(record.confirmedAt)}
                                {record.decisionNote ? ` · « ${record.decisionNote} »` : ''}
                              </p>
                            )}
                          </div>
                        )}

                        <div className="mt-3.5 flex flex-col gap-2 sm:flex-row sm:items-center">
                          <input
                            type="text"
                            value={decisionNotes[key] ?? ''}
                            onChange={(event) =>
                              setDecisionNotes((prev) => ({
                                ...prev,
                                [key]: event.target.value,
                              }))
                            }
                            placeholder="Note de décision (optionnelle)…"
                            className="h-9 flex-1 rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37] focus:bg-white"
                          />
                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDecision(record, 'confirmed')}
                              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-700 bg-emerald-600 px-3.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                            >
                              <CheckCircle2 size={14} />
                              <span>Confirmer</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDecision(record, 'rejected')}
                              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-semibold text-rose-800 transition hover:bg-rose-100 disabled:opacity-60"
                            >
                              <XCircle size={14} />
                              <span>Refuser</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* ORDERS */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#EAE7DF] bg-white p-4">
                <label className="relative block">
                  <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(event) => setOrderSearch(event.target.value)}
                    placeholder="Rechercher par code commande, client, téléphone ou ville…"
                    className="h-10 w-full rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] pl-9 pr-3 text-xs outline-none focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#D4AF37]/25"
                  />
                </label>
              </div>

              {filteredOrders.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#EAE7DF] bg-white px-6 py-14 text-center text-xs text-stone-500">
                  Aucune commande trouvée.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredOrders.map((order) => {
                    const meta = getStatusMeta(order.status)
                    const busy = busyKey === `ord-${order.order_code || order.id}`
                    return (
                      <article
                        key={order.id || order.order_code}
                        className="rounded-2xl border border-[#EAE7DF] bg-white p-4 shadow-[0_6px_22px_-18px_rgba(28,25,23,0.12)] sm:p-5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-bold text-[#7A6126]">
                                {order.order_code}
                              </span>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold ${meta.className}`}
                              >
                                {meta.label}
                              </span>
                            </div>
                            <h3 className="mt-1 text-sm font-bold text-[#1C1917]">
                              {order.customer_name}
                            </h3>
                            <p className="mt-0.5 text-xs text-stone-500">
                              {order.customer_phone} · {order.city} ·{' '}
                              {order.delivery_mode === 'delivery' ? 'Livraison' : 'Retrait'} ·{' '}
                              {formatDateTime(order.created_at)}
                            </p>
                          </div>

                          <div className="flex flex-col items-end gap-2">
                            <p className="font-mono text-base font-bold tabular-nums text-[#1C1917]">
                              {formatFcfa(order.total_fcfa)}
                            </p>
                            <select
                              disabled={busy}
                              value={order.status}
                              aria-label={`Statut de la commande ${order.order_code}`}
                              onChange={(event) =>
                                void handleOrderStatus(
                                  order,
                                  event.target.value as
                                    | 'pending'
                                    | 'confirmed'
                                    | 'completed'
                                    | 'cancelled',
                                )
                              }
                              className="h-9 rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs font-semibold text-[#1C1917] outline-none focus:border-[#D4AF37]"
                            >
                              <option value="pending">En attente</option>
                              <option value="confirmed">Confirmée</option>
                              <option value="completed">Terminée</option>
                              <option value="cancelled">Annulée</option>
                            </select>
                          </div>
                        </div>

                        {order.items.length > 0 && (
                          <div className="mt-3 rounded-xl border border-[#F0EDE6] bg-[#FCFCFB] px-3 py-2">
                            <ul className="space-y-1 text-xs text-stone-600">
                              {order.items.map((item, idx) => (
                                <li
                                  key={`${item.sku}-${idx}`}
                                  className="flex items-center justify-between gap-2"
                                >
                                  <span className="truncate font-mono text-[11px]">
                                    {item.quantity} × {item.sku}
                                  </span>
                                  <span className="shrink-0 font-mono text-[11px] tabular-nums">
                                    {formatFcfa(item.price_fcfa * item.quantity)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </article>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* PAYMENTS */}
          {activeTab === 'payments' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div className="rounded-2xl border border-[#EAE7DF] bg-white p-4">
                  <p className="text-xs font-semibold text-stone-500">Total confirmé / encaissé</p>
                  <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-emerald-700">
                    {formatFcfa(kpis.paymentsTotal)}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#EAE7DF] bg-white p-4">
                  <p className="text-xs font-semibold text-stone-500">Flux enregistrés</p>
                  <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-[#1C1917]">
                    {payments.length}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#EAE7DF] bg-white p-4">
                  <p className="text-xs font-semibold text-stone-500">En attente de validation</p>
                  <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-amber-700">
                    {formatFcfa(kpis.pendingInvestmentsAmount)}
                  </p>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-[#EAE7DF] bg-white shadow-[0_6px_22px_-18px_rgba(28,25,23,0.12)]">
                {payments.length === 0 ? (
                  <p className="px-6 py-12 text-center text-xs text-stone-500">
                    Aucun flux financier enregistré pour le moment.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-xs">
                      <thead className="border-b border-[#F0EDE6] bg-[#FCFCFB] text-[10.5px] uppercase tracking-[0.06em] text-stone-500">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Opération</th>
                          <th className="px-4 py-3 font-semibold">Client / Investisseur</th>
                          <th className="px-4 py-3 font-semibold">Méthode</th>
                          <th className="px-4 py-3 font-semibold">Statut</th>
                          <th className="px-4 py-3 text-right font-semibold">Montant</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0EDE6]">
                        {payments.map((payment) => {
                          const meta = getStatusMeta(payment.status)
                          return (
                            <tr key={payment.id} className="hover:bg-[#FCFCFB]">
                              <td className="px-4 py-3">
                                <p className="font-semibold text-[#1C1917]">{payment.label}</p>
                                <p className="font-mono text-[10.5px] text-stone-500">
                                  {formatDateTime(payment.date)}
                                </p>
                              </td>
                              <td className="px-4 py-3 text-stone-700">{payment.party}</td>
                              <td className="px-4 py-3 text-stone-600">{payment.method}</td>
                              <td className="px-4 py-3">
                                <span
                                  className={`inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${meta.className}`}
                                >
                                  {meta.label}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#1C1917]">
                                {formatFcfa(payment.amountFcfa)}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* AUDIT LOGS */}
          {activeTab === 'logs' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all', label: 'Tout' },
                  { id: 'investment', label: 'Investissements' },
                  { id: 'order', label: 'Commandes' },
                  { id: 'manager', label: 'Gestionnaires' },
                  { id: 'auth', label: 'Connexions' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLogFilter(item.id)}
                    className={`h-8 rounded-full border px-3 text-xs font-semibold transition ${
                      logFilter === item.id
                        ? 'border-[#D4AF37] bg-[#FCF9F0] text-[#7A6126]'
                        : 'border-[#EAE7DF] bg-white text-stone-600 hover:bg-stone-50'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="overflow-hidden rounded-2xl border border-[#EAE7DF] bg-white shadow-[0_6px_22px_-18px_rgba(28,25,23,0.12)]">
                {filteredLogs.length === 0 ? (
                  <p className="px-6 py-12 text-center text-xs text-stone-500">
                    Aucune entrée dans le journal d’audit pour le moment.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#F0EDE6]">
                    {filteredLogs.map((log) => (
                      <li key={log.id} className="px-4 py-3.5 sm:px-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-[#1C1917]">{log.summary}</p>
                          <span className="rounded-full border border-[#E6D5A3] bg-[#FCF9F0] px-2 py-0.5 font-mono text-[10px] font-medium text-[#7A6126]">
                            {log.source}
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-[10.5px] text-stone-500">
                          {log.actor_email || 'Système'} ({log.actor_role || 'gestion'}) · {log.action} ·{' '}
                          {formatDateTime(log.created_at)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* MANAGERS & ROLES */}
          {activeTab === 'managers' && (
            <GestionManagersPanel onAuditUpdated={() => void loadAll()} />
          )}
      </main>

      {/* iOS Safari install sheet */}
      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/40 p-4 backdrop-blur-xs"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowIOSGuide(false)
          }}
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#EAE7DF] bg-white p-6 shadow-2xl">
            <h3 className="text-base font-bold text-[#1C1917]">
              Installer ELECTRO-MEN Gestion
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-stone-600">
              1. Touchez le bouton <strong>Partager</strong> dans Safari.
              <br />
              2. Sélectionnez <strong>Sur l’écran d’accueil</strong> pour ouvrir /gestion comme une application dédiée.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 h-10 w-full rounded-xl bg-gradient-to-br from-[#F3D06B] via-[#D4AF37] to-[#C89B2B] text-xs font-semibold text-[#1A1407]"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
