import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  History,
  Layers,
  LayoutDashboard,
  LogOut,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Scale,
  Search,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  UserRoundCheck,
  Wallet,
  X,
  XCircle,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Logo from '../components/Logo'
import { supabase } from '../lib/supabase'
import {
  DEFAULT_GESTION_PERMISSIONS,
  GESTION_AUTH_REQUIRED,
  GESTION_SESSION_STORAGE_KEY,
  formatDateTime,
  formatFcfa,
  getStatusMeta,
} from './config'
import {
  buildPaymentsFeed,
  createGestionInvestment,
  fetchCurrentGestionProfile,
  fetchFinanceOverview,
  fetchGestionAuditLogs,
  fetchGestionAuthStatus,
  fetchGestionCatalogProducts,
  fetchGestionExtraPayments,
  fetchGestionInvestments,
  fetchGestionInvestors,
  fetchGestionOrders,
  fetchMonitoredTableDiagnostics,
  fetchStocksOverview,
  fetchTreasuryOverview,
  isGestionFinanceAuditLog,
  submitInvestmentDecision,
  submitOrderStatusUpdate,
  submitPaymentAction,
} from './dataService'
import GestionLoginView from './GestionLoginView'
import LotsFinancePanel, { type FinanceSubView } from './LotsFinancePanel'
import OrderAdjustPanel from './OrderAdjustPanel'
import ProductsAdminPanel from './ProductsAdminPanel'
import RolesPanel from './RolesPanel'
import StocksPanel from './StocksPanel'
import TreasuryPanel from './TreasuryPanel'
import type {
  FinanceOverviewResponse,
  GestionAuditLog,
  GestionCatalogProduct,
  GestionExtraPaymentRow,
  GestionInvestmentRecord,
  GestionInvestorAccount,
  GestionOrderRecord,
  GestionPaymentRecord,
  GestionPermissions,
  GestionSession,
  GestionTab,
  MissingTableDiagnostic,
  PaymentActionType,
  PaymentCategory,
  StocksOverviewResponse,
  TreasuryOverviewResponse,
} from './types'
import { useGestionPWA } from './useGestionPWA'

const REALTIME_TABLES = [
  'orders',
  'products',
  'audit_logs',
  'gestion_managers',
  'finance_operations',
  'finance_lots',
  'finance_coefficient_snapshots',
  'finance_payments',
  'finance_ledger_entries',
  'gestion_stock_movements',
  'gestion_treasury_entries',
  'investments',
  'share_subscriptions',
  'fund_requests',
  'investment_operations',
  'investors',
  'investor_profiles',
  'payments',
  'client_payments',
  'training_payments',
  'formation_payments',
  'dividend_distributions',
  'dividends',
] as const

const ALL_NAV_ITEMS: Array<{
  id: GestionTab
  label: string
  icon: typeof LayoutDashboard
}> = [
  { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
  { id: 'finance', label: 'Lots & Finance', icon: Layers },
  { id: 'orders', label: 'Commandes', icon: ClipboardList },
  { id: 'payments', label: 'Paiements', icon: CreditCard },
  { id: 'stocks', label: 'Stocks', icon: Boxes },
  { id: 'treasury', label: 'Trésorerie & Dépenses', icon: Wallet },
  { id: 'investments', label: 'Investissements & Clôture', icon: TrendingUp },
  { id: 'investors', label: 'Investisseurs', icon: UserRoundCheck },
  { id: 'products', label: 'Produits', icon: Package },
  { id: 'roles', label: 'Sécurité & Gestion', icon: ShieldCheck },
  { id: 'logs', label: 'Audit', icon: History },
]

const PAYMENT_CATEGORY_LABELS: Record<PaymentCategory, string> = {
  client: 'Client',
  training: 'Formation',
  investor: 'Investisseur',
  dividend: 'Dividende',
}

export default function GestionApp() {
  const [session, setSession] = useState<GestionSession | null>(null)
  const [authRequired] = useState<boolean>(GESTION_AUTH_REQUIRED)
  const [authChecked, setAuthChecked] = useState(false)
  const [activeTab, setActiveTab] = useState<GestionTab>('dashboard')
  const [financeSubView, setFinanceSubView] = useState<FinanceSubView>('operations')
  const [investments, setInvestments] = useState<GestionInvestmentRecord[]>([])
  const [investors, setInvestors] = useState<GestionInvestorAccount[]>([])
  const [orders, setOrders] = useState<GestionOrderRecord[]>([])
  const [extraPayments, setExtraPayments] = useState<GestionExtraPaymentRow[]>([])
  const [logs, setLogs] = useState<GestionAuditLog[]>([])
  const [auditSourceDb, setAuditSourceDb] = useState<string>('site_supabase')
  const [auditPolicyError, setAuditPolicyError] = useState<string | null>(null)
  const [financeOverview, setFinanceOverview] = useState<FinanceOverviewResponse | null>(null)
  const [stocksOverview, setStocksOverview] = useState<StocksOverviewResponse | null>(null)
  const [treasuryOverview, setTreasuryOverview] = useState<TreasuryOverviewResponse | null>(null)
  const [catalogProducts, setCatalogProducts] = useState<GestionCatalogProduct[]>([])
  const [adjustingOrderId, setAdjustingOrderId] = useState<string | null>(null)
  const [showCreateInv, setShowCreateInv] = useState(false)
  const [missingTables, setMissingTables] = useState<MissingTableDiagnostic[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  )
  const [realtimeState, setRealtimeState] = useState<'connecting' | 'synced' | 'reconnecting'>(
    'connecting',
  )
  const [syncTick, setSyncTick] = useState(0)
  const realtimeTimerRef = useRef<number | null>(null)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const [dashDateFilter, setDashDateFilter] = useState<'all' | 'today' | '7d' | '30d'>('all')
  const [dashBoutiqueFilter, setDashBoutiqueFilter] = useState<
    'all' | 'Électronique' | 'Informatique' | 'Électrotechnique'
  >('all')
  const [dashOperationFilter, setDashOperationFilter] = useState<string>('all')
  const [dashProductFilter, setDashProductFilter] = useState<string>('')
  const [dashTypeFilter, setDashTypeFilter] = useState<
    'all' | 'orders' | 'payments' | 'investments' | 'stocks' | 'treasury'
  >('all')
  const [dashStatusFilter, setDashStatusFilter] = useState<string>('all')

  const [invFilter, setInvFilter] = useState<'all' | 'pending' | 'confirmed' | 'rejected'>('all')
  const [invSearch, setInvSearch] = useState('')
  const [investorSearch, setInvestorSearch] = useState('')
  const [orderSearch, setOrderSearch] = useState('')
  const [paymentCategoryFilter, setPaymentCategoryFilter] = useState<'all' | PaymentCategory>('all')
  const [paymentSearch, setPaymentSearch] = useState('')
  const [logFilter, setLogFilter] = useState<string>('all')
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({})
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [showIOSGuide, setShowIOSGuide] = useState(false)
  const [isDashFiltersOpen, setIsDashFiltersOpen] = useState(false)
  const [showSchemaDiagnostic, setShowSchemaDiagnostic] = useState(false)
  const [newInvName, setNewInvName] = useState('')
  const [newInvEmail, setNewInvEmail] = useState('')
  const [newInvPhone, setNewInvPhone] = useState('')
  const [newInvTitle, setNewInvTitle] = useState('')
  const [newInvAmount, setNewInvAmount] = useState('')
  const [newInvShares, setNewInvShares] = useState('')
  const [newInvChannel, setNewInvChannel] = useState('Mobile Money')
  const [newInvRef, setNewInvRef] = useState('')
  const [newInvStatus, setNewInvStatus] = useState<'pending' | 'confirmed'>('pending')
  const [newInvMessage, setNewInvMessage] = useState('')
  const [newInvBusy, setNewInvBusy] = useState(false)
  const [newInvFeedback, setNewInvFeedback] = useState<{
    type: 'success' | 'error'
    text: string
  } | null>(null)

  const pwa = useGestionPWA()
  const activeRole = session?.user.role ?? 'gestion'
  const isSuperAdmin = activeRole === 'super_admin' || activeRole === 'admin'
  const permissions: GestionPermissions = useMemo(
    () => session?.user.permissions ?? DEFAULT_GESTION_PERMISSIONS,
    [session],
  )
  const actorEmail = session?.user.email ?? 'gestion-test@electromen'

  const canAccessPayments =
    isSuperAdmin ||
    permissions.view_payments ||
    permissions.confirm_client_payments ||
    permissions.confirm_training_payments ||
    permissions.confirm_investor_payments ||
    permissions.manage_dividends

  const navItems = useMemo(() => {
    return ALL_NAV_ITEMS.filter((item) => {
      if (isSuperAdmin) return true
      switch (item.id) {
        case 'finance':
          return permissions.view_investments || permissions.confirm_investments
        case 'stocks':
          return (
            permissions.view_investments ||
            permissions.confirm_investments ||
            permissions.view_orders ||
            permissions.manage_orders ||
            permissions.manage_products
          )
        case 'treasury':
          return canAccessPayments || permissions.confirm_investments
        case 'orders':
          return permissions.view_orders || permissions.manage_orders
        case 'payments':
          return canAccessPayments
        case 'investments':
          return permissions.view_investments || permissions.confirm_investments
        case 'investors':
          return permissions.view_investors
        case 'products':
          return permissions.manage_products
        case 'roles':
          return activeRole === 'admin_secondary'
        case 'logs':
          return (
            permissions.view_investments ||
            permissions.confirm_investments ||
            canAccessPayments ||
            activeRole === 'admin_secondary'
          )
        default:
          return true
      }
    })
  }, [activeRole, canAccessPayments, isSuperAdmin, permissions])

  useEffect(() => {
    if (!navItems.some((item) => item.id === activeTab)) {
      setActiveTab('dashboard')
    }
  }, [activeTab, navItems])

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text })
    window.setTimeout(() => {
      setToast((current) => (current?.text === text ? null : current))
    }, 3600)
  }, [])

  const loadAll = useCallback(async (withFeedback = false) => {
    setIsLoading(true)
    setLoadError(null)
    try {
      const token = session?.token ?? null
      const [
        profileRes,
        invRes,
        investorsRes,
        ordRes,
        extraPayRes,
        logRes,
        finRes,
        stocksRes,
        treasuryRes,
        catalogRes,
        optionalMissing,
      ] = await Promise.all([
        token ? fetchCurrentGestionProfile(token) : Promise.resolve(null),
        fetchGestionInvestments(),
        fetchGestionInvestors(token),
        fetchGestionOrders(),
        fetchGestionExtraPayments(),
        fetchGestionAuditLogs(token),
        fetchFinanceOverview(token),
        fetchStocksOverview(token),
        fetchTreasuryOverview(token),
        fetchGestionCatalogProducts(),
        fetchMonitoredTableDiagnostics(),
      ])

      if (profileRes) {
        if (profileRes.ok) {
          setSession((prev) => (prev ? { ...prev, user: profileRes.user } : null))
        } else if (profileRes.status === 401) {
          setSession(null)
          return
        }
      }

      setInvestments(invRes.items)
      setInvestors(investorsRes.investors)
      setOrders(ordRes)
      setExtraPayments(extraPayRes)
      setLogs(logRes.logs.filter(isGestionFinanceAuditLog))
      setAuditSourceDb(logRes.sourceDatabase)
      setAuditPolicyError(logRes.policyError ?? null)
      setFinanceOverview(finRes)
      setStocksOverview(stocksRes)
      setTreasuryOverview(treasuryRes)
      setCatalogProducts(catalogRes)

      const merged = new Map<string, MissingTableDiagnostic>()
      for (const item of [
        ...optionalMissing,
        ...investorsRes.missingTables,
        ...logRes.missingTables,
        ...finRes.missingTables,
        ...stocksRes.missingTables,
        ...treasuryRes.missingTables,
      ]) {
        if (!merged.has(item.table)) merged.set(item.table, item)
      }
      const mergedList = Array.from(merged.values())
      setMissingTables(mergedList)
      setRealtimeState('synced')

      if (withFeedback) {
        showToast(
          'success',
          mergedList.length > 0
            ? `Vérification terminée (${mergedList.length} table(s) PGRST205 absente(s)).`
            : 'Données resynchronisées avec succès.',
        )
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Erreur lors de la synchronisation avec les API /gestion.'
      setLoadError(msg)
      setRealtimeState('reconnecting')
      if (withFeedback) {
        showToast('error', msg)
      }
    } finally {
      setIsLoading(false)
    }
  }, [session?.token, showToast])

  // Restore & verify active session on load (auth is strictly locked on /gestion).
  useEffect(() => {
    let active = true
    const init = async () => {
      await fetchGestionAuthStatus()
      if (!active) return

      let restored = false
      if (typeof window !== 'undefined') {
        try {
          const raw = window.localStorage.getItem(GESTION_SESSION_STORAGE_KEY)
          if (raw) {
            const parsed = JSON.parse(raw) as GestionSession
            if (parsed?.token && parsed?.user?.email) {
              const profile = await fetchCurrentGestionProfile(parsed.token)
              if (active && profile.ok && profile.user.id !== 'gestion_test_mode') {
                const refreshed: GestionSession = { token: parsed.token, user: profile.user }
                setSession(refreshed)
                window.localStorage.setItem(GESTION_SESSION_STORAGE_KEY, JSON.stringify(refreshed))
                restored = true
              } else if (!profile.ok && profile.status === 401) {
                window.localStorage.removeItem(GESTION_SESSION_STORAGE_KEY)
              } else if (active && parsed.user.id !== 'gestion_test_mode') {
                setSession(parsed)
                restored = true
              }
            }
          }
        } catch {
          try {
            window.localStorage.removeItem(GESTION_SESSION_STORAGE_KEY)
          } catch {
            // ignore storage errors
          }
        }
      }

      if (!restored && supabase) {
        try {
          const { data } = await supabase.auth.getSession()
          const accessToken = data.session?.access_token
          if (accessToken && active) {
            const profile = await fetchCurrentGestionProfile(accessToken)
            if (active && profile.ok && profile.user.id !== 'gestion_test_mode') {
              const ssoSession: GestionSession = { token: accessToken, user: profile.user }
              setSession(ssoSession)
              try {
                window.localStorage.setItem(GESTION_SESSION_STORAGE_KEY, JSON.stringify(ssoSession))
              } catch {
                // ignore storage errors
              }
            }
          }
        } catch {
          // Require explicit email + password login below.
        }
      }

      if (active) setAuthChecked(true)
    }
    void init()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!authChecked) return
    if (!session) return
    void loadAll()
  }, [authChecked, loadAll, session])

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true)
      setRealtimeState('connecting')
      void loadAll()
      setSyncTick((n) => n + 1)
    }
    const handleOffline = () => setIsOnline(false)
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void loadAll()
        setSyncTick((n) => n + 1)
      }
    }
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [loadAll])

  // Real-time synchronization via Supabase Realtime (no manual Actualiser button)
  useEffect(() => {
    if (!supabase || !authChecked || (authRequired && !session)) return
    const client = supabase
    let channel = client.channel('gestion-direct-realtime')

    for (const table of REALTIME_TABLES) {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table },
        () => {
          if (realtimeTimerRef.current !== null) {
            window.clearTimeout(realtimeTimerRef.current)
          }
          realtimeTimerRef.current = window.setTimeout(() => {
            realtimeTimerRef.current = null
            void loadAll()
            setSyncTick((n) => n + 1)
          }, 300)
        },
      )
    }

    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        setRealtimeState('synced')
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        setRealtimeState('reconnecting')
      }
    })

    return () => {
      if (realtimeTimerRef.current !== null) {
        window.clearTimeout(realtimeTimerRef.current)
        realtimeTimerRef.current = null
      }
      void client.removeChannel(channel).catch(() => undefined)
    }
  }, [authChecked, authRequired, loadAll, session])

  const payments = useMemo(
    () => buildPaymentsFeed(investments, orders, extraPayments),
    [extraPayments, investments, orders],
  )

  const dashCutoffMs = useMemo(() => {
    if (dashDateFilter === 'all') return null
    const now = new Date()
    if (dashDateFilter === 'today') {
      return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    }
    const days = dashDateFilter === '7d' ? 7 : 30
    return Date.now() - days * 24 * 60 * 60 * 1000
  }, [dashDateFilter])

  const matchesDashDate = useCallback(
    (iso: string | null | undefined) => {
      if (dashCutoffMs === null) return true
      const ts = Date.parse(iso ?? '')
      if (!Number.isFinite(ts)) return false
      return ts >= dashCutoffMs
    },
    [dashCutoffMs],
  )

  const matchesDashStatus = useCallback(
    (rawStatus: string) => {
      if (dashStatusFilter === 'all') return true
      const normalized = rawStatus.trim().toLowerCase()
      if (normalized === dashStatusFilter) return true
      return getStatusMeta(rawStatus).group === dashStatusFilter
    },
    [dashStatusFilter],
  )

  const dashProductQ = dashProductFilter.trim().toLocaleLowerCase('fr')

  const dashOperations = useMemo(() => {
    const ops = financeOverview?.operations ?? []
    return ops.filter((op) => {
      if (dashBoutiqueFilter !== 'all' && op.boutique !== dashBoutiqueFilter) return false
      if (dashOperationFilter !== 'all' && op.id !== dashOperationFilter) return false
      if (dashStatusFilter !== 'all' && !matchesDashStatus(op.status)) return false
      if (dashProductQ && !`${op.code} ${op.title} ${op.boutique}`.toLocaleLowerCase('fr').includes(dashProductQ)) {
        return false
      }
      return matchesDashDate(op.created_at)
    })
  }, [dashBoutiqueFilter, dashOperationFilter, dashProductQ, dashStatusFilter, financeOverview?.operations, matchesDashDate, matchesDashStatus])

  const dashOrders = useMemo(
    () =>
      orders.filter((o) => {
        if (dashTypeFilter !== 'all' && dashTypeFilter !== 'orders') return false
        if (
          dashProductQ &&
          !`${o.order_code} ${o.customer_name} ${o.items.map((it) => it.sku).join(' ')}`
            .toLocaleLowerCase('fr')
            .includes(dashProductQ)
        ) {
          return false
        }
        return matchesDashDate(o.created_at) && matchesDashStatus(o.status)
      }),
    [dashProductQ, dashTypeFilter, matchesDashDate, matchesDashStatus, orders],
  )

  const dashInvestments = useMemo(
    () =>
      investments.filter((i) => {
        if (dashTypeFilter !== 'all' && dashTypeFilter !== 'investments') return false
        if (
          dashProductQ &&
          !`${i.investorName} ${i.title} ${i.reference ?? ''}`.toLocaleLowerCase('fr').includes(dashProductQ)
        ) {
          return false
        }
        return matchesDashDate(i.createdAt) && matchesDashStatus(i.status)
      }),
    [dashProductQ, dashTypeFilter, investments, matchesDashDate, matchesDashStatus],
  )

  const dashPayments = useMemo(
    () =>
      payments.filter((p) => {
        if (dashTypeFilter !== 'all' && dashTypeFilter !== 'payments') return false
        if (
          dashProductQ &&
          !`${p.label} ${p.party} ${p.reference ?? ''}`.toLocaleLowerCase('fr').includes(dashProductQ)
        ) {
          return false
        }
        return matchesDashDate(p.date) && matchesDashStatus(p.status)
      }),
    [dashProductQ, dashTypeFilter, matchesDashDate, matchesDashStatus, payments],
  )

  const dashLots = useMemo(
    () =>
      (financeOverview?.lots ?? []).filter((lot) => {
        if (dashBoutiqueFilter !== 'all' && lot.boutique !== dashBoutiqueFilter) return false
        if (dashOperationFilter !== 'all' && lot.operation_id !== dashOperationFilter) return false
        if (
          dashProductQ &&
          !`${lot.label} ${lot.boutique}`.toLocaleLowerCase('fr').includes(dashProductQ)
        ) {
          return false
        }
        return matchesDashDate(lot.created_at)
      }),
    [dashBoutiqueFilter, dashOperationFilter, dashProductQ, financeOverview?.lots, matchesDashDate],
  )

  const dashStocksMovements = useMemo(
    () =>
      (stocksOverview?.movements ?? []).filter((m) => {
        if (dashTypeFilter !== 'all' && dashTypeFilter !== 'stocks') return false
        if (dashBoutiqueFilter !== 'all' && m.boutique !== dashBoutiqueFilter) return false
        if (
          dashProductQ &&
          !`${m.sku} ${m.product_name} ${m.reason}`.toLocaleLowerCase('fr').includes(dashProductQ)
        ) {
          return false
        }
        return matchesDashDate(m.created_at)
      }),
    [dashBoutiqueFilter, dashProductQ, dashTypeFilter, matchesDashDate, stocksOverview?.movements],
  )

  const dashTreasuryEntries = useMemo(
    () =>
      (treasuryOverview?.entries ?? []).filter((e) => {
        if (dashTypeFilter !== 'all' && dashTypeFilter !== 'treasury') return false
        if (dashBoutiqueFilter !== 'all' && e.boutique !== dashBoutiqueFilter) return false
        if (dashOperationFilter !== 'all' && e.operation_id !== dashOperationFilter) return false
        if (
          dashProductQ &&
          !`${e.label} ${e.reason} ${e.receipt_reference ?? ''}`.toLocaleLowerCase('fr').includes(dashProductQ)
        ) {
          return false
        }
        return matchesDashDate(e.created_at)
      }),
    [dashBoutiqueFilter, dashOperationFilter, dashProductQ, dashTypeFilter, matchesDashDate, treasuryOverview?.entries],
  )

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

    const dashPendingInv = dashInvestments.filter((i) => getStatusMeta(i.status).group === 'pending')
    const dashConfirmedInv = dashInvestments.filter((i) => getStatusMeta(i.status).group === 'confirmed')
    const dashPaymentsTotal = dashPayments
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
      investorsCount: investors.length,
      dashPendingInvCount: dashPendingInv.length,
      dashPendingInvAmount: dashPendingInv.reduce((sum, i) => sum + i.amountFcfa, 0),
      dashConfirmedInvCount: dashConfirmedInv.length,
      dashConfirmedInvAmount: dashConfirmedInv.reduce((sum, i) => sum + i.amountFcfa, 0),
      dashOrdersCount: dashOrders.length,
      dashPendingOrdersCount: dashOrders.filter((o) => getStatusMeta(o.status).group === 'pending').length,
      dashPaymentsCount: dashPayments.length,
      dashPaymentsTotal,
    }
  }, [dashInvestments, dashOrders, dashPayments, investments, investors.length, orders, payments])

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

  const filteredInvestors = useMemo(() => {
    const q = investorSearch.trim().toLocaleLowerCase('fr')
    if (!q) return investors
    return investors.filter((inv) =>
      `${inv.fullName} ${inv.email ?? ''} ${inv.phone ?? ''} ${inv.status}`
        .toLocaleLowerCase('fr')
        .includes(q),
    )
  }, [investorSearch, investors])

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLocaleLowerCase('fr')
    if (!q) return orders
    return orders.filter((order) =>
      `${order.order_code} ${order.customer_name} ${order.customer_phone} ${order.city}`
        .toLocaleLowerCase('fr')
        .includes(q),
    )
  }, [orderSearch, orders])

  const filteredPayments = useMemo(() => {
    const q = paymentSearch.trim().toLocaleLowerCase('fr')
    return payments.filter((payment) => {
      if (paymentCategoryFilter !== 'all' && payment.category !== paymentCategoryFilter) {
        return false
      }
      if (!q) return true
      return `${payment.label} ${payment.party} ${payment.reference ?? ''} ${payment.method}`
        .toLocaleLowerCase('fr')
        .includes(q)
    })
  }, [paymentCategoryFilter, paymentSearch, payments])

  const filteredLogs = useMemo(() => {
    if (logFilter === 'all') return logs
    if (logFilter === 'stock_movement') {
      return logs.filter(
        (log) =>
          log.entity_type === 'stock_movement' ||
          log.entity_type === 'stock' ||
          log.entity_type === 'sale',
      )
    }
    if (logFilter === 'treasury_entry') {
      return logs.filter(
        (log) => log.entity_type === 'treasury_entry' || log.entity_type === 'sale',
      )
    }
    return logs.filter((log) => log.entity_type === logFilter)
  }, [logFilter, logs])

  const canActOnPaymentCategory = (category: PaymentCategory): boolean => {
    if (isSuperAdmin) return true
    if (category === 'training') return permissions.confirm_training_payments
    if (category === 'client') return permissions.confirm_client_payments
    if (category === 'investor') return permissions.confirm_investor_payments
    return permissions.manage_dividends
  }

  const handleDecision = async (
    record: GestionInvestmentRecord,
    decision: 'confirmed' | 'rejected',
  ) => {
    if (!isSuperAdmin && !permissions.confirm_investments) {
      showToast('error', 'Action non autorisée pour ce rôle.')
      return
    }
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
        ? 'Investissement confirmé et synchronisé.'
        : 'Investissement refusé et synchronisé.',
    )
    setDecisionNotes((prev) => ({ ...prev, [key]: '' }))
    await loadAll()
  }

  const handlePaymentAction = async (
    payment: GestionPaymentRecord,
    action: PaymentActionType,
  ) => {
    if (!canActOnPaymentCategory(payment.category)) {
      showToast('error', 'Action de paiement non autorisée pour ce rôle.')
      return
    }
    setBusyKey(payment.id)
    const result = await submitPaymentAction({
      payment,
      action,
      actorEmail,
      sessionToken: session?.token ?? null,
    })
    setBusyKey(null)
    if (!result.ok) {
      showToast('error', result.error || 'Action de paiement refusée.')
      return
    }
    const labels: Record<PaymentActionType, string> = {
      confirm_payment: 'Paiement confirmé.',
      approve_payment: 'Paiement approuvé.',
      reject_payment: 'Paiement refusé.',
      share_dividend: 'Dividende partagé et enregistré.',
    }
    showToast('success', labels[action])
    await loadAll()
  }

  const handleOrderStatus = async (
    order: GestionOrderRecord,
    status:
      | 'pending'
      | 'partial_paid'
      | 'paid'
      | 'confirmed'
      | 'completed'
      | 'cancelled'
      | 'refunded',
  ) => {
    if (!isSuperAdmin && !permissions.manage_orders) {
      showToast('error', 'Modification de commande non autorisée pour ce rôle.')
      return
    }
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

  const handleCreateInvestment = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setNewInvFeedback(null)
    if (!isSuperAdmin && !permissions.confirm_investments) {
      const msg = 'Enregistrement d’investissement non autorisé pour ce rôle.'
      setNewInvFeedback({ type: 'error', text: msg })
      showToast('error', msg)
      return
    }
    const parsedAmount = Number(newInvAmount.trim().replace(/\s+/g, '').replace(',', '.'))
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      const msg = 'Le montant investi (FCFA) doit être strictement positif.'
      setNewInvFeedback({ type: 'error', text: msg })
      return
    }
    const parsedShares = newInvShares.trim()
      ? Number(newInvShares.trim().replace(/\s+/g, '').replace(',', '.'))
      : null
    if (parsedShares !== null && (!Number.isFinite(parsedShares) || parsedShares <= 0)) {
      const msg = 'Le nombre de parts doit être strictement positif.'
      setNewInvFeedback({ type: 'error', text: msg })
      return
    }
    setNewInvBusy(true)
    const result = await createGestionInvestment({
      investorName: newInvName,
      investorEmail: newInvEmail || undefined,
      investorPhone: newInvPhone || undefined,
      title: newInvTitle,
      amountFcfa: parsedAmount,
      sharesCount: parsedShares,
      channel: newInvChannel,
      reference: newInvRef || undefined,
      status: newInvStatus,
      message: newInvMessage || undefined,
      actorEmail,
    })
    setNewInvBusy(false)
    if (!result.ok) {
      const msg = result.error || 'Impossible d’enregistrer l’investissement.'
      setNewInvFeedback({ type: 'error', text: msg })
      showToast('error', msg)
      return
    }
    const okMsg = `Investissement « ${newInvTitle.trim()} » enregistré.`
    setNewInvFeedback({ type: 'success', text: okMsg })
    showToast('success', okMsg)
    setNewInvName('')
    setNewInvEmail('')
    setNewInvPhone('')
    setNewInvTitle('')
    setNewInvAmount('')
    setNewInvShares('')
    setNewInvRef('')
    setNewInvMessage('')
    setNewInvStatus('pending')
    await loadAll()
  }

  const handleInstallClick = async () => {
    const outcome = await pwa.triggerInstall()
    if (outcome === 'ios') {
      setShowIOSGuide(true)
    }
  }

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F7F5]">
        <div className="flex items-center gap-2.5 rounded-2xl border border-[#EAE7DF] bg-white px-5 py-3.5 text-xs font-semibold text-[#7A6126] shadow-sm">
          <RefreshCw size={15} className="animate-spin text-[#C89B2B]" />
          <span>Vérification de l’accès…</span>
        </div>
      </div>
    )
  }

  if (!session) {
    return (
      <GestionLoginView
        onAuthenticated={(nextSession) => {
          setSession(nextSession)
          try {
            window.localStorage.setItem(GESTION_SESSION_STORAGE_KEY, JSON.stringify(nextSession))
          } catch {
            // ignore storage errors
          }
        }}
      />
    )
  }

  const activeDashFilterCount =
    (dashDateFilter !== 'all' ? 1 : 0) +
    (dashBoutiqueFilter !== 'all' ? 1 : 0) +
    (dashOperationFilter !== 'all' ? 1 : 0) +
    (dashProductFilter.trim().length > 0 ? 1 : 0) +
    (dashTypeFilter !== 'all' ? 1 : 0) +
    (dashStatusFilter !== 'all' ? 1 : 0)

  const resetDashFilters = () => {
    setDashDateFilter('all')
    setDashBoutiqueFilter('all')
    setDashOperationFilter('all')
    setDashProductFilter('')
    setDashTypeFilter('all')
    setDashStatusFilter('all')
    showToast('success', 'Filtres réinitialisés.')
  }

  const copyDiagnosticReport = async () => {
    const report = missingTables
      .map((m) => `- ${m.table} (${m.code}) : ${m.message}`)
      .join('\n')
    try {
      await navigator.clipboard.writeText(
        `Diagnostic ELECTRO-MEN Gestion (${new Date().toISOString()})\nTables manquantes :\n${report}`,
      )
      showToast('success', 'Rapport de diagnostic copié.')
    } catch {
      showToast('error', 'Impossible de copier le rapport.')
    }
  }

  const navigateTab = (tab: GestionTab, subView?: FinanceSubView) => {
    if (subView) setFinanceSubView(subView)
    setActiveTab(tab)
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  const hasTreasuryError =
    Boolean(treasuryOverview?.error) ||
    (treasuryOverview !== null && !treasuryOverview.ok && treasuryOverview.missingTables.length > 0)
  const hasTreasuryData = treasuryOverview !== null && treasuryOverview.ok && !treasuryOverview.error
  const treasuryLiquidity = Number(treasuryOverview?.balances.total_liquidity ?? 0)

  const hasStocksError =
    Boolean(stocksOverview?.error) ||
    (stocksOverview !== null && !stocksOverview.ok && stocksOverview.missingTables.length > 0)
  const hasStocksData = stocksOverview !== null && stocksOverview.ok && !stocksOverview.error
  const stockRupturesCount = hasStocksData
    ? (stocksOverview?.balances ?? []).filter((b) => Number(b.available) <= 0).length
    : null
  const netStockAvailable = hasStocksData ? stocksOverview?.totals.net_available ?? '0' : null

  const ROLE_LABELS: Record<string, string> = {
    super_admin: 'Super administrateur',
    admin: 'Administrateur',
    admin_secondary: 'Administrateur secondaire',
    gestion: 'Gestionnaire',
  }
  const roleLabel = ROLE_LABELS[activeRole] ?? activeRole
  const roleExtraLabels = (session?.user.extraRoles ?? []).filter(Boolean)
  const roleSubtitle = session?.user
    ? `Rôle attribué : ${roleLabel}${
        session.user.fullName ? ` · ${session.user.fullName}` : session.user.email ? ` · ${session.user.email}` : ''
      }${roleExtraLabels.length > 0 ? ` · ${roleExtraLabels.join(', ')}` : ''}`
    : `Rôle attribué : ${roleLabel} · Accès opérationnel`

  const SECTION_TITLES: Record<GestionTab, string> = {
    dashboard: 'Tableau de bord',
    finance: 'Lots & Finance',
    orders: 'Commandes',
    payments: 'Paiements',
    stocks: 'Stocks & Mouvements',
    treasury: 'Trésorerie & Dépenses',
    investments: 'Investissements & Clôture',
    investors: 'Investisseurs',
    products: 'Catalogue produits',
    roles: 'Sécurité & Gestion',
    logs: 'Audit gestion & financement',
  }
  const activeNavItem = navItems.find((item) => item.id === activeTab)
  const activeTabLabel = activeNavItem?.label ?? 'Tableau de bord'
  const activeSectionTitle = SECTION_TITLES[activeTab] ?? activeTabLabel

  const syncLabel = !isOnline
    ? 'Hors ligne'
    : isLoading
      ? 'Mise à jour…'
      : realtimeState === 'reconnecting'
        ? 'Reconnexion…'
        : realtimeState === 'connecting'
          ? 'Connexion…'
          : 'Synchronisé · En direct'

  const syncPillClass = !isOnline
    ? 'border-rose-200 bg-rose-50 text-rose-700'
    : isLoading || realtimeState === 'connecting'
      ? 'border-[#E6D5A3] bg-[#FAF7EE] text-[#8F6518]'
      : realtimeState === 'reconnecting'
        ? 'border-amber-200 bg-amber-50 text-amber-800'
        : 'border-emerald-200 bg-emerald-50 text-emerald-700'

  const syncDotClass = !isOnline
    ? 'bg-rose-600'
    : isLoading || realtimeState === 'connecting'
      ? 'animate-pulse bg-[#C89B2B]'
      : realtimeState === 'reconnecting'
        ? 'bg-amber-600'
        : 'bg-emerald-600'

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F6F3] text-[#1C1917]">
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-4 px-3.5 pb-8 pt-[max(1rem,env(safe-area-inset-top))] sm:space-y-5 sm:px-6 sm:pb-10 sm:pt-5">
        {/* Premium white rounded header card with thin gold top stripe (no full-bleed top/bottom bar, no manual Actualiser button) */}
        <header className="overflow-hidden rounded-2xl border border-[#EAE7DF] bg-white shadow-[0_12px_36px_-24px_rgba(28,25,23,0.16)]">
          <div
            aria-hidden="true"
            className="h-[3px] w-full bg-gradient-to-r from-[#D4AF37] via-[#C89B2B] to-[#E6BE53]"
          />

          {/* Top brand row: Logo + ELECTRO-MEN · GESTION + role subtitle | live sync pill + optional Install / Sign out */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4">
            <div className="flex min-w-0 items-center gap-3">
              <Logo bare />
              <div className="min-w-0 border-l border-[#EAE7DF] pl-3">
                <p className="truncate text-[11px] font-bold tracking-[0.14em] text-[#8F6518]">
                  ELECTRO-MEN · GESTION
                </p>
                <p className="mt-0.5 truncate text-xs text-stone-500">
                  {roleSubtitle}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <span
                className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold ${syncPillClass}`}
                aria-live="polite"
              >
                <span className={`size-1.5 shrink-0 rounded-full ${syncDotClass}`} />
                <span>{syncLabel}</span>
              </span>

              {!pwa.isInstalled && (
                <button
                  type="button"
                  onClick={() => void handleInstallClick()}
                  className="hidden h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[#EAE7DF] bg-white px-3 text-[11.5px] font-semibold text-[#1C1917] transition hover:border-[#C89B2B] hover:text-[#8F6518] sm:inline-flex"
                  title="Installer l’application ELECTRO-MEN Gestion"
                >
                  <Download size={13} className="shrink-0 text-[#C89B2B]" />
                  <span>Installer</span>
                </button>
              )}

              {authRequired && (
                <button
                  type="button"
                  onClick={() => {
                    try {
                      window.localStorage.removeItem(GESTION_SESSION_STORAGE_KEY)
                    } catch {
                      // ignore storage errors
                    }
                    if (supabase) void supabase.auth.signOut().catch(() => undefined)
                    setSession(null)
                    showToast('success', 'Session fermée.')
                  }}
                  aria-label="Déconnexion"
                  title="Déconnexion"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#EAE7DF] bg-white text-stone-600 transition hover:bg-stone-50 hover:text-[#1C1917] sm:w-auto sm:gap-1.5 sm:px-3"
                >
                  <LogOut size={13} />
                  <span className="hidden text-[11.5px] font-semibold sm:inline">Quitter</span>
                </button>
              )}
            </div>
          </div>

          {/* Breadcrumb + Large Section Title + Role pill badge */}
          <div className="border-t border-[#F2EFE8] px-4 py-3.5 sm:px-6 sm:py-4">
            <nav aria-label="Fil d’Ariane" className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-stone-500">
              <button
                type="button"
                onClick={() => navigateTab('dashboard')}
                className="font-medium text-stone-500 transition hover:text-[#8F6518]"
              >
                Espace de Gestion
              </button>
              <span aria-hidden="true" className="text-stone-300">
                /
              </span>
              <span className="font-semibold text-[#1C1917]">{activeTabLabel}</span>
            </nav>

            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2.5">
              <h1 className="text-xl font-bold tracking-tight text-[#1C1917] sm:text-2xl">
                {activeSectionTitle}
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E6D5A3] bg-[#FAF7EE] px-3 py-1 text-[11.5px] font-semibold text-[#8F6518]">
                <ShieldCheck size={13} className="shrink-0 text-[#C89B2B]" />
                <span>{roleLabel}</span>
              </span>
            </div>
          </div>

          {/* Clean integrated horizontal-scroll tab bar — gold accent ONLY on active tab */}
          <div className="border-t border-[#F2EFE8] bg-[#FCFCFB]">
            <nav
              aria-label="Navigation Espace de Gestion"
              className="em-no-scrollbar flex items-center gap-1 overflow-x-auto scroll-smooth px-2.5 py-1.5 sm:px-4"
            >
              {navItems.map(({ id, label, icon: Icon }) => {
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
                    onClick={() => navigateTab(id)}
                    className={`relative inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-[12px] font-semibold transition sm:px-3.5 sm:text-[12.5px] ${
                      active
                        ? 'border border-[#E6D5A3] bg-[#FAF7EE] text-[#8F6518]'
                        : 'border border-transparent text-stone-600 hover:bg-white hover:text-[#1C1917]'
                    }`}
                  >
                    <Icon
                      size={14}
                      className={active ? 'shrink-0 text-[#C89B2B]' : 'shrink-0 text-stone-400'}
                    />
                    <span>{label}</span>
                    {badgeCount > 0 && (
                      <span className="font-mono text-[10.5px] font-bold tabular-nums text-[#8F6518]">
                        ({badgeCount})
                      </span>
                    )}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-[#C89B2B]"
                      />
                    )}
                  </button>
                )
              })}
            </nav>
          </div>
        </header>

        {loadError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#EAE7DF] bg-white px-3.5 py-2.5 text-xs text-stone-700"
          >
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-600" />
              <p className="min-w-0 leading-snug">
                <span className="font-semibold text-[#1C1917]">Synchronisation interrompue : </span>
                {loadError}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadAll(true)}
              disabled={isLoading}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[#EAE7DF] bg-white px-3 text-[11px] font-semibold text-[#8F6518] transition hover:border-[#C89B2B] hover:bg-[#FAF7EE] disabled:opacity-60"
            >
              <RefreshCw size={12} className={isLoading ? 'animate-spin' : ''} />
              Réessayer
            </button>
          </div>
        )}

        {pwa.installFeedback && (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-[#EAE7DF] bg-white px-3.5 py-2.5 text-xs text-stone-700">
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
            aria-live="polite"
            className={`fixed inset-x-3.5 bottom-4 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold shadow-[0_12px_32px_-12px_rgba(28,25,23,0.28)] sm:inset-x-auto sm:right-5 sm:mx-0 ${
              toast.type === 'success'
                ? 'border-emerald-200 bg-white text-emerald-800'
                : 'border-rose-200 bg-white text-rose-800'
            }`}
          >
            <span className="min-w-0 leading-snug">{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Fermer la notification"
              className="shrink-0 rounded-md p-0.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Discreet structured PGRST205 alert with expandable diagnostic drawer */}
        {missingTables.length > 0 &&
          activeTab !== 'finance' &&
          activeTab !== 'stocks' &&
          activeTab !== 'treasury' && (
            <div
              role="alert"
              className="overflow-hidden rounded-xl border border-[#EAE7DF] bg-white"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                <div className="flex min-w-0 items-center gap-2 text-stone-700">
                  <AlertTriangle size={14} className="shrink-0 text-amber-600" />
                  <span className="truncate font-medium">
                    {missingTables.length} table(s) absente(s) (PGRST205)
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowSchemaDiagnostic((prev) => !prev)}
                    aria-expanded={showSchemaDiagnostic}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#EAE7DF] bg-[#FCFCFB] px-2.5 text-[11px] font-semibold text-stone-700 transition hover:border-[#C89B2B] hover:text-[#8F6518]"
                  >
                    <span>Diagnostic</span>
                    <ChevronDown
                      size={12}
                      className={`transition-transform ${showSchemaDiagnostic ? 'rotate-180' : ''}`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => void loadAll(true)}
                    disabled={isLoading}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#EAE7DF] bg-white px-2.5 text-[11px] font-semibold text-[#8F6518] transition hover:bg-[#FCF9F0] disabled:opacity-60"
                  >
                    <RefreshCw size={11} className={isLoading ? 'animate-spin' : ''} />
                    <span>Réessayer</span>
                  </button>
                </div>
              </div>

              {showSchemaDiagnostic && (
                <div className="border-t border-[#F0EDE6] bg-[#FCFCFB] px-3.5 py-3 text-xs">
                  <ul className="space-y-1.5">
                    {missingTables.map((m) => (
                      <li
                        key={m.table}
                        className="flex flex-col gap-0.5 border-b border-[#F0EDE6] pb-1.5 last:border-0 last:pb-0 sm:flex-row sm:items-baseline sm:justify-between"
                      >
                        <span className="font-mono text-[11px] font-semibold text-[#1C1917]">
                          {m.table} · {m.code}
                        </span>
                        <span className="text-[11px] text-stone-500">{m.message}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void copyDiagnosticReport()}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#EAE7DF] bg-white px-3 text-[11px] font-semibold text-stone-700 hover:border-[#C89B2B] hover:text-[#8F6518]"
                    >
                      <Copy size={12} />
                      <span>Copier le diagnostic</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void loadAll(true)}
                      disabled={isLoading}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#C89B2B] px-3 text-[11px] font-semibold text-white hover:bg-[#B28722] disabled:opacity-60"
                    >
                      <RefreshCw size={12} className={isLoading ? 'animate-spin' : ''} />
                      <span>Relancer la vérification</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

        {/* DASHBOARD — KPI 2x2 FIRST, collapsible Filters accordion, compact SaaS module grid */}
        {activeTab === 'dashboard' && (
          <div className="space-y-4 sm:space-y-5">
            {/* Primary 2x2 KPIs FIRST */}
            <section aria-label="Indicateurs clés" className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-4">
              <button
                type="button"
                onClick={() => {
                  if (navItems.some((item) => item.id === 'investments')) {
                    setInvFilter('pending')
                    navigateTab('investments')
                  } else {
                    showToast('error', 'Accès Investissements non autorisé pour ce rôle.')
                  }
                }}
                className="flex min-w-0 flex-col rounded-2xl border border-[#EAE7DF] bg-white p-3.5 text-left transition hover:border-[#D4AF37] active:scale-[0.99] sm:p-4"
              >
                <div className="flex w-full items-center justify-between gap-1.5">
                  <span className="truncate text-[11px] font-semibold text-stone-500 sm:text-xs">
                    Inv. en attente
                  </span>
                  <Clock size={14} className="shrink-0 text-[#C89B2B]" />
                </div>
                <p className="mt-1.5 truncate font-mono text-xl font-bold tabular-nums text-[#1C1917] sm:text-2xl">
                  {loadError && investments.length === 0
                    ? '—'
                    : isLoading && investments.length === 0
                      ? '…'
                      : kpis.dashPendingInvCount}
                </p>
                <p className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-stone-500">
                  {loadError && investments.length === 0
                    ? 'Indisponible (API)'
                    : isLoading && investments.length === 0
                      ? 'Chargement…'
                      : formatFcfa(kpis.dashPendingInvAmount)}
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (navItems.some((item) => item.id === 'investments')) {
                    setInvFilter('confirmed')
                    navigateTab('investments')
                  } else {
                    showToast('error', 'Accès Investissements non autorisé pour ce rôle.')
                  }
                }}
                className="flex min-w-0 flex-col rounded-2xl border border-[#EAE7DF] bg-white p-3.5 text-left transition hover:border-emerald-300 active:scale-[0.99] sm:p-4"
              >
                <div className="flex w-full items-center justify-between gap-1.5">
                  <span className="truncate text-[11px] font-semibold text-stone-500 sm:text-xs">
                    Inv. confirmés
                  </span>
                  <CheckCircle2 size={14} className="shrink-0 text-emerald-600" />
                </div>
                <p className="mt-1.5 truncate font-mono text-xl font-bold tabular-nums text-[#1C1917] sm:text-2xl">
                  {loadError && investments.length === 0
                    ? '—'
                    : isLoading && investments.length === 0
                      ? '…'
                      : kpis.dashConfirmedInvCount}
                </p>
                <p className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-emerald-700">
                  {loadError && investments.length === 0
                    ? 'Indisponible (API)'
                    : isLoading && investments.length === 0
                      ? 'Chargement…'
                      : formatFcfa(kpis.dashConfirmedInvAmount)}
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (navItems.some((item) => item.id === 'treasury')) {
                    navigateTab('treasury')
                  } else {
                    showToast('error', 'Accès Trésorerie non autorisé pour ce rôle.')
                  }
                }}
                className="flex min-w-0 flex-col rounded-2xl border border-[#EAE7DF] bg-white p-3.5 text-left transition hover:border-[#D4AF37] active:scale-[0.99] sm:p-4"
              >
                <div className="flex w-full items-center justify-between gap-1.5">
                  <span className="truncate text-[11px] font-semibold text-stone-500 sm:text-xs">
                    Trésorerie
                  </span>
                  <Wallet size={14} className="shrink-0 text-[#C89B2B]" />
                </div>
                <p className="mt-1.5 truncate font-mono text-base font-bold tabular-nums text-[#1C1917] sm:text-xl">
                  {hasTreasuryData ? formatFcfa(treasuryLiquidity) : isLoading && !treasuryOverview ? '…' : '—'}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-stone-500">
                  {hasTreasuryData
                    ? 'Caisse · MM · Banque'
                    : hasTreasuryError
                      ? 'Indisponible (API / table)'
                      : 'En attente de données'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (navItems.some((item) => item.id === 'stocks')) {
                    navigateTab('stocks')
                  } else {
                    showToast('error', 'Accès Stocks non autorisé pour ce rôle.')
                  }
                }}
                className="flex min-w-0 flex-col rounded-2xl border border-[#EAE7DF] bg-white p-3.5 text-left transition hover:border-[#D4AF37] active:scale-[0.99] sm:p-4"
              >
                <div className="flex w-full items-center justify-between gap-1.5">
                  <span className="truncate text-[11px] font-semibold text-stone-500 sm:text-xs">
                    Stock
                  </span>
                  <Boxes size={14} className="shrink-0 text-[#C89B2B]" />
                </div>
                <p className="mt-1.5 truncate font-mono text-xl font-bold tabular-nums text-[#1C1917] sm:text-2xl">
                  {netStockAvailable !== null ? netStockAvailable : isLoading && !stocksOverview ? '…' : '—'}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-stone-500">
                  {hasStocksData
                    ? stockRupturesCount && stockRupturesCount > 0
                      ? `${stockRupturesCount} rupture(s)`
                      : `${kpis.dashOrdersCount} cmd.`
                    : hasStocksError
                      ? 'Indisponible (API / table)'
                      : 'En attente de données'}
                </p>
              </button>
            </section>

            {/* Centralized control bar: quick search + collapsible Filters toggle */}
            <section
              aria-label="Barre de recherche et filtres du tableau de bord"
              className="rounded-2xl border border-[#EAE7DF] bg-white"
            >
              <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 sm:px-4">
                <label className="relative min-w-[180px] flex-1">
                  <Search
                    size={14}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
                  />
                  <input
                    type="search"
                    aria-label="Recherche rapide produit, SKU ou référence"
                    value={dashProductFilter}
                    onChange={(e) => setDashProductFilter(e.target.value)}
                    placeholder="Rechercher produit, SKU, référence…"
                    className="h-9 w-full rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] pl-8 pr-3 text-xs text-[#1C1917] outline-none placeholder:text-stone-400 focus:border-[#C89B2B] focus:bg-white"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => setIsDashFiltersOpen((prev) => !prev)}
                  aria-expanded={isDashFiltersOpen}
                  className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                    isDashFiltersOpen || activeDashFilterCount > 0
                      ? 'border-[#C89B2B] bg-[#FAF7EE] text-[#8F6518]'
                      : 'border-[#EAE7DF] bg-white text-[#1C1917] hover:bg-stone-50'
                  }`}
                >
                  <SlidersHorizontal size={13} className="text-[#C89B2B]" />
                  <span>Filtres</span>
                  {activeDashFilterCount > 0 && (
                    <span className="font-mono text-[10.5px] font-bold tabular-nums">
                      ({activeDashFilterCount})
                    </span>
                  )}
                  <ChevronDown
                    size={13}
                    className={`transition-transform ${isDashFiltersOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                <span className="hidden font-mono text-[11px] tabular-nums text-stone-500 md:inline">
                  {kpis.dashOrdersCount} cmd · {kpis.dashPaymentsCount} flux
                </span>

                {activeDashFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={resetDashFilters}
                    className="text-[11.5px] font-semibold text-[#8F6518] hover:underline"
                  >
                    Réinitialiser
                  </button>
                )}
              </div>

              {isDashFiltersOpen && (
                <div className="border-t border-[#F0EDE6] px-3.5 py-3.5 sm:px-4">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    <select
                      aria-label="Filtrer par date"
                      value={dashDateFilter}
                      onChange={(e) => setDashDateFilter(e.target.value as typeof dashDateFilter)}
                      className="h-10 rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs font-medium text-[#1C1917] outline-none focus:border-[#C89B2B]"
                    >
                      <option value="all">Période : Toutes dates</option>
                      <option value="today">Aujourd’hui</option>
                      <option value="7d">7 derniers jours</option>
                      <option value="30d">30 derniers jours</option>
                    </select>

                    <select
                      aria-label="Filtrer par boutique"
                      value={dashBoutiqueFilter}
                      onChange={(e) => setDashBoutiqueFilter(e.target.value as typeof dashBoutiqueFilter)}
                      className="h-10 rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs font-medium text-[#1C1917] outline-none focus:border-[#C89B2B]"
                    >
                      <option value="all">Boutique : Toutes</option>
                      <option value="Électronique">Électronique</option>
                      <option value="Informatique">Informatique</option>
                      <option value="Électrotechnique">Électrotechnique</option>
                    </select>

                    <select
                      aria-label="Filtrer par opération"
                      value={dashOperationFilter}
                      onChange={(e) => setDashOperationFilter(e.target.value)}
                      className="h-10 rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs font-medium text-[#1C1917] outline-none focus:border-[#C89B2B]"
                    >
                      <option value="all">Opération : Toutes</option>
                      {(financeOverview?.operations ?? []).map((op) => (
                        <option key={op.id} value={op.id}>
                          {op.code} — {op.title}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Filtrer par type"
                      value={dashTypeFilter}
                      onChange={(e) => setDashTypeFilter(e.target.value as typeof dashTypeFilter)}
                      className="h-10 rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs font-medium text-[#1C1917] outline-none focus:border-[#D4AF37]"
                    >
                      <option value="all">Type : Tous flux</option>
                      <option value="orders">Commandes</option>
                      <option value="payments">Paiements</option>
                      <option value="investments">Investissements</option>
                      <option value="stocks">Stocks</option>
                      <option value="treasury">Trésorerie</option>
                    </select>

                    <select
                      aria-label="Filtrer par statut"
                      value={dashStatusFilter}
                      onChange={(e) => setDashStatusFilter(e.target.value)}
                      className="h-10 rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs font-medium text-[#1C1917] outline-none focus:border-[#D4AF37]"
                    >
                      <option value="all">Statut : Tous</option>
                      <option value="pending">En attente</option>
                      <option value="partial_paid">Partiel</option>
                      <option value="paid">Payée</option>
                      <option value="confirmed">Confirmée</option>
                      <option value="completed">Terminée</option>
                      <option value="cancelled">Annulée</option>
                      <option value="refunded">Remboursée</option>
                    </select>
                  </div>
                  <div className="mt-3 flex items-center justify-end gap-2">
                    {activeDashFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={resetDashFilters}
                        className="h-8 rounded-lg border border-[#EAE7DF] bg-white px-3 text-[11px] font-semibold text-stone-700 hover:bg-stone-50"
                      >
                        Tout effacer
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setIsDashFiltersOpen(false)
                        showToast('success', 'Filtres appliqués.')
                      }}
                      className="h-8 rounded-lg bg-[#C89B2B] px-3.5 text-[11px] font-semibold text-white hover:bg-[#B28722]"
                    >
                      Appliquer
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Compact 2-column mobile / 4-column desktop module control grid */}
            <section aria-label="Accès direct aux modules de gestion">
              <h2 className="mb-2.5 text-xs font-bold text-stone-500">
                Modules de contrôle
              </h2>
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
                {[
                  {
                    key: 'lots',
                    tab: 'finance' as GestionTab,
                    subView: 'lots' as FinanceSubView,
                    title: 'Approvisionnements & Lots',
                    subtitle: `${dashLots.length} lot(s) · NUMERIC`,
                    cta: 'Ouvrir',
                    icon: Layers,
                  },
                  {
                    key: 'pricing',
                    tab: 'finance' as GestionTab,
                    subView: 'pricing' as FinanceSubView,
                    title: 'Prix & Coefficients',
                    subtitle: `${financeOverview?.snapshots.length ?? 0} snapshot(s)`,
                    cta: 'Ajuster',
                    icon: Calculator,
                  },
                  {
                    key: 'orders',
                    tab: 'orders' as GestionTab,
                    title: 'Commandes & Paiements',
                    subtitle: `${kpis.dashOrdersCount} cmd · ${formatFcfa(kpis.dashPaymentsTotal)}`,
                    cta: 'Valider',
                    icon: ClipboardList,
                  },
                  {
                    key: 'stocks',
                    tab: 'stocks' as GestionTab,
                    title: 'Stocks & Mouvements',
                    subtitle: `${dashStocksMovements.length} mouv. · ${stockRupturesCount} rupture(s)`,
                    cta: 'Ouvrir',
                    icon: Boxes,
                  },
                  {
                    key: 'treasury',
                    tab: 'treasury' as GestionTab,
                    title: 'Trésorerie & Dépenses',
                    subtitle: `${dashTreasuryEntries.length} écriture(s)`,
                    cta: 'Ouvrir',
                    icon: Wallet,
                  },
                  {
                    key: 'capital',
                    tab: 'finance' as GestionTab,
                    subView: 'operations' as FinanceSubView,
                    title: 'Capital & Clôture',
                    subtitle: `${dashOperations.length} op. · 12–18 %`,
                    cta: 'Gérer',
                    icon: TrendingUp,
                  },
                  {
                    key: 'corrections',
                    tab: 'finance' as GestionTab,
                    subView: 'ledger' as FinanceSubView,
                    title: 'Corrections & Retours',
                    subtitle: `${financeOverview?.ledger.length ?? 0} écriture(s)`,
                    cta: 'Consulter',
                    icon: RotateCcw,
                  },
                  {
                    key: 'investors',
                    tab: 'investors' as GestionTab,
                    title: 'Investisseurs',
                    subtitle: `${investors.length} compte(s)`,
                    cta: 'Voir',
                    icon: UserRoundCheck,
                  },
                ]
                  .filter((card) => navItems.some((item) => item.id === card.tab))
                  .map((card) => {
                    const CardIcon = card.icon
                    return (
                      <button
                        key={card.key}
                        type="button"
                        onClick={() => navigateTab(card.tab, card.subView)}
                        className="group flex min-w-0 flex-col justify-between rounded-2xl border border-[#EAE7DF] bg-white p-3.5 text-left transition hover:border-[#D4AF37] active:scale-[0.99] sm:p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[12.5px] font-bold leading-snug text-[#1C1917] sm:text-sm">
                              {card.title}
                            </p>
                            <p className="mt-1 truncate text-[11px] text-stone-500">
                              {card.subtitle}
                            </p>
                          </div>
                          <CardIcon size={16} className="mt-0.5 shrink-0 text-[#C89B2B]" />
                        </div>
                        <span className="mt-3 inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#8F6518]">
                          <span>{card.cta}</span>
                          <ArrowRight size={12} className="transition group-hover:translate-x-0.5" />
                        </span>
                      </button>
                    )
                  })}
              </div>
            </section>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <section className="rounded-2xl border border-[#EAE7DF] bg-white p-5 shadow-[0_6px_24px_-18px_rgba(28,25,23,0.1)]">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#1C1917]">
                    Investissements récents
                  </h2>
                  {navItems.some((item) => item.id === 'investments') && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('investments')}
                      className="text-xs font-semibold text-[#8F6518] hover:underline"
                    >
                      Tout voir
                    </button>
                  )}
                </div>
                {dashInvestments.length === 0 ? (
                  <p className="py-6 text-center text-xs text-stone-500">
                    Aucun investissement enregistré pour ces filtres.
                  </p>
                ) : (
                  <div className="divide-y divide-[#F0EDE6]">
                    {dashInvestments.slice(0, 5).map((item) => {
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
                            <span className={`mt-0.5 block text-[11px] font-semibold ${meta.textClass}`}>
                              {meta.label}
                            </span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-[#EAE7DF] bg-white p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#1C1917]">
                    Dernières actions · Gestion &amp; Financement
                  </h2>
                  <button
                    type="button"
                    onClick={() => navigateTab('logs')}
                    className="text-xs font-semibold text-[#8F6518] hover:underline"
                  >
                    Audit dédié
                  </button>
                </div>
                {logs.length === 0 ? (
                  <p className="py-6 text-center text-xs text-stone-500">
                    Aucune action de gestion ou de financement journalisée.
                  </p>
                ) : (
                  <div className="divide-y divide-[#F0EDE6]">
                    {logs.slice(0, 5).map((log) => (
                      <div key={log.id} className="py-2.5">
                        <p className="text-xs font-medium text-[#1C1917]">{log.summary}</p>
                        <p className="mt-0.5 font-mono text-[10.5px] text-stone-500">
                          {log.actor_email || 'Système'} · {log.entity_type} · {formatDateTime(log.created_at)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {/* ORDERS */}
        {activeTab === 'orders' && (isSuperAdmin || permissions.view_orders || permissions.manage_orders) && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex h-9 items-center rounded-lg border border-[#C89B2B] bg-[#FAF7EE] px-3.5 text-xs font-semibold text-[#8F6518]">
                Commandes ({orders.length})
              </span>
              {navItems.some((item) => item.id === 'payments') && (
                <button
                  type="button"
                  onClick={() => setActiveTab('payments')}
                  className="h-9 rounded-lg border border-[#EAE7DF] bg-white px-3.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  Paiements ({payments.length})
                </button>
              )}
            </div>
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
                  const canUpdateOrder = isSuperAdmin || permissions.manage_orders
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
                            <span className={`text-[11px] font-semibold ${meta.textClass}`}>
                              · {meta.label}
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
                          {canUpdateOrder && (
                            <select
                              disabled={busy}
                              value={order.status}
                              aria-label={`Statut de la commande ${order.order_code}`}
                              onChange={(event) =>
                                void handleOrderStatus(
                                  order,
                                  event.target.value as
                                    | 'pending'
                                    | 'partial_paid'
                                    | 'paid'
                                    | 'confirmed'
                                    | 'completed'
                                    | 'cancelled'
                                    | 'refunded',
                                )
                              }
                              className="h-9 rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs font-semibold text-[#1C1917] outline-none focus:border-[#D4AF37]"
                            >
                              <option value="pending">En attente</option>
                              <option value="partial_paid">Paiement partiel</option>
                              <option value="paid">Payée</option>
                              <option value="confirmed">Confirmée</option>
                              <option value="completed">Terminée</option>
                              <option value="cancelled">Annulée</option>
                              <option value="refunded">Remboursée</option>
                            </select>
                          )}
                        </div>
                      </div>

                      {order.items.length > 0 && (
                        <div className="mt-3 rounded-xl border border-[#F0EDE6] bg-[#FCFCFB] px-3 py-2">
                          <ul className="space-y-1 text-xs text-stone-600">
                            {order.items.map((item, idx) => {
                              const stockMatch = (stocksOverview?.balances ?? []).find(
                                (b) => b.sku.trim().toLowerCase() === item.sku.trim().toLowerCase(),
                              )
                              const avail = stockMatch ? Number(stockMatch.available) : null
                              return (
                                <li
                                  key={`${item.sku}-${idx}`}
                                  className="flex flex-wrap items-center justify-between gap-2"
                                >
                                  <span className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                                    <span>
                                      {item.quantity} × {item.sku}
                                    </span>
                                    {stockMatch && (
                                      <span
                                        className={`rounded-md border px-1.5 py-0.5 font-sans text-[10px] font-semibold ${
                                          avail !== null && avail < item.quantity
                                            ? 'border-rose-200 bg-rose-50 text-rose-700'
                                            : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                        }`}
                                      >
                                        {avail !== null && avail <= 0
                                          ? 'Rupture'
                                          : `Dispo : ${stockMatch.available}`}
                                      </span>
                                    )}
                                  </span>
                                  <span className="shrink-0 font-mono text-[11px] tabular-nums">
                                    {formatFcfa(item.price_fcfa * item.quantity)}
                                  </span>
                                </li>
                              )
                            })}
                          </ul>
                        </div>
                      )}

                      {canUpdateOrder && (
                        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setAdjustingOrderId((cur) =>
                                cur === (order.id || order.order_code)
                                  ? null
                                  : order.id || order.order_code,
                              )
                            }
                            aria-expanded={adjustingOrderId === (order.id || order.order_code)}
                            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-[11.5px] font-semibold transition ${
                              adjustingOrderId === (order.id || order.order_code)
                                ? 'border-[#C89B2B] bg-[#C89B2B] text-white'
                                : 'border-[#D4AF37] bg-[#FCF9F0] text-[#8F6518] hover:bg-[#F5E9C4]'
                            }`}
                          >
                            {adjustingOrderId === (order.id || order.order_code)
                              ? 'Fermer l’ajustement'
                              : 'Ajuster / Encaisser'}
                          </button>
                        </div>
                      )}

                      {canUpdateOrder && adjustingOrderId === (order.id || order.order_code) && (
                        <OrderAdjustPanel
                          order={order}
                          stockBalances={stocksOverview?.balances ?? []}
                          lots={financeOverview?.lots ?? []}
                          catalogProducts={catalogProducts}
                          actorEmail={actorEmail}
                          onClose={() => setAdjustingOrderId(null)}
                          onSaved={loadAll}
                          onNotify={showToast}
                        />
                      )}
                    </article>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* PAYMENTS (clients, formations, investisseurs, dividendes) */}
        {activeTab === 'payments' && canAccessPayments && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {navItems.some((item) => item.id === 'orders') && (
                <button
                  type="button"
                  onClick={() => setActiveTab('orders')}
                  className="h-9 rounded-lg border border-[#EAE7DF] bg-white px-3.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  Commandes ({orders.length})
                </button>
              )}
              <span className="inline-flex h-9 items-center rounded-lg border border-[#C89B2B] bg-[#FAF7EE] px-3.5 text-xs font-semibold text-[#8F6518]">
                Paiements ({payments.length})
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <div className="rounded-2xl border border-[#EAE7DF] bg-white p-4">
                <p className="text-xs font-semibold text-stone-500">Total confirmé / partagé</p>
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

            <div className="flex flex-col gap-3 rounded-2xl border border-[#EAE7DF] bg-white p-4 sm:flex-row sm:items-center">
              <label className="relative flex-1">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                <input
                  type="search"
                  value={paymentSearch}
                  onChange={(event) => setPaymentSearch(event.target.value)}
                  placeholder="Rechercher par opération, client, formation, investisseur…"
                  className="h-10 w-full rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] pl-9 pr-3 text-xs outline-none focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#D4AF37]/25"
                />
              </label>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: 'Tous' },
                    { id: 'client', label: 'Clients' },
                    { id: 'training', label: 'Formations' },
                    { id: 'investor', label: 'Investisseurs' },
                    { id: 'dividend', label: 'Dividendes' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPaymentCategoryFilter(item.id)}
                    className={`h-9 rounded-full border px-3 text-xs font-semibold transition ${
                      paymentCategoryFilter === item.id
                        ? 'border-[#D4AF37] bg-[#FCF9F0] text-[#7A6126]'
                        : 'border-[#EAE7DF] bg-white text-stone-600 hover:bg-stone-50'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-[#EAE7DF] bg-white shadow-[0_6px_22px_-18px_rgba(28,25,23,0.12)]">
              {filteredPayments.length === 0 ? (
                <p className="px-6 py-12 text-center text-xs text-stone-500">
                  Aucun flux financier enregistré pour cette catégorie.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left text-xs">
                    <thead className="border-b border-[#F0EDE6] bg-[#FCFCFB] text-[10.5px] uppercase tracking-[0.06em] text-stone-500">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Opération</th>
                        <th className="px-4 py-3 font-semibold">Type</th>
                        <th className="px-4 py-3 font-semibold">Titulaire</th>
                        <th className="px-4 py-3 font-semibold">Statut</th>
                        <th className="px-4 py-3 text-right font-semibold">Montant</th>
                        <th className="px-4 py-3 text-right font-semibold">Validation directe</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0EDE6]">
                      {filteredPayments.map((payment) => {
                        const meta = getStatusMeta(payment.status)
                        const canAct = canActOnPaymentCategory(payment.category)
                        const busy = busyKey === payment.id
                        const isDividend = payment.category === 'dividend'
                        const isInvestor = payment.category === 'investor'
                        return (
                          <tr key={payment.id} className="hover:bg-[#FCFCFB]">
                            <td className="px-4 py-3">
                              <p className="font-semibold text-[#1C1917]">{payment.label}</p>
                              <p className="font-mono text-[10.5px] text-stone-500">
                                {payment.method} · {formatDateTime(payment.date)}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <span className="text-[11.5px] font-medium text-[#8F6518]">
                                {PAYMENT_CATEGORY_LABELS[payment.category]}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-stone-700">{payment.party}</td>
                            <td className="px-4 py-3">
                              <span className={`text-[11.5px] font-semibold ${meta.textClass}`}>
                                {meta.label}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#1C1917]">
                              {formatFcfa(payment.amountFcfa)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {canAct ? (
                                <div className="inline-flex items-center gap-1.5">
                                  {isDividend ? (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handlePaymentAction(payment, 'share_dividend')}
                                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-gradient-to-br from-[#F3D06B] via-[#D4AF37] to-[#C89B2B] px-2.5 text-[11px] font-bold text-[#1A1407] shadow-xs transition hover:brightness-105 disabled:opacity-60"
                                    >
                                      <Share2 size={12} />
                                      <span>Partager</span>
                                    </button>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                          void handlePaymentAction(
                                            payment,
                                            isInvestor ? 'approve_payment' : 'confirm_payment',
                                          )
                                        }
                                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-gradient-to-br from-[#F3D06B] via-[#D4AF37] to-[#C89B2B] px-2.5 text-[11px] font-bold text-[#1A1407] shadow-xs transition hover:brightness-105 disabled:opacity-60"
                                      >
                                        <CheckCircle2 size={12} />
                                        <span>{isInvestor ? 'Approuver' : 'Confirmer'}</span>
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => void handlePaymentAction(payment, 'reject_payment')}
                                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 text-[11px] font-semibold text-rose-800 transition hover:bg-rose-100 disabled:opacity-60"
                                        aria-label="Refuser"
                                      >
                                        <XCircle size={12} />
                                      </button>
                                    </>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[11px] text-stone-400">Rôle non habilité</span>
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
          </div>
        )}

        {/* INVESTMENTS & CLOSE */}
        {activeTab === 'investments' && (isSuperAdmin || permissions.view_investments || permissions.confirm_investments) && (
          <div className="space-y-4">
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EAE7DF] bg-white px-4 py-3.5 text-xs text-stone-700">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#1C1917]">
                  <Scale size={14} className="text-[#C89B2B]" />
                  Note officielle
                </span>
                <span>Investissement ≠ prêt</span>
                <span className="text-stone-300">·</span>
                <span>Résultat net = CA − COGS − dépenses</span>
                <span className="text-stone-300">·</span>
                <span>Part investisseurs par défaut : 12 % à 18 % du bénéfice net positif uniquement</span>
                <span className="text-stone-300">·</span>
                <span>Pertes imputées au capital restant · Retrait anticipé manuel · Dérogation auditée</span>
              </div>
              {navItems.some((item) => item.id === 'finance') && (
                <button
                  type="button"
                  onClick={() => navigateTab('finance')}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#C89B2B] px-3 text-[11.5px] font-semibold text-white hover:bg-[#B28722]"
                >
                  <span>Clôturer une opération</span>
                  <ArrowRight size={12} />
                </button>
              )}
            </section>

            {(isSuperAdmin || permissions.confirm_investments) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#EAE7DF] bg-white px-4 py-3">
                <p className="text-xs font-medium text-stone-600">
                  Enregistrement manuel (formulaire replié par défaut)
                </p>
                <button
                  type="button"
                  onClick={() => setShowCreateInv((prev) => !prev)}
                  aria-expanded={showCreateInv}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition ${
                    showCreateInv
                      ? 'bg-[#C89B2B] text-white'
                      : 'border border-[#D4AF37] bg-[#FCF9F0] text-[#8F6518] hover:bg-[#F5E9C4]'
                  }`}
                >
                  <Plus size={14} />
                  {showCreateInv ? 'Fermer le formulaire' : 'Enregistrer un investissement'}
                </button>
              </div>
            )}

            {(isSuperAdmin || permissions.confirm_investments) && showCreateInv && (
              <form
                onSubmit={(event) => void handleCreateInvestment(event)}
                className="rounded-2xl border border-[#EAE7DF] bg-white p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
                    <Plus size={15} className="text-[#C89B2B]" />
                    Enregistrer un investissement
                  </h3>
                  <span className="text-[11px] text-stone-500">
                    Enregistrement direct dans <span className="font-mono">public.investments</span>
                  </span>
                </div>

                {newInvFeedback && (
                  <div
                    role={newInvFeedback.type === 'error' ? 'alert' : 'status'}
                    className={`mt-3 flex items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                      newInvFeedback.type === 'success'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-rose-200 bg-rose-50 text-rose-900'
                    }`}
                  >
                    <span className="font-medium">{newInvFeedback.text}</span>
                    <button
                      type="button"
                      onClick={() => setNewInvFeedback(null)}
                      className="text-[11px] font-semibold opacity-70 hover:opacity-100"
                    >
                      Fermer
                    </button>
                  </div>
                )}

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label
                      htmlFor="inv-create-name"
                      className="mb-1 block text-[11px] font-semibold text-stone-700"
                    >
                      Nom de l’investisseur *
                    </label>
                    <input
                      id="inv-create-name"
                      required
                      value={newInvName}
                      onChange={(e) => setNewInvName(e.target.value)}
                      placeholder="Nom complet"
                      className="h-10 w-full rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs text-[#1C1917] outline-none focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#D4AF37]/20"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="inv-create-email"
                      className="mb-1 block text-[11px] font-semibold text-stone-700"
                    >
                      E-mail
                    </label>
                    <input
                      id="inv-create-email"
                      type="email"
                      value={newInvEmail}
                      onChange={(e) => setNewInvEmail(e.target.value)}
                      placeholder="investisseur@domaine.com"
                      className="h-10 w-full rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs text-[#1C1917] outline-none focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#D4AF37]/20"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="inv-create-phone"
                      className="mb-1 block text-[11px] font-semibold text-stone-700"
                    >
                      Téléphone
                    </label>
                    <input
                      id="inv-create-phone"
                      value={newInvPhone}
                      onChange={(e) => setNewInvPhone(e.target.value)}
                      placeholder="+226 …"
                      className="h-10 w-full rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs text-[#1C1917] outline-none focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#D4AF37]/20"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="inv-create-title"
                      className="mb-1 block text-[11px] font-semibold text-stone-700"
                    >
                      Intitulé / Lot *
                    </label>
                    <input
                      id="inv-create-title"
                      required
                      value={newInvTitle}
                      onChange={(e) => setNewInvTitle(e.target.value)}
                      placeholder="ex. Souscription Lot Q1"
                      className="h-10 w-full rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs text-[#1C1917] outline-none focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#D4AF37]/20"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="inv-create-amount"
                      className="mb-1 block text-[11px] font-semibold text-stone-700"
                    >
                      Montant (FCFA) *
                    </label>
                    <input
                      id="inv-create-amount"
                      required
                      inputMode="decimal"
                      value={newInvAmount}
                      onChange={(e) => setNewInvAmount(e.target.value)}
                      placeholder="ex. 500000"
                      className="h-10 w-full rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 font-mono text-xs text-[#1C1917] outline-none focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#D4AF37]/20"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="inv-create-shares"
                      className="mb-1 block text-[11px] font-semibold text-stone-700"
                    >
                      Nombre de parts (opt.)
                    </label>
                    <input
                      id="inv-create-shares"
                      inputMode="decimal"
                      value={newInvShares}
                      onChange={(e) => setNewInvShares(e.target.value)}
                      placeholder="ex. 5"
                      className="h-10 w-full rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 font-mono text-xs text-[#1C1917] outline-none focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#D4AF37]/20"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="inv-create-channel"
                      className="mb-1 block text-[11px] font-semibold text-stone-700"
                    >
                      Canal / Compte *
                    </label>
                    <select
                      id="inv-create-channel"
                      value={newInvChannel}
                      onChange={(e) => setNewInvChannel(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs font-medium text-[#1C1917] outline-none focus:border-[#D4AF37] focus:bg-white"
                    >
                      <option value="Mobile Money">Mobile Money</option>
                      <option value="Caisse">Caisse</option>
                      <option value="Banque">Banque</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="inv-create-status"
                      className="mb-1 block text-[11px] font-semibold text-stone-700"
                    >
                      Statut initial *
                    </label>
                    <select
                      id="inv-create-status"
                      value={newInvStatus}
                      onChange={(e) =>
                        setNewInvStatus(e.target.value as 'pending' | 'confirmed')
                      }
                      className="h-10 w-full rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs font-medium text-[#1C1917] outline-none focus:border-[#D4AF37] focus:bg-white"
                    >
                      <option value="pending">En attente</option>
                      <option value="confirmed">Confirmé</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="inv-create-ref"
                      className="mb-1 block text-[11px] font-semibold text-stone-700"
                    >
                      Référence reçu / virement
                    </label>
                    <input
                      id="inv-create-ref"
                      value={newInvRef}
                      onChange={(e) => setNewInvRef(e.target.value)}
                      placeholder="Auto si vide"
                      className="h-10 w-full rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 font-mono text-xs text-[#1C1917] outline-none focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#D4AF37]/20"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label
                      htmlFor="inv-create-msg"
                      className="mb-1 block text-[11px] font-semibold text-stone-700"
                    >
                      Note / commentaire
                    </label>
                    <input
                      id="inv-create-msg"
                      value={newInvMessage}
                      onChange={(e) => setNewInvMessage(e.target.value)}
                      placeholder="Précision ou justificatif associé"
                      className="h-10 w-full rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs text-[#1C1917] outline-none focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#D4AF37]/20"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={newInvBusy}
                  className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#C89B2B] px-4 text-xs font-semibold text-white transition hover:bg-[#B28722] disabled:opacity-60"
                >
                  <Plus size={14} />
                  {newInvBusy ? 'Enregistrement…' : 'Enregistrer l’investissement'}
                </button>
              </form>
            )}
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
                  const canConfirm = isSuperAdmin || permissions.confirm_investments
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
                            <span className={`text-[11px] font-semibold ${meta.textClass}`}>
                              · {meta.label}
                            </span>
                            {record.source && (
                              <span className="font-mono text-[10.5px] text-stone-500">
                                · {record.source}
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

                      {canConfirm && (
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
                              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-br from-[#F3D06B] via-[#D4AF37] to-[#C89B2B] px-3.5 text-xs font-bold text-[#1A1407] shadow-[0_6px_14px_-8px_rgba(200,155,43,0.75)] transition hover:brightness-105 disabled:opacity-60"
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
                      )}
                    </article>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* LOTS & FINANCE (exclusively in /gestion — NEVER in Admin) */}
        {activeTab === 'finance' && (isSuperAdmin || permissions.view_investments || permissions.confirm_investments) && (
          <LotsFinancePanel
            overview={financeOverview}
            sessionToken={session?.token ?? null}
            actorEmail={actorEmail}
            canManageFinance={isSuperAdmin || permissions.confirm_investments}
            canManageDividends={isSuperAdmin || permissions.manage_dividends}
            activeSubView={financeSubView}
            onSubViewChange={setFinanceSubView}
            onRefresh={loadAll}
            onNotify={showToast}
          />
        )}

        {/* STOCKS */}
        {activeTab === 'stocks' && (isSuperAdmin || permissions.view_investments || permissions.confirm_investments || permissions.view_orders || permissions.manage_orders || permissions.manage_products) && (
          <StocksPanel
            overview={stocksOverview}
            lots={financeOverview?.lots ?? []}
            catalogProducts={catalogProducts}
            sessionToken={session?.token ?? null}
            actorEmail={actorEmail}
            canManage={isSuperAdmin || permissions.confirm_investments || permissions.manage_orders}
            onRefresh={loadAll}
            onNotify={showToast}
          />
        )}

        {/* TREASURY & EXPENSES */}
        {activeTab === 'treasury' && (isSuperAdmin || canAccessPayments || permissions.confirm_investments) && (
          <TreasuryPanel
            overview={treasuryOverview}
            operations={financeOverview?.operations ?? []}
            stockBalances={stocksOverview?.balances ?? []}
            investments={investments}
            investors={investors}
            payments={payments}
            financePayments={financeOverview?.payments ?? []}
            canViewInvestments={isSuperAdmin || permissions.view_investments || permissions.confirm_investments}
            canViewInvestors={isSuperAdmin || permissions.view_investors}
            canManageDividends={isSuperAdmin || permissions.manage_dividends}
            sessionToken={session?.token ?? null}
            actorEmail={actorEmail}
            canManage={isSuperAdmin || permissions.confirm_investments || canAccessPayments}
            onRefresh={loadAll}
            onNotify={showToast}
          />
        )}

        {/* PRODUCTS & ADMIN SYNC */}
        {activeTab === 'products' && (isSuperAdmin || permissions.manage_products) && (
          <ProductsAdminPanel
            sessionToken={session?.token ?? null}
            syncTick={syncTick}
            onNotify={showToast}
          />
        )}

        {/* SÉCURITÉ & GESTION (accès Gestion, admin secondaire et gestionnaires) */}
        {activeTab === 'roles' && (isSuperAdmin || activeRole === 'admin_secondary') && (
          <RolesPanel
            sessionToken={session?.token ?? null}
            currentUser={session?.user ?? null}
            canManageRoles={isSuperAdmin || activeRole === 'admin_secondary'}
            canNominateAdmins={isSuperAdmin}
            syncTick={syncTick}
            onNavigate={navigateTab}
            onNotify={showToast}
          />
        )}

        {/* INVESTORS DIRECTORY */}
        {activeTab === 'investors' && (isSuperAdmin || permissions.view_investors) && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#EAE7DF] bg-white p-4">
              <label className="relative block">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                <input
                  type="search"
                  value={investorSearch}
                  onChange={(event) => setInvestorSearch(event.target.value)}
                  placeholder="Rechercher un compte investisseur (nom, e-mail, téléphone)…"
                  className="h-10 w-full rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] pl-9 pr-3 text-xs outline-none focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#D4AF37]/25"
                />
              </label>
            </div>

            <div className="overflow-hidden rounded-2xl border border-[#EAE7DF] bg-white shadow-[0_6px_22px_-18px_rgba(28,25,23,0.12)]">
              {filteredInvestors.length === 0 ? (
                <p className="px-6 py-12 text-center text-xs text-stone-500">
                  Aucun compte investisseur trouvé dans la base partagée.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left text-xs">
                    <thead className="border-b border-[#F0EDE6] bg-[#FCFCFB] text-[10.5px] uppercase tracking-[0.06em] text-stone-500">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Investisseur</th>
                        <th className="px-4 py-3 font-semibold">Contact</th>
                        <th className="px-4 py-3 font-semibold">Statut</th>
                        <th className="px-4 py-3 text-right font-semibold">Parts</th>
                        <th className="px-4 py-3 text-right font-semibold">Investi</th>
                        <th className="px-4 py-3 text-right font-semibold">Dividendes</th>
                        <th className="px-4 py-3 text-right font-semibold">Solde</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0EDE6]">
                      {filteredInvestors.map((investor) => {
                        const meta = getStatusMeta(investor.status)
                        return (
                          <tr key={investor.id} className="hover:bg-[#FCFCFB]">
                            <td className="px-4 py-3">
                              <p className="font-semibold text-[#1C1917]">{investor.fullName}</p>
                              <p className="font-mono text-[10.5px] text-stone-500">
                                {formatDateTime(investor.createdAt)}
                              </p>
                            </td>
                            <td className="px-4 py-3 text-stone-600">
                              {[investor.email, investor.phone].filter(Boolean).join(' · ') || '—'}
                            </td>
                            <td className="px-4 py-3">
                              <span className={`text-[11.5px] font-semibold ${meta.textClass}`}>
                                {meta.label}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-stone-700">
                              {investor.sharesCount}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#1C1917]">
                              {formatFcfa(investor.investedFcfa)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-emerald-700">
                              {formatFcfa(investor.dividendsFcfa)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[#8F6518]">
                              {formatFcfa(investor.balanceFcfa)}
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

        {/* DEDICATED GESTION & FINANCEMENT AUDIT JOURNAL (public.audit_logs — excludes global auth/account audits) */}
        {activeTab === 'logs' && (isSuperAdmin || permissions.view_investments || permissions.confirm_investments || canAccessPayments || activeRole === 'admin_secondary') && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#EAE7DF] bg-white p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#1C1917]">
                    Audit gestion &amp; financement
                  </h2>
                  <p className="mt-0.5 text-xs text-stone-500">
                    Périmètre dédié : lots, opérations financières, paiements liés aux lots, stocks,
                    trésorerie/dépenses et clôtures. Les connexions et comptes globaux sont réservés
                    à l’espace administrateur.
                  </p>
                </div>
                <span className="font-mono text-[10.5px] text-stone-500">
                  public.audit_logs · {auditSourceDb}
                </span>
              </div>

              <div className="em-no-scrollbar mt-3 flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {[
                  { id: 'all', label: 'Tout' },
                  { id: 'finance_operation', label: 'Opérations' },
                  { id: 'finance_lot', label: 'Lots' },
                  { id: 'finance_payment', label: 'Paiements fin.' },
                  { id: 'stock_movement', label: 'Stocks' },
                  { id: 'treasury_entry', label: 'Trésorerie' },
                  { id: 'payment', label: 'Paiements' },
                  { id: 'dividend', label: 'Dividendes' },
                  { id: 'investment', label: 'Investissements' },
                  { id: 'investor', label: 'Investisseurs' },
                  { id: 'order', label: 'Commandes' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLogFilter(item.id)}
                    className={`h-8 shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-semibold transition ${
                      logFilter === item.id
                        ? 'border-[#C89B2B] bg-[#FAF7EE] text-[#8F6518]'
                        : 'border-[#EAE7DF] bg-white text-stone-600 hover:bg-stone-50'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {auditPolicyError && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#EAE7DF] bg-white px-4 py-3 text-xs text-stone-700"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-600" />
                  <span>{auditPolicyError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void loadAll(true)}
                  disabled={isLoading}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[#EAE7DF] bg-white px-3 text-[11px] font-semibold text-[#8F6518] hover:border-[#C89B2B] hover:bg-[#FAF7EE] disabled:opacity-60"
                >
                  <RefreshCw size={12} className={isLoading ? 'animate-spin' : ''} />
                  Réessayer
                </button>
              </div>
            )}

            <div className="overflow-hidden rounded-2xl border border-[#EAE7DF] bg-white">
              {filteredLogs.length === 0 ? (
                <p className="px-6 py-12 text-center text-xs text-stone-500">
                  Aucune écriture de gestion ou de financement trouvée pour ce filtre.
                </p>
              ) : (
                <ul className="divide-y divide-[#F0EDE6]">
                  {filteredLogs.map((log) => (
                    <li key={log.id} className="space-y-1.5 px-4 py-3.5 sm:px-5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-xs font-semibold text-[#1C1917]">{log.summary}</p>
                        <span className="font-mono text-[10.5px] text-stone-500">
                          {log.entity_type} · {log.source}
                        </span>
                      </div>
                      <p className="font-mono text-[10.5px] text-stone-500">
                        {log.actor_email || 'Système'} ({log.actor_role || 'gestion'}) · {log.action} ·{' '}
                        {formatDateTime(log.created_at)}
                      </p>
                      {log.reason && (
                        <p className="text-[11px] text-stone-700">
                          <span className="font-semibold">Motif :</span> {log.reason}
                        </p>
                      )}
                      {(log.old_values || log.new_values) && (
                        <div className="grid grid-cols-1 gap-2 pt-1 font-mono text-[10px] sm:grid-cols-2">
                          {log.old_values && (
                            <pre className="overflow-x-auto rounded-lg border border-[#F0EDE6] bg-[#FCFCFB] p-2 text-stone-600">
                              {`Avant: ${JSON.stringify(log.old_values)}`}
                            </pre>
                          )}
                          {log.new_values && (
                            <pre className="overflow-x-auto rounded-lg border border-[#EAE7DF] bg-[#FCFCFB] p-2 text-[#5C4718]">
                              {`Après: ${JSON.stringify(log.new_values)}`}
                            </pre>
                          )}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Pure White Footer: bare ELECTRO-MEN logo & name only */}
      <footer className="mt-auto border-t border-[#EAE7DF] bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-center px-4 py-4 sm:px-6">
          <Logo bare />
        </div>
      </footer>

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
