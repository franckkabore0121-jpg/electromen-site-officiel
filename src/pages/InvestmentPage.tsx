import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  FileText,
  LogOut,
  MoveUpRight,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import {
  API_BASE_URL,
  OFFICIAL_CLAUSE_TEXT,
  OFFICIAL_CLAUSE_VERSION,
  OFFICIAL_RULES_META,
  acceptOfficialClause,
  changeInvestorPassword,
  confirmPasswordReset,
  fetchClauseAcceptances,
  fetchInvestorWallet,
  fetchShareSubscriptions,
  getOfficialRulesUrl,
  loginInvestor,
  logoutInvestor,
  lookupInvestorStatus,
  registerInvestor,
  requestPasswordReset,
  submitFundRequest,
  subscribeShares,
  verifyPasswordResetOtp,
  type ClauseAcceptance,
  type FundRequestRecord,
  type InvestorSession,
  type InvestorStatusLookup,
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
  onRefreshOperations?: () => void
  onNavigate: (page: StorefrontPage) => void
}

type GuestTab = 'login' | 'register' | 'reset' | 'status'
type AccountTab = 'subscribe' | 'funds' | 'clause' | 'subscriptions' | 'security'

function formatFcfa(amount: number): string {
  return `${Math.round(amount).toLocaleString('fr-FR')} FCFA`
}

export default function InvestmentPage({
  axes,
  isLoading,
  operations,
  isOperationsLoading = false,
  onRefreshOperations,
  onNavigate,
}: InvestmentPageProps) {
  const [guestTab, setGuestTab] = useState<GuestTab>('login')
  const [accountTab, setAccountTab] = useState<AccountTab>('subscribe')
  const [session, setSession] = useState<InvestorSession | null>(null)
  const [wallet, setWallet] = useState<InvestorWallet | null>(null)
  const [subscriptions, setSubscriptions] = useState<ShareSubscription[]>([])
  const [acceptances, setAcceptances] = useState<ClauseAcceptance[]>([])
  const [fundRequests, setFundRequests] = useState<FundRequestRecord[]>([])
  const [isAccountLoading, setIsAccountLoading] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [regName, setRegName] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regPhone, setRegPhone] = useState('')
  const [regPassword, setRegPassword] = useState('')

  const [resetStep, setResetStep] = useState<1 | 2 | 3>(1)
  const [resetEmail, setResetEmail] = useState('')
  const [resetOtp, setResetOtp] = useState('')
  const [resetToken, setResetToken] = useState<string | null>(null)
  const [resetNewPassword, setResetNewPassword] = useState('')

  const [statusQuery, setStatusQuery] = useState('')
  const [statusResult, setStatusResult] = useState<InvestorStatusLookup | null>(null)

  const [sharesCount, setSharesCount] = useState('1')
  const [fundType, setFundType] = useState<'deposit' | 'withdrawal'>('deposit')
  const [fundAmount, setFundAmount] = useState('')
  const [fundChannel, setFundChannel] = useState('Orange Money')
  const [fundRef, setFundRef] = useState('')
  const [fundNote, setFundNote] = useState('')
  const [clauseChecked, setClauseChecked] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')

  const isOpen = Boolean(operations?.isInvestmentsOpen)
  const sharePrice =
    operations?.sharePriceFcfa ?? wallet?.sharePriceFcfa ?? OFFICIAL_RULES_META.baseSharePriceFcfa
  const rulesUrl = operations?.rulesUrl ?? getOfficialRulesUrl()

  const loadAccount = useCallback(async () => {
    if (!session) return
    setIsAccountLoading(true)
    const [w, s, c] = await Promise.allSettled([
      fetchInvestorWallet(),
      fetchShareSubscriptions(),
      fetchClauseAcceptances(),
    ])
    if (w.status === 'fulfilled') setWallet(w.value)
    if (s.status === 'fulfilled') setSubscriptions(s.value)
    if (c.status === 'fulfilled') setAcceptances(c.value)
    setIsAccountLoading(false)
  }, [session])

  useEffect(() => {
    if (session) {
      void loadAccount()
    } else {
      setWallet(null)
      setSubscriptions([])
      setAcceptances([])
      setFundRequests([])
    }
  }, [session, loadAccount])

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

  return (
    <main className="mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-6 sm:pt-14 lg:px-8">
      <button
        type="button"
        onClick={() => onNavigate('accueil')}
        className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition-colors hover:text-sky-700"
      >
        <ArrowLeft size={16} />
        Retour à l’accueil
      </button>

      <section className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="mb-2 font-mono text-xs font-semibold uppercase tracking-[0.12em] text-sky-700">
            ELECTRO-MEN / Espaces
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Investissement
          </h1>
        </div>
        <a
          href="https://wa.me/22650656417?text=Bonjour%2C%20je%20souhaite%20%C3%A9changer%20au%20sujet%20des%20opportunit%C3%A9s%20de%20partenariat%20et%20d%E2%80%99investissement."
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
        >
          Contacter
          <ArrowUpRight size={16} />
        </a>
      </section>

      {/* Connected Investor Module */}
      <section className="mt-8 rounded-2xl border border-[#C89B3C]/45 bg-[#FAF8F3] p-5 sm:p-7" aria-labelledby="investor-portal-title">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#C89B3C]/25 pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                  isOpen
                    ? 'border-[#C89B3C] bg-[#0B0D10] text-[#E5C168]'
                    : 'border-[#C89B3C]/40 bg-white text-[#8F671E]'
                }`}
              >
                <span className={`size-1.5 rounded-full ${isOpen ? 'bg-[#E5C168]' : 'bg-[#8F671E]/70'}`} />
                {operations ? (isOpen ? 'Investissements ouverts' : 'Investissements en veille') : 'En veille'}
              </span>
              <span className="font-mono text-xs text-slate-600">
                Base : {formatFcfa(sharePrice)} / part
              </span>
            </div>
            <h2 id="investor-portal-title" className="mt-2 text-xl font-bold text-slate-900">
              Espace investisseur connecté
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Compte synchronisé avec ELECTRO-MEN ({API_BASE_URL}). Toute participation comporte un risque sans garantie absolue.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={rulesUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#C89B3C] bg-white px-3 text-xs font-semibold text-[#8F671E] transition hover:bg-[#0B0D10] hover:text-[#E5C168]"
            >
              <FileText size={14} />
              {OFFICIAL_RULES_META.filename} ({OFFICIAL_RULES_META.pages} p., {OFFICIAL_RULES_META.sizeLabel})
              <ExternalLink size={12} />
            </a>
            {onRefreshOperations && (
              <button
                type="button"
                onClick={onRefreshOperations}
                aria-label="Actualiser le statut des investissements"
                className="inline-flex size-9 items-center justify-center rounded-lg border border-[#C89B3C]/40 bg-white text-slate-800 hover:border-[#C89B3C]"
              >
                <RefreshCw size={14} className={isOperationsLoading ? 'animate-spin' : ''} />
              </button>
            )}
          </div>
        </div>

        {feedback && (
          <div
            role={feedback.kind === 'err' ? 'alert' : 'status'}
            className={`mt-4 rounded-lg border px-4 py-2.5 text-sm ${
              feedback.kind === 'ok'
                ? 'border-[#C89B3C] bg-white text-slate-900'
                : 'border-red-300 bg-white text-red-700'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {!session ? (
          <div className="mt-5 rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-4 flex flex-wrap gap-2">
              {(
                [
                  ['login', 'Connexion'],
                  ['register', 'Créer un compte'],
                  ['reset', 'Mot de passe oublié'],
                  ['status', 'Vérifier un statut'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setGuestTab(id)
                    setFeedback(null)
                  }}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    guestTab === id
                      ? 'border-[#C89B3C] bg-[#0B0D10] text-[#E5C168]'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-[#C89B3C]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {guestTab === 'login' && (
              <form
                onSubmit={(e: FormEvent) => {
                  e.preventDefault()
                  void runAction(async () => {
                    const s = await loginInvestor({ email: loginEmail, password: loginPassword })
                    setSession(s)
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
                  placeholder="Email"
                  className="h-10 rounded-lg border border-slate-200 px-3 text-sm"
                />
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Mot de passe"
                  className="h-10 rounded-lg border border-slate-200 px-3 text-sm"
                />
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-10 rounded-lg bg-[#C89B3C] px-4 text-sm font-semibold text-[#0B0D10] hover:bg-[#E5C168] disabled:opacity-60"
                >
                  {isSubmitting ? 'Connexion…' : 'Se connecter'}
                </button>
              </form>
            )}

            {guestTab === 'register' && (
              <form
                onSubmit={(e: FormEvent) => {
                  e.preventDefault()
                  void runAction(async () => {
                    const s = await registerInvestor({
                      fullName: regName,
                      email: regEmail,
                      phone: regPhone || undefined,
                      password: regPassword,
                    })
                    setSession(s)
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
                  className="h-10 rounded-lg border border-slate-200 px-3 text-sm sm:col-span-2"
                />
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="Email"
                  className="h-10 rounded-lg border border-slate-200 px-3 text-sm"
                />
                <input
                  type="tel"
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  placeholder="Téléphone (optionnel)"
                  className="h-10 rounded-lg border border-slate-200 px-3 text-sm"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Mot de passe (8 car. min.)"
                  className="h-10 rounded-lg border border-slate-200 px-3 text-sm sm:col-span-2"
                />
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-10 rounded-lg bg-[#C89B3C] px-4 text-sm font-semibold text-[#0B0D10] hover:bg-[#E5C168] disabled:opacity-60 sm:col-span-2"
                >
                  {isSubmitting ? 'Création…' : 'Créer un compte'}
                </button>
              </form>
            )}

            {guestTab === 'reset' && (
              <div className="max-w-md space-y-3">
                <p className="font-mono text-xs text-[#8F671E]">Étape {resetStep} / 3</p>
                {resetStep === 1 && (
                  <form
                    onSubmit={(e: FormEvent) => {
                      e.preventDefault()
                      void runAction(async () => {
                        const msg = await requestPasswordReset(resetEmail)
                        setResetStep(2)
                        return msg
                      })
                    }}
                    className="grid gap-3"
                  >
                    <input
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="Email du compte"
                      className="h-10 rounded-lg border border-slate-200 px-3 text-sm"
                    />
                    <button type="submit" disabled={isSubmitting} className="h-10 rounded-lg bg-[#0B0D10] px-4 text-sm font-semibold text-[#E5C168]">
                      Envoyer le code OTP
                    </button>
                  </form>
                )}
                {resetStep === 2 && (
                  <form
                    onSubmit={(e: FormEvent) => {
                      e.preventDefault()
                      void runAction(async () => {
                        const res = await verifyPasswordResetOtp({ email: resetEmail, otp: resetOtp })
                        setResetToken(res.resetToken)
                        setResetStep(3)
                        return res.message
                      })
                    }}
                    className="grid gap-3"
                  >
                    <input
                      type="text"
                      required
                      value={resetOtp}
                      onChange={(e) => setResetOtp(e.target.value)}
                      placeholder="Code OTP"
                      className="h-10 rounded-lg border border-slate-200 px-3 font-mono text-sm"
                    />
                    <button type="submit" disabled={isSubmitting} className="h-10 rounded-lg bg-[#0B0D10] px-4 text-sm font-semibold text-[#E5C168]">
                      Vérifier le code
                    </button>
                  </form>
                )}
                {resetStep === 3 && (
                  <form
                    onSubmit={(e: FormEvent) => {
                      e.preventDefault()
                      void runAction(async () => {
                        const msg = await confirmPasswordReset({
                          email: resetEmail,
                          otp: resetOtp,
                          resetToken,
                          newPassword: resetNewPassword,
                        })
                        setResetStep(1)
                        setResetOtp('')
                        setResetToken(null)
                        setResetNewPassword('')
                        setGuestTab('login')
                        return msg
                      })
                    }}
                    className="grid gap-3"
                  >
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={resetNewPassword}
                      onChange={(e) => setResetNewPassword(e.target.value)}
                      placeholder="Nouveau mot de passe"
                      className="h-10 rounded-lg border border-slate-200 px-3 text-sm"
                    />
                    <button type="submit" disabled={isSubmitting} className="h-10 rounded-lg bg-[#C89B3C] px-4 text-sm font-semibold text-[#0B0D10]">
                      Confirmer
                    </button>
                  </form>
                )}
              </div>
            )}

            {guestTab === 'status' && (
              <div className="max-w-lg space-y-3">
                <form
                  onSubmit={(e: FormEvent) => {
                    e.preventDefault()
                    void runAction(async () => {
                      const res = await lookupInvestorStatus(statusQuery)
                      setStatusResult(res)
                    })
                  }}
                  className="flex flex-wrap gap-2"
                >
                  <input
                    type="text"
                    required
                    value={statusQuery}
                    onChange={(e) => setStatusQuery(e.target.value)}
                    placeholder="ID investisseur ou email"
                    className="h-10 flex-1 rounded-lg border border-slate-200 px-3 text-sm"
                  />
                  <button type="submit" disabled={isSubmitting} className="h-10 rounded-lg bg-[#0B0D10] px-4 text-sm font-semibold text-[#E5C168]">
                    Vérifier
                  </button>
                </form>
                {statusResult && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                    <p><strong>Titulaire :</strong> {statusResult.fullName ?? '—'}</p>
                    <p><strong>Statut :</strong> {statusResult.status ?? '—'}</p>
                    <p><strong>Parts :</strong> {statusResult.sharesCount ?? '—'}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#0B0D10] p-4 text-white">
              <div>
                <p className="text-sm font-bold text-[#E5C168]">
                  {session.investor.fullName || session.investor.email}
                </p>
                <p className="text-xs text-slate-300">{session.investor.email}</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void loadAccount()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#C89B3C]/50 px-3 text-xs font-semibold text-[#E5C168]"
                >
                  <RefreshCw size={13} className={isAccountLoading ? 'animate-spin' : ''} />
                  Actualiser
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void runAction(async () => {
                      await logoutInvestor()
                      setSession(null)
                      return 'Déconnecté.'
                    })
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#C89B3C] px-3 text-xs font-semibold text-[#0B0D10]"
                >
                  <LogOut size={13} />
                  Déconnexion
                </button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-[11px] font-semibold uppercase text-slate-500">Disponible</p>
                <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                  {wallet ? formatFcfa(wallet.availableFcfa) : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-[11px] font-semibold uppercase text-slate-500">Investi</p>
                <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                  {wallet ? formatFcfa(wallet.investedFcfa) : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-[11px] font-semibold uppercase text-slate-500">Parts détenues</p>
                <p className="mt-1 font-mono text-lg font-bold text-slate-900">
                  {wallet ? wallet.sharesCount : '—'}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-4 flex flex-wrap gap-2">
                {(
                  [
                    ['subscribe', 'Souscrire'],
                    ['funds', 'Dépôt / Retrait'],
                    ['clause', 'Clause officielle'],
                    ['subscriptions', 'Souscriptions'],
                    ['security', 'Mot de passe'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setAccountTab(id)
                      setFeedback(null)
                    }}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      accountTab === id
                        ? 'border-[#C89B3C] bg-[#0B0D10] text-[#E5C168]'
                        : 'border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {accountTab === 'subscribe' && (
                <form
                  onSubmit={(e: FormEvent) => {
                    e.preventDefault()
                    void runAction(async () => {
                      const created = await subscribeShares({
                        shares: Math.max(1, Math.trunc(Number(sharesCount) || 1)),
                        unitPriceFcfa: sharePrice,
                      })
                      setSubscriptions((prev) => [created, ...prev])
                      void loadAccount()
                      return `Souscription enregistrée (${created.shares} part(s)).`
                    })
                  }}
                  className="max-w-md space-y-3"
                >
                  <label className="block text-xs font-semibold text-slate-700">
                    Nombre de parts ({formatFcfa(sharePrice)} / part)
                    <input
                      type="number"
                      min={1}
                      required
                      value={sharesCount}
                      onChange={(e) => setSharesCount(e.target.value)}
                      className="mt-1 block h-10 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm"
                    />
                  </label>
                  <p className="text-xs text-slate-600">
                    Total estimé : <strong>{formatFcfa((Number(sharesCount) || 0) * sharePrice)}</strong>
                  </p>
                  <button
                    type="submit"
                    disabled={isSubmitting || !isOpen}
                    className="h-10 w-full rounded-lg bg-[#C89B3C] px-4 text-sm font-semibold text-[#0B0D10] disabled:opacity-50"
                  >
                    {isOpen ? 'Valider la souscription' : 'Souscriptions en veille'}
                  </button>
                </form>
              )}

              {accountTab === 'funds' && (
                <div className="grid gap-6 md:grid-cols-2">
                  <form
                    onSubmit={(e: FormEvent) => {
                      e.preventDefault()
                      void runAction(async () => {
                        const rec = await submitFundRequest({
                          type: fundType,
                          amountFcfa: Number(fundAmount),
                          channel: fundChannel,
                          reference: fundRef,
                          note: fundNote || undefined,
                        })
                        setFundRequests((prev) => [rec, ...prev])
                        setFundAmount('')
                        setFundRef('')
                        setFundNote('')
                        void loadAccount()
                        return `Demande de ${fundType === 'deposit' ? 'dépôt' : 'retrait'} envoyée.`
                      })
                    }}
                    className="space-y-3"
                  >
                    <div className="flex gap-2">
                      {(['deposit', 'withdrawal'] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setFundType(t)}
                          className={`h-9 flex-1 rounded-lg border text-xs font-semibold ${
                            fundType === t
                              ? 'border-[#C89B3C] bg-[#0B0D10] text-[#E5C168]'
                              : 'border-slate-200 bg-slate-50 text-slate-700'
                          }`}
                        >
                          {t === 'deposit' ? 'Dépôt' : 'Retrait'}
                        </button>
                      ))}
                    </div>
                    <input
                      type="number"
                      min={1}
                      required
                      value={fundAmount}
                      onChange={(e) => setFundAmount(e.target.value)}
                      placeholder="Montant (FCFA)"
                      className="h-10 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm"
                    />
                    <select
                      value={fundChannel}
                      onChange={(e) => setFundChannel(e.target.value)}
                      className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"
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
                      className="h-10 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm"
                    />
                    <input
                      type="text"
                      value={fundNote}
                      onChange={(e) => setFundNote(e.target.value)}
                      placeholder="Note (optionnel)"
                      className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"
                    />
                    <button type="submit" disabled={isSubmitting} className="h-10 w-full rounded-lg bg-[#0B0D10] px-4 text-sm font-semibold text-[#E5C168]">
                      Transmettre la demande
                    </button>
                  </form>
                  <div className="space-y-2 text-xs text-slate-700">
                    <p className="font-semibold text-slate-900">Demandes récentes (session)</p>
                    {fundRequests.length === 0 ? (
                      <p className="text-slate-500">Aucune demande envoyée dans cette session.</p>
                    ) : (
                      fundRequests.map((r) => (
                        <div key={r.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                          <p className="font-semibold">
                            {r.type === 'deposit' ? 'Dépôt' : 'Retrait'} · {formatFcfa(r.amountFcfa)}
                          </p>
                          <p className="text-slate-500">
                            {r.channel} · Réf. {r.reference} · {r.status}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {accountTab === 'clause' && (
                <div className="space-y-4">
                  <div className="whitespace-pre-line rounded-lg border border-[#C89B3C]/35 bg-[#FAF8F3] p-4 text-xs leading-6 text-slate-800">
                    {OFFICIAL_CLAUSE_TEXT}
                  </div>
                  <label className="flex items-start gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={clauseChecked}
                      onChange={(e) => setClauseChecked(e.target.checked)}
                      className="mt-0.5 accent-[#C89B3C]"
                    />
                    <span>J’accepte la clause officielle ({OFFICIAL_CLAUSE_VERSION}).</span>
                  </label>
                  <button
                    type="button"
                    disabled={!clauseChecked || isSubmitting}
                    onClick={() => {
                      void runAction(async () => {
                        const acc = await acceptOfficialClause()
                        setAcceptances((prev) => [acc, ...prev])
                        setClauseChecked(false)
                        return 'Clause acceptée et enregistrée.'
                      })
                    }}
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#C89B3C] px-4 text-sm font-semibold text-[#0B0D10] disabled:opacity-50"
                  >
                    <ShieldCheck size={16} />
                    Accepter la clause
                  </button>
                  {acceptances.length > 0 && (
                    <ul className="space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
                      {acceptances.map((a) => (
                        <li key={a.id} className="break-all">
                          <strong>{a.clauseVersion}</strong> — {a.clauseHash}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {accountTab === 'subscriptions' && (
                <div className="text-xs text-slate-700">
                  {subscriptions.length === 0 ? (
                    <p className="text-slate-500">Aucune souscription enregistrée.</p>
                  ) : (
                    <ul className="space-y-2">
                      {subscriptions.map((s) => (
                        <li key={s.id} className="flex flex-wrap justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                          <span><strong>{s.shares} part(s)</strong> · {formatFcfa(s.totalFcfa)}</span>
                          <span className="font-mono text-[#8F671E]">{s.status}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {accountTab === 'security' && (
                <form
                  onSubmit={(e: FormEvent) => {
                    e.preventDefault()
                    void runAction(async () => {
                      await changeInvestorPassword({ currentPassword, newPassword })
                      setCurrentPassword('')
                      setNewPassword('')
                      return 'Mot de passe mis à jour.'
                    })
                  }}
                  className="grid max-w-md gap-3"
                >
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Mot de passe actuel"
                    className="h-10 rounded-lg border border-slate-200 px-3 text-sm"
                  />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Nouveau mot de passe (8 car. min.)"
                    className="h-10 rounded-lg border border-slate-200 px-3 text-sm"
                  />
                  <button type="submit" disabled={isSubmitting} className="h-10 rounded-lg bg-[#0B0D10] px-4 text-sm font-semibold text-[#E5C168]">
                    Mettre à jour le mot de passe
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </section>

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
                className="flex min-h-60 flex-col rounded-xl border border-slate-200 bg-white p-5 transition-[border-color,box-shadow] duration-200 hover:border-sky-300 hover:shadow-md hover:shadow-slate-900/[0.05] sm:p-6"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold tabular-nums text-sky-700">
                    0{index + 1}
                  </span>
                  <MoveUpRight size={17} className="text-slate-400" />
                </div>
                <h3 className="mt-6 text-lg font-semibold tracking-tight text-slate-900">{axis.title}</h3>
                <p className="mt-2 line-clamp-3 flex-1 text-sm leading-6 text-slate-600">{axis.description}</p>
                <div className="mt-6 inline-flex items-center gap-2 border-t border-slate-100 pt-4 text-xs font-medium text-slate-600">
                  <CheckCircle2 size={15} className="text-sky-600" />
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
        className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 transition-colors hover:text-sky-700"
      >
        Explorer les boutiques
        <ArrowUpRight size={16} />
      </button>
    </main>
  )
}
