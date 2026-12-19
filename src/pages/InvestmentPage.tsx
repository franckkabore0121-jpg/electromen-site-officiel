import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  FileText,
  Lock,
  LogOut,
  MessageSquare,
  MoveUpRight,
  RefreshCw,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react'
import {
  API_BASE_URL,
  OFFICIAL_CLAUSE_TEXT,
  OFFICIAL_CLAUSE_VERSION,
  OFFICIAL_RULES_META,
  WALLET_LIMITS,
  acceptOfficialClause,
  areInvestmentsAvailable,
  changeInvestorPassword,
  confirmPasswordReset,
  fetchClauseAcceptances,
  fetchInvestorWallet,
  fetchMessages,
  fetchShareSubscriptions,
  getOfficialRulesUrl,
  loginInvestor,
  logoutInvestor,
  registerInvestor,
  requestPasswordReset,
  sendMessage,
  submitFundRequest,
  subscribeShares,
  verifyPasswordResetOtp,
  type ClauseAcceptance,
  type FundRequestRecord,
  type InvestorMessage,
  type InvestorSession,
  type InvestorWallet,
  type OperationsState,
  type ShareSubscription,
} from '../lib/investorApi'
import type { InvestmentAxis, StorefrontPage } from '../types/publicSpaces'

interface InvestmentPageProps {
  axes: InvestmentAxis[]
  isLoading: boolean
  operations?: OperationsState | null
  isOperationsLoading?: boolean
  session: InvestorSession | null
  onSessionChange: (session: InvestorSession | null) => void
  onRefreshOperations?: () => void
  onNavigate: (page: StorefrontPage) => void
}

type AuthMode = 'login' | 'register' | 'forgot_password'
type PortalTab = 'operations' | 'dashboard' | 'activities' | 'messages'

function formatFcfa(amount: number): string {
  return `${Math.round(amount).toLocaleString('fr-FR')} FCFA`
}

function getOfferBadge(status: 'open' | 'closed' | 'suspended') {
  if (status === 'closed') {
    return { label: 'Clôturé', className: 'border-slate-300 bg-slate-100 text-slate-700' }
  }
  if (status === 'suspended') {
    return { label: 'Suspendue', className: 'border-amber-200 bg-amber-50 text-amber-800' }
  }
  return { label: 'Ouvert', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' }
}

function getFundStatusBadge(status: string) {
  const s = status.toLowerCase()
  if (s.includes('confirm') || s.includes('approv') || s.includes('valid')) {
    return { label: 'Confirmé', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' }
  }
  if (s.includes('refus') || s.includes('reject') || s.includes('cancel')) {
    return { label: 'Refusé', className: 'border-rose-200 bg-rose-50 text-rose-700' }
  }
  if (s.includes('process') || s.includes('traitement') || s.includes('cours')) {
    return { label: 'En cours de traitement', className: 'border-[#E6BE53]/70 bg-[#FFF6D6] text-[#8F6518]' }
  }
  return { label: 'En attente', className: 'border-amber-200 bg-amber-50 text-amber-800' }
}

function getSubscriptionBadge(status: string) {
  const s = status.toLowerCase()
  if (s.includes('attribu') || s.includes('confirm') || s.includes('active') || s.includes('paid')) {
    return { label: 'Parts attribuées', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' }
  }
  if (s.includes('refus') || s.includes('reject') || s.includes('cancel')) {
    return { label: 'Refusée', className: 'border-rose-200 bg-rose-50 text-rose-700' }
  }
  return { label: 'En attente de paiement', className: 'border-amber-200 bg-amber-50 text-amber-800' }
}

export default function InvestmentPage({
  axes,
  isLoading,
  operations,
  isOperationsLoading = false,
  session,
  onSessionChange,
  onRefreshOperations,
  onNavigate,
}: InvestmentPageProps) {
  const [authMode, setAuthMode] = useState<AuthMode>('login')
  const [activeTab, setActiveTab] = useState<PortalTab>('operations')
  const [sectorFilter, setSectorFilter] = useState<string>('Tous')
  const [showWalletModal, setShowWalletModal] = useState(false)

  const [wallet, setWallet] = useState<InvestorWallet | null>(null)
  const [subscriptions, setSubscriptions] = useState<ShareSubscription[]>([])
  const [acceptances, setAcceptances] = useState<ClauseAcceptance[]>([])
  const [fundRequests, setFundRequests] = useState<FundRequestRecord[]>([])
  const [messages, setMessages] = useState<InvestorMessage[]>([])
  const [isDataLoading, setIsDataLoading] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  // Auth states (resetToken strictly held in React memory only)
  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [regName, setRegName] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regPhone, setRegPhone] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [forgotStep, setForgotStep] = useState<1 | 2 | 3>(1)
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotOtp, setForgotOtp] = useState('')
  const [resetToken, setResetToken] = useState<string | null>(null)
  const [forgotNewPassword, setForgotNewPassword] = useState('')

  // Operations / subscription states
  const [clauseChecked, setClauseChecked] = useState(false)
  const [selectedOfferId, setSelectedOfferId] = useState<string>('')
  const [sharesCount, setSharesCount] = useState('1')
  const [paymentMethod, setPaymentMethod] = useState<'wallet' | 'mobile_money'>('wallet')
  const [paymentReference, setPaymentReference] = useState('')

  // Wallet modal states
  const [fundType, setFundType] = useState<'deposit' | 'withdrawal'>('deposit')
  const [fundAmount, setFundAmount] = useState('')
  const [fundChannel, setFundChannel] = useState('Orange Money')
  const [fundRef, setFundRef] = useState('')
  const [fundNote, setFundNote] = useState('')

  // Password change & messages
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [msgKind, setMsgKind] = useState<'message' | 'custom_order'>('message')
  const [msgSubject, setMsgSubject] = useState('')
  const [msgContent, setMsgContent] = useState('')

  const available = areInvestmentsAvailable(operations ?? null)
  const rulesUrl = operations?.rulesUrl ?? getOfficialRulesUrl()
  const baseSharePrice =
    operations?.sharePriceFcfa ?? wallet?.sharePriceFcfa ?? OFFICIAL_RULES_META.baseSharePriceFcfa

  const hasActiveInvestment =
    subscriptions.length > 0 || (wallet?.investedFcfa ?? 0) > 0 || (wallet?.sharesCount ?? 0) > 0
  const hasAcceptedClause = acceptances.some(
    (entry) => entry.clauseVersion === OFFICIAL_CLAUSE_VERSION,
  )

  const offers = useMemo(() => operations?.offers ?? [], [operations])
  const sectors = useMemo(
    () => ['Tous', ...Array.from(new Set(offers.map((o) => o.sector).filter(Boolean)))],
    [offers],
  )
  const filteredOffers = useMemo(() => {
    const base = sectorFilter === 'Tous' ? offers : offers.filter((o) => o.sector === sectorFilter)
    return base
  }, [offers, sectorFilter])

  const loadAccount = useCallback(async () => {
    if (!session) return
    setIsDataLoading(true)
    const [w, s, c, m] = await Promise.allSettled([
      fetchInvestorWallet(),
      fetchShareSubscriptions(),
      fetchClauseAcceptances(),
      fetchMessages(),
    ])
    if (w.status === 'fulfilled') setWallet(w.value)
    if (s.status === 'fulfilled') setSubscriptions(s.value)
    if (c.status === 'fulfilled') setAcceptances(c.value)
    if (m.status === 'fulfilled') setMessages(m.value)
    setIsDataLoading(false)
  }, [session])

  useEffect(() => {
    if (session) {
      void loadAccount()
    } else {
      setWallet(null)
      setSubscriptions([])
      setAcceptances([])
      setFundRequests([])
      setMessages([])
      if (activeTab === 'dashboard') setActiveTab('operations')
    }
  }, [session, loadAccount, activeTab])

  const runAction = async (fn: () => Promise<string | void>) => {
    setFeedback(null)
    setIsSubmitting(true)
    try {
      const msg = await fn()
      if (msg) setFeedback({ kind: 'ok', text: msg })
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Action impossible.',
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleFundSubmit = (e: FormEvent) => {
    e.preventDefault()
    const amount = Number(fundAmount)
    if (!Number.isFinite(amount) || amount < WALLET_LIMITS.minAmountFcfa) {
      setFeedback({
        kind: 'err',
        text: `Le montant minimum est de ${formatFcfa(WALLET_LIMITS.minAmountFcfa)}.`,
      })
      return
    }
    if (amount > WALLET_LIMITS.maxTransactionFcfa) {
      setFeedback({
        kind: 'err',
        text: `Le montant maximum par opération est de ${formatFcfa(WALLET_LIMITS.maxTransactionFcfa)}.`,
      })
      return
    }
    if (
      fundType === 'deposit' &&
      (wallet?.balanceFcfa ?? 0) + amount > WALLET_LIMITS.maxWalletBalanceFcfa
    ) {
      setFeedback({
        kind: 'err',
        text: `Ce dépôt dépasserait le plafond du portefeuille (${formatFcfa(WALLET_LIMITS.maxWalletBalanceFcfa)}).`,
      })
      return
    }
    void runAction(async () => {
      const rec = await submitFundRequest({
        type: fundType,
        amountFcfa: Math.round(amount),
        channel: fundChannel,
        reference: fundRef,
        note: fundNote || undefined,
      })
      setFundRequests((prev) => [rec, ...prev])
      setFundAmount('')
      setFundRef('')
      setFundNote('')
      setShowWalletModal(false)
      void loadAccount()
      return `Demande de ${fundType === 'deposit' ? 'dépôt' : 'retrait'} transmise.`
    })
  }

  const visibleTabs: Array<{ id: PortalTab; label: string }> = [
    { id: 'operations', label: 'Opérations' },
    ...(hasActiveInvestment ? ([{ id: 'dashboard', label: 'Tableau de bord' }] as const) : []),
    { id: 'activities', label: 'Activités' },
    { id: 'messages', label: 'Messages' },
  ]

  return (
    <main className="mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-6 sm:pt-14 lg:px-8">
      <button
        type="button"
        onClick={() => onNavigate('accueil')}
        className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition-colors hover:text-[#8F671E]"
      >
        <ArrowLeft size={16} />
        Retour à l’accueil
      </button>

      <section className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6DEC8] pb-6">
        <div>
          <p className="mb-2 font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[#8F671E]">
            ELECTRO-MEN / Espaces
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Investissement
          </h1>
        </div>
        <a
          href={rulesUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#D4AF37] bg-[#FAF8F3] px-4 text-xs font-semibold text-[#8F671E] transition hover:bg-[#0B0D10] hover:text-[#E5C168]"
        >
          <FileText size={15} />
          {OFFICIAL_RULES_META.filename} ({OFFICIAL_RULES_META.pages} p., {OFFICIAL_RULES_META.sizeLabel})
          <ExternalLink size={13} />
        </a>
      </section>

      <section className="mt-8 rounded-2xl border border-[#E6DEC8] bg-[#FAF8F3] p-5 sm:p-7" aria-label="Espace investisseur">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECE6D6] pb-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                available
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
            >
              <span className={`size-1.5 rounded-full ${available ? 'bg-emerald-600' : 'bg-amber-600'}`} />
              {available ? 'Ouvert' : 'En veille'}
            </span>
            <span className="font-mono text-xs text-slate-600">
              API : {API_BASE_URL}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {onRefreshOperations && (
              <button
                type="button"
                onClick={onRefreshOperations}
                aria-label="Actualiser"
                className="inline-flex size-9 items-center justify-center rounded-lg border border-[#E6DEC8] bg-[#ffffff] text-slate-800 hover:border-[#D4AF37]"
              >
                <RefreshCw size={14} className={isOperationsLoading ? 'animate-spin' : ''} />
              </button>
            )}
            {session && (
              <button
                type="button"
                onClick={() => {
                  void runAction(async () => {
                    await logoutInvestor()
                    onSessionChange(null)
                    return 'Déconnecté.'
                  })
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0B0D10] px-3 text-xs font-semibold text-[#E5C168]"
              >
                <LogOut size={13} />
                Déconnexion
              </button>
            )}
          </div>
        </div>

        {feedback && (
          <div
            role={feedback.kind === 'err' ? 'alert' : 'status'}
            className={`mt-4 rounded-lg border px-4 py-2.5 text-sm ${
              feedback.kind === 'ok'
                ? 'border-[#D4AF37] bg-[#ffffff] text-slate-900'
                : 'border-rose-300 bg-rose-50 text-rose-700'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {!session ? (
          <div className="mt-5 rounded-xl border border-[#E6DEC8] bg-[#ffffff] p-5">
            <div className="mb-4 flex flex-wrap gap-2">
              {(
                [
                  ['login', 'Connexion'],
                  ['register', 'Inscription'],
                  ['forgot_password', 'Mot de passe oublié'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setAuthMode(id)
                    setFeedback(null)
                  }}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    authMode === id
                      ? 'border-[#D4AF37] bg-[#0B0D10] text-[#E5C168]'
                      : 'border-[#ECE6D6] bg-[#FAF8F3] text-slate-700 hover:border-[#D4AF37]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {authMode === 'login' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void runAction(async () => {
                    const s = await loginInvestor({ email: loginEmail, password: loginPassword })
                    onSessionChange(s)
                    setLoginPassword('')
                    return 'Connexion réussie.'
                  })
                }}
                className="grid max-w-md gap-3"
              >
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="Adresse email"
                  className="h-10 rounded-lg border border-[#E6DEC8] px-3 text-sm"
                />
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Mot de passe"
                  className="h-10 rounded-lg border border-[#E6DEC8] px-3 text-sm"
                />
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-10 rounded-lg bg-[#D4AF37] px-4 text-sm font-semibold text-[#0B0D10] disabled:opacity-60"
                >
                  {isSubmitting ? 'Connexion…' : 'Se connecter'}
                </button>
              </form>
            )}

            {authMode === 'register' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void runAction(async () => {
                    const s = await registerInvestor({
                      fullName: regName,
                      email: regEmail,
                      phone: regPhone || undefined,
                      password: regPassword,
                    })
                    onSessionChange(s)
                    setRegPassword('')
                    return 'Compte investisseur créé.'
                  })
                }}
                className="grid max-w-lg gap-3 sm:grid-cols-2"
              >
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Nom complet"
                  className="h-10 rounded-lg border border-[#E6DEC8] px-3 text-sm sm:col-span-2"
                />
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="Adresse email"
                  className="h-10 rounded-lg border border-[#E6DEC8] px-3 text-sm"
                />
                <input
                  type="tel"
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  placeholder="Téléphone"
                  className="h-10 rounded-lg border border-[#E6DEC8] px-3 text-sm"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Mot de passe (8 caractères min.)"
                  className="h-10 rounded-lg border border-[#E6DEC8] px-3 text-sm sm:col-span-2"
                />
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-10 rounded-lg bg-[#D4AF37] px-4 text-sm font-semibold text-[#0B0D10] disabled:opacity-60 sm:col-span-2"
                >
                  {isSubmitting ? 'Création…' : 'Créer un compte'}
                </button>
              </form>
            )}

            {authMode === 'forgot_password' && (
              <div className="max-w-md space-y-3">
                <p className="font-mono text-xs text-[#8F671E]">
                  Réinitialisation OTP · Étape {forgotStep} / 3
                </p>
                {forgotStep === 1 && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      void runAction(async () => {
                        const msg = await requestPasswordReset(forgotEmail)
                        setForgotStep(2)
                        return msg
                      })
                    }}
                    className="grid gap-3"
                  >
                    <input
                      type="email"
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="Email du compte"
                      className="h-10 rounded-lg border border-[#E6DEC8] px-3 text-sm"
                    />
                    <button type="submit" disabled={isSubmitting} className="h-10 rounded-lg bg-[#0B0D10] px-4 text-sm font-semibold text-[#E5C168]">
                      Envoyer le code à 6 chiffres
                    </button>
                  </form>
                )}
                {forgotStep === 2 && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      void runAction(async () => {
                        const res = await verifyPasswordResetOtp({
                          email: forgotEmail,
                          otp: forgotOtp,
                        })
                        setResetToken(res.resetToken)
                        setForgotStep(3)
                        return res.message
                      })
                    }}
                    className="grid gap-3"
                  >
                    <input
                      type="text"
                      required
                      pattern="[0-9]{6}"
                      maxLength={6}
                      inputMode="numeric"
                      value={forgotOtp}
                      onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Code OTP à 6 chiffres"
                      className="h-10 rounded-lg border border-[#E6DEC8] px-3 font-mono text-sm tracking-widest"
                    />
                    <button type="submit" disabled={isSubmitting || forgotOtp.length !== 6} className="h-10 rounded-lg bg-[#0B0D10] px-4 text-sm font-semibold text-[#E5C168] disabled:opacity-50">
                      Vérifier le code
                    </button>
                  </form>
                )}
                {forgotStep === 3 && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      void runAction(async () => {
                        const msg = await confirmPasswordReset({
                          email: forgotEmail,
                          otp: forgotOtp,
                          resetToken,
                          newPassword: forgotNewPassword,
                        })
                        setResetToken(null)
                        setForgotOtp('')
                        setForgotNewPassword('')
                        setForgotStep(1)
                        setAuthMode('login')
                        return msg
                      })
                    }}
                    className="grid gap-3"
                  >
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={forgotNewPassword}
                      onChange={(e) => setForgotNewPassword(e.target.value)}
                      placeholder="Nouveau mot de passe (8 car. min.)"
                      className="h-10 rounded-lg border border-[#E6DEC8] px-3 text-sm"
                    />
                    <button type="submit" disabled={isSubmitting} className="h-10 rounded-lg bg-[#D4AF37] px-4 text-sm font-semibold text-[#0B0D10]">
                      Confirmer le nouveau mot de passe
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {/* 4 Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-[#ECE6D6] pb-3" role="tablist">
              {visibleTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => {
                    setActiveTab(tab.id)
                    setFeedback(null)
                  }}
                  className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${
                    activeTab === tab.id
                      ? 'border-[#D4AF37] bg-[#0B0D10] text-[#E5C168]'
                      : 'border-[#E6DEC8] bg-[#ffffff] text-slate-700 hover:border-[#D4AF37]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowWalletModal(true)}
                className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37] bg-[#ffffff] px-3.5 py-2 text-xs font-semibold text-[#8F671E] hover:bg-[#0B0D10] hover:text-[#E5C168]"
              >
                <Wallet size={14} />
                Portefeuille
              </button>
            </div>

            {/* Tab 1: Operations */}
            {activeTab === 'operations' && (
              <div className="space-y-5">
                {sectors.length > 1 && (
                  <div className="flex flex-wrap gap-2">
                    {sectors.map((sector) => (
                      <button
                        key={sector}
                        type="button"
                        onClick={() => setSectorFilter(sector)}
                        className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                          sectorFilter === sector
                            ? 'border-[#D4AF37] bg-[#0B0D10] text-[#E5C168]'
                            : 'border-[#E6DEC8] bg-[#ffffff] text-slate-700'
                        }`}
                      >
                        {sector}
                      </button>
                    ))}
                  </div>
                )}

                {filteredOffers.length > 0 && (
                  <div className="grid gap-3 md:grid-cols-2">
                    {filteredOffers.map((offer) => {
                      const badge = getOfferBadge(offer.status)
                      return (
                        <article key={offer.id} className="rounded-xl border border-[#E6DEC8] bg-[#ffffff] p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#8F671E]">
                                {offer.sector}
                              </p>
                              <h3 className="text-base font-bold text-slate-900">{offer.title}</h3>
                            </div>
                            <span className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${badge.className}`}>
                              {badge.label}
                            </span>
                          </div>
                          {offer.description && (
                            <p className="mt-2 text-xs text-slate-600">{offer.description}</p>
                          )}
                          <div className="mt-3 flex items-center justify-between border-t border-[#ECE6D6] pt-3">
                            <span className="font-mono text-xs font-bold text-slate-900">
                              {formatFcfa(offer.sharePriceFcfa)} / part
                            </span>
                            {offer.status === 'open' && (
                              <button
                                type="button"
                                onClick={() => setSelectedOfferId(offer.id)}
                                className="rounded-md bg-[#0B0D10] px-2.5 py-1 text-[11px] font-semibold text-[#E5C168]"
                              >
                                Sélectionner
                              </button>
                            )}
                          </div>
                        </article>
                      )
                    })}
                  </div>
                )}

                {/* Clause Lock */}
                <div className="rounded-xl border border-[#D4AF37]/50 bg-[#ffffff] p-5">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Lock size={16} className="text-[#8F671E]" />
                    Clause officielle &amp; signature ({OFFICIAL_CLAUSE_VERSION})
                  </div>
                  <p className="mt-2 whitespace-pre-line rounded-lg border border-[#ECE6D6] bg-[#FAF8F3] p-3 text-xs leading-6 text-slate-700">
                    {OFFICIAL_CLAUSE_TEXT}
                  </p>
                  {!hasAcceptedClause ? (
                    <div className="mt-3 space-y-3">
                      <label className="flex items-start gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={clauseChecked}
                          onChange={(e) => setClauseChecked(e.target.checked)}
                          className="mt-0.5 accent-[#D4AF37]"
                        />
                        <span>Je confirme accepter la clause officielle et son empreinte SHA-256 (`clauseDigest`).</span>
                      </label>
                      <button
                        type="button"
                        disabled={!clauseChecked || isSubmitting}
                        onClick={() => {
                          void runAction(async () => {
                            const acc = await acceptOfficialClause()
                            setAcceptances((prev) => [acc, ...prev])
                            setClauseChecked(false)
                            return 'Clause officielle acceptée.'
                          })
                        }}
                        className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#D4AF37] px-4 text-xs font-bold text-[#0B0D10] disabled:opacity-50"
                      >
                        <ShieldCheck size={15} />
                        Signer et déverrouiller la souscription
                      </button>
                    </div>
                  ) : (
                    <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 size={15} />
                      Clause officielle validée (empreinte enregistrée).
                    </p>
                  )}
                </div>

                {/* Share subscription form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    void runAction(async () => {
                      const created = await subscribeShares({
                        offerId: selectedOfferId || undefined,
                        shares: Math.max(1, Math.trunc(Number(sharesCount) || 1)),
                        unitPriceFcfa: baseSharePrice,
                        paymentMethod,
                        paymentReference: paymentReference || undefined,
                      })
                      setSubscriptions((prev) => [created, ...prev])
                      setPaymentReference('')
                      void loadAccount()
                      return `Souscription enregistrée (${created.shares} part(s)).`
                    })
                  }}
                  className="grid max-w-xl gap-3 rounded-xl border border-[#E6DEC8] bg-[#ffffff] p-5"
                >
                  <h3 className="text-sm font-bold text-slate-900">Souscrire des parts</h3>
                  <input
                    type="number"
                    min={1}
                    required
                    value={sharesCount}
                    onChange={(e) => setSharesCount(e.target.value)}
                    placeholder="Nombre de parts"
                    className="h-10 rounded-lg border border-[#E6DEC8] px-3 font-mono text-sm"
                  />
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as 'wallet' | 'mobile_money')}
                    className="h-10 rounded-lg border border-[#E6DEC8] px-3 text-sm"
                  >
                    <option value="wallet">Solde portefeuille serveur</option>
                    <option value="mobile_money">Mobile Money (référence requise)</option>
                  </select>
                  {paymentMethod === 'mobile_money' && (
                    <input
                      type="text"
                      required
                      value={paymentReference}
                      onChange={(e) => setPaymentReference(e.target.value)}
                      placeholder="Référence de paiement"
                      className="h-10 rounded-lg border border-[#E6DEC8] px-3 font-mono text-sm"
                    />
                  )}
                  <p className="text-xs text-slate-600">
                    Total : <strong>{formatFcfa((Number(sharesCount) || 0) * baseSharePrice)}</strong>
                  </p>
                  <button
                    type="submit"
                    disabled={isSubmitting || !available || !hasAcceptedClause}
                    className="h-10 rounded-lg bg-[#D4AF37] px-4 text-sm font-bold text-[#0B0D10] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {!hasAcceptedClause
                      ? 'Acceptez d’abord la clause officielle'
                      : !available
                        ? 'Souscriptions en veille'
                        : 'Valider et payer les parts'}
                  </button>
                </form>
              </div>
            )}

            {/* Tab 2: Dashboard (hidden if no active investment) */}
            {activeTab === 'dashboard' && hasActiveInvestment && (
              <div className="space-y-5">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-[#E6DEC8] bg-[#ffffff] p-4">
                    <p className="text-[11px] font-semibold uppercase text-slate-500">Solde disponible</p>
                    <p className="mt-1 font-mono text-xl font-bold text-slate-900">
                      {wallet ? formatFcfa(wallet.availableFcfa) : '—'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E6DEC8] bg-[#ffffff] p-4">
                    <p className="text-[11px] font-semibold uppercase text-slate-500">Capital investi</p>
                    <p className="mt-1 font-mono text-xl font-bold text-slate-900">
                      {wallet ? formatFcfa(wallet.investedFcfa) : '—'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E6DEC8] bg-[#ffffff] p-4">
                    <p className="text-[11px] font-semibold uppercase text-slate-500">Parts détenues</p>
                    <p className="mt-1 font-mono text-xl font-bold text-slate-900">
                      {wallet ? wallet.sharesCount : '—'}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-[#E6DEC8] bg-[#ffffff] p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">Historique des souscriptions</h3>
                    <button
                      type="button"
                      onClick={() => void loadAccount()}
                      className="text-xs font-semibold text-[#8F671E]"
                    >
                      {isDataLoading ? 'Actualisation…' : 'Actualiser'}
                    </button>
                  </div>
                  <ul className="space-y-2 text-xs">
                    {subscriptions.map((sub) => {
                      const badge = getSubscriptionBadge(sub.status)
                      return (
                        <li
                          key={sub.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#ECE6D6] bg-[#FAF8F3] px-3 py-2"
                        >
                          <span>
                            <strong>{sub.shares} part(s)</strong> · {formatFcfa(sub.totalFcfa)}
                          </span>
                          <span className={`rounded border px-2 py-0.5 font-semibold ${badge.className}`}>
                            {badge.label}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    void runAction(async () => {
                      await changeInvestorPassword({ currentPassword, newPassword })
                      setCurrentPassword('')
                      setNewPassword('')
                      return 'Mot de passe mis à jour.'
                    })
                  }}
                  className="grid max-w-md gap-3 rounded-xl border border-[#E6DEC8] bg-[#ffffff] p-5"
                >
                  <h3 className="text-sm font-bold text-slate-900">Changer le mot de passe</h3>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Mot de passe actuel"
                    className="h-10 rounded-lg border border-[#E6DEC8] px-3 text-sm"
                  />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Nouveau mot de passe (8 car. min.)"
                    className="h-10 rounded-lg border border-[#E6DEC8] px-3 text-sm"
                  />
                  <button type="submit" disabled={isSubmitting} className="h-10 rounded-lg bg-[#0B0D10] px-4 text-xs font-semibold text-[#E5C168]">
                    Mettre à jour
                  </button>
                </form>
              </div>
            )}

            {/* Tab 3: Activities */}
            {activeTab === 'activities' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/45 bg-[#ffffff] p-4">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{OFFICIAL_RULES_META.filename}</p>
                    <p className="text-xs text-slate-600">
                      {OFFICIAL_RULES_META.pages} pages · {OFFICIAL_RULES_META.sizeLabel} · Règles officielles
                    </p>
                  </div>
                  <a
                    href={rulesUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0B0D10] px-3.5 text-xs font-semibold text-[#E5C168]"
                  >
                    Consulter le PDF
                    <ExternalLink size={13} />
                  </a>
                </div>

                {(operations?.activities ?? []).length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#E6DEC8] bg-[#ffffff] px-6 py-10 text-center text-sm text-slate-500">
                    Aucune activité publiée pour le moment.
                  </p>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {operations?.activities.map((activity) => (
                      <article key={activity.id} className="overflow-hidden rounded-xl border border-[#E6DEC8] bg-[#ffffff]">
                        <div className="aspect-video w-full overflow-hidden bg-[#0B0D10]">
                          {activity.imageUrl ? (
                            <img
                              src={activity.imageUrl}
                              alt={activity.title}
                              referrerPolicy="no-referrer"
                              className="size-full object-cover"
                            />
                          ) : (
                            <div className="flex size-full items-center justify-center font-mono text-xs uppercase tracking-widest text-[#E5C168]">
                              ELECTRO-MEN
                            </div>
                          )}
                        </div>
                        <div className="p-4">
                          <h3 className="text-sm font-bold text-slate-900">{activity.title}</h3>
                          {activity.summary && (
                            <p className="mt-1 text-xs text-slate-600">{activity.summary}</p>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Tab 4: Messages & Custom Orders */}
            {activeTab === 'messages' && (
              <div className="grid gap-5 md:grid-cols-2">
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    void runAction(async () => {
                      const sent = await sendMessage({
                        subject: msgSubject,
                        content: msgContent,
                        kind: msgKind,
                      })
                      setMessages((prev) => [sent, ...prev])
                      setMsgSubject('')
                      setMsgContent('')
                      return 'Message envoyé.'
                    })
                  }}
                  className="space-y-3 rounded-xl border border-[#E6DEC8] bg-[#ffffff] p-5"
                >
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <MessageSquare size={16} className="text-[#8F671E]" />
                    Messages &amp; commande sur mesure
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setMsgKind('message')}
                      className={`h-9 rounded-lg border text-xs font-semibold ${
                        msgKind === 'message'
                          ? 'border-[#D4AF37] bg-[#0B0D10] text-[#E5C168]'
                          : 'border-[#ECE6D6] bg-[#FAF8F3] text-slate-700'
                      }`}
                    >
                      Message
                    </button>
                    <button
                      type="button"
                      onClick={() => setMsgKind('custom_order')}
                      className={`h-9 rounded-lg border text-xs font-semibold ${
                        msgKind === 'custom_order'
                          ? 'border-[#D4AF37] bg-[#0B0D10] text-[#E5C168]'
                          : 'border-[#ECE6D6] bg-[#FAF8F3] text-slate-700'
                      }`}
                    >
                      Commande sur mesure
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={msgSubject}
                    onChange={(e) => setMsgSubject(e.target.value)}
                    placeholder="Objet"
                    className="h-10 w-full rounded-lg border border-[#E6DEC8] px-3 text-sm"
                  />
                  <textarea
                    rows={3}
                    required
                    value={msgContent}
                    onChange={(e) => setMsgContent(e.target.value)}
                    placeholder="Décrivez votre besoin ou référence sur mesure…"
                    className="w-full rounded-lg border border-[#E6DEC8] p-3 text-sm"
                  />
                  <button type="submit" disabled={isSubmitting} className="h-10 w-full rounded-lg bg-[#D4AF37] text-xs font-bold text-[#0B0D10]">
                    Envoyer
                  </button>
                </form>

                <div className="space-y-2 rounded-xl border border-[#E6DEC8] bg-[#ffffff] p-5">
                  <h3 className="text-sm font-bold text-slate-900">Historique des échanges</h3>
                  {messages.length === 0 ? (
                    <p className="text-xs text-slate-500">Aucun message pour le moment.</p>
                  ) : (
                    messages.map((m) => (
                      <div key={m.id} className="rounded-lg border border-[#ECE6D6] bg-[#FAF8F3] p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">{m.subject}</span>
                          <span className="font-mono text-[10px] uppercase text-[#8F671E]">
                            {m.kind === 'custom_order' ? 'Sur mesure' : 'Message'}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-600">{m.content}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* WalletModal (500 / 5M / 50M limits) */}
      {showWalletModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Portefeuille investisseur"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setShowWalletModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#D4AF37]/60 bg-[#ffffff] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#ECE6D6] pb-3">
              <h2 className="text-lg font-bold text-slate-900">Portefeuille</h2>
              <button
                type="button"
                onClick={() => setShowWalletModal(false)}
                aria-label="Fermer le portefeuille"
                className="inline-flex size-8 items-center justify-center rounded-lg border border-[#ECE6D6]"
              >
                <X size={16} />
              </button>
            </div>
            <p className="mt-3 rounded-lg border border-[#ECE6D6] bg-[#FAF8F3] p-2.5 text-[11px] text-slate-700">
              Limites : min <strong>500 FCFA</strong> · max opération{' '}
              <strong>5 000 000 FCFA</strong> · plafond portefeuille{' '}
              <strong>50 000 000 FCFA</strong>.
            </p>
            <form onSubmit={handleFundSubmit} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {(['deposit', 'withdrawal'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setFundType(t)}
                    className={`h-9 rounded-lg border text-xs font-semibold ${
                      fundType === t
                        ? 'border-[#D4AF37] bg-[#0B0D10] text-[#E5C168]'
                        : 'border-[#ECE6D6] bg-[#FAF8F3] text-slate-700'
                    }`}
                  >
                    {t === 'deposit' ? 'Dépôt' : 'Retrait'}
                  </button>
                ))}
              </div>
              <input
                type="number"
                required
                min={WALLET_LIMITS.minAmountFcfa}
                max={WALLET_LIMITS.maxTransactionFcfa}
                value={fundAmount}
                onChange={(e) => setFundAmount(e.target.value)}
                placeholder="Montant (500 à 5 000 000 FCFA)"
                className="h-10 w-full rounded-lg border border-[#E6DEC8] px-3 font-mono text-sm"
              />
              <select
                value={fundChannel}
                onChange={(e) => setFundChannel(e.target.value)}
                className="h-10 w-full rounded-lg border border-[#E6DEC8] px-3 text-sm"
              >
                <option value="Orange Money">Orange Money</option>
                <option value="Moov Money">Moov Money</option>
                <option value="Wave">Wave</option>
                <option value="Virement bancaire">Virement bancaire</option>
              </select>
              <input
                type="text"
                required
                value={fundRef}
                onChange={(e) => setFundRef(e.target.value)}
                placeholder="Référence de transaction"
                className="h-10 w-full rounded-lg border border-[#E6DEC8] px-3 font-mono text-sm"
              />
              <input
                type="text"
                value={fundNote}
                onChange={(e) => setFundNote(e.target.value)}
                placeholder="Note (optionnel)"
                className="h-10 w-full rounded-lg border border-[#E6DEC8] px-3 text-sm"
              />
              <button
                type="submit"
                disabled={isSubmitting}
                className="h-10 w-full rounded-lg bg-[#D4AF37] text-sm font-bold text-[#0B0D10]"
              >
                Soumettre la demande
              </button>
            </form>

            {fundRequests.length > 0 && (
              <ul className="mt-4 space-y-1.5 border-t border-[#ECE6D6] pt-3 text-xs">
                {fundRequests.map((req) => {
                  const badge = getFundStatusBadge(req.status)
                  return (
                    <li key={req.id} className="flex items-center justify-between gap-2">
                      <span>{req.type === 'deposit' ? 'Dépôt' : 'Retrait'} · {formatFcfa(req.amountFcfa)}</span>
                      <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${badge.className}`}>
                        {badge.label}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Existing Axes section preserved verbatim */}
      <section className="mt-10" aria-labelledby="investment-axes-title">
        <div className="mb-5">
          <h2 id="investment-axes-title" className="text-xl font-semibold text-slate-900">
            Axes de développement
          </h2>
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-3">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} aria-hidden="true" className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
            ))}
          </div>
        ) : axes.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-500">
            Aucun axe n’est disponible pour le moment.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {axes.map((axis, index) => (
              <article
                key={axis.id}
                className="flex min-h-60 flex-col rounded-xl border border-[#E6DEC8] bg-white p-5 transition-[border-color,box-shadow] duration-200 hover:border-[#F2CB57] hover:shadow-md hover:shadow-[#8F6518]/[0.08] sm:p-6"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#8F6518]">
                    0{index + 1}
                  </span>
                  <MoveUpRight size={17} className="text-stone-400" />
                </div>
                <h3 className="mt-6 text-lg font-semibold tracking-tight text-[#1A1A1A]">{axis.title}</h3>
                <p className="mt-2 line-clamp-3 flex-1 text-sm leading-6 text-stone-600">{axis.description}</p>
                <div className="mt-6 inline-flex items-center gap-2 border-t border-[#E6DEC8]/60 pt-4 text-xs font-medium text-stone-600">
                  <CheckCircle2 size={15} className="text-[#C8962E]" />
                  {axis.signal}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <button
        type="button"
        onClick={() => onNavigate('boutiques')}
        className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 transition-colors hover:text-[#8F671E]"
      >
        Explorer les boutiques
        <ArrowUpRight size={16} />
      </button>
    </main>
  )
}
