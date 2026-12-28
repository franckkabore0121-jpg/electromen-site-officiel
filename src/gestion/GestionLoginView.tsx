import { KeyRound, Lock, ShieldCheck, UserCheck } from 'lucide-react'
import { useState } from 'react'
import Logo from '../components/Logo'
import { loginGestionAccount } from './dataService'
import type { GestionLoginMode, GestionSession } from './types'

interface GestionLoginViewProps {
  onAuthenticated: (session: GestionSession) => void
}

export default function GestionLoginView({ onAuthenticated }: GestionLoginViewProps) {
  const [section, setSection] = useState<'gestion' | 'admin'>('gestion')
  const [mode, setMode] = useState<GestionLoginMode>('manager')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [masterCode, setMasterCode] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const switchSection = (next: 'gestion' | 'admin') => {
    setSection(next)
    setError(null)
    setMode(next === 'gestion' ? 'manager' : 'admin_primary')
  }

  const switchMode = (next: GestionLoginMode) => {
    setMode(next)
    setError(null)
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)

    const result = await loginGestionAccount({
      mode,
      email: mode === 'manager' || mode === 'admin_secondary' ? email : undefined,
      password: mode !== 'master_code' ? password : undefined,
      masterCode: mode === 'master_code' || mode === 'admin_primary' ? masterCode : undefined,
    })

    setIsSubmitting(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    onAuthenticated(result.session)
  }

  const needsEmail = mode === 'manager' || mode === 'admin_secondary'
  const needsPassword = mode !== 'master_code'
  const needsMasterCode = mode === 'master_code' || mode === 'admin_primary'

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F7F5] text-[#1C1917]">
      {/* Gold Top Banner */}
      <header className="bg-gradient-to-r from-[#C89B2B] via-[#D4AF37] to-[#E6C45B] shadow-[0_6px_22px_-12px_rgba(143,101,24,0.45)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex rounded-xl bg-white/95 px-2.5 py-1.5 shadow-sm ring-1 ring-[#8F6518]/15">
              <Logo />
            </span>
            <span className="hidden text-sm font-bold tracking-tight text-[#1A1407] sm:inline">
              Espace de Gestion
            </span>
          </div>
          <span className="rounded-full border border-[#1A1407]/15 bg-[#1A1407]/10 px-3 py-1 text-[11px] font-semibold text-[#1A1407]">
            Accès sécurisé
          </span>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#EAE7DF] bg-white shadow-[0_20px_52px_-26px_rgba(28,25,23,0.2)]">
          <div className="h-[3px] w-full bg-gradient-to-r from-[#F3D06B] via-[#D4AF37] to-[#C89B2B]" />

          <div className="p-7">
            <div className="mb-5">
              <h1 className="text-lg font-bold tracking-tight text-[#1C1917]">
                Connexion sécurisée
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-stone-600">
                {mode === 'manager' && 'Connectez-vous avec votre e-mail et mot de passe de gestionnaire.'}
                {mode === 'master_code' && 'Connexion directe par code maître uniquement.'}
                {mode === 'admin_primary' && 'Administrateur principal : mot de passe et code maître requis.'}
                {mode === 'admin_secondary' && 'Administrateur secondaire : e-mail et mot de passe requis.'}
              </p>
            </div>

            {/* Main context switcher: Gestionnaire vs Admin du site */}
            <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] p-1">
              <button
                type="button"
                onClick={() => switchSection('gestion')}
                className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
                  section === 'gestion'
                    ? 'bg-gradient-to-br from-[#F3D06B] via-[#D4AF37] to-[#C89B2B] text-[#1A1407] shadow-xs'
                    : 'text-stone-600 hover:text-[#1C1917]'
                }`}
              >
                <UserCheck size={14} />
                <span>Gestionnaire</span>
              </button>
              <button
                type="button"
                onClick={() => switchSection('admin')}
                className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
                  section === 'admin'
                    ? 'bg-gradient-to-br from-[#F3D06B] via-[#D4AF37] to-[#C89B2B] text-[#1A1407] shadow-xs'
                    : 'text-stone-600 hover:text-[#1C1917]'
                }`}
              >
                <ShieldCheck size={14} />
                <span>Admin du site</span>
              </button>
            </div>

            {/* Sub-mode pills */}
            <div className="mb-5 flex flex-wrap gap-1.5">
              {section === 'gestion' ? (
                <>
                  <button
                    type="button"
                    onClick={() => switchMode('manager')}
                    className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                      mode === 'manager'
                        ? 'border-[#D4AF37] bg-[#FCF9F0] text-[#7A6126]'
                        : 'border-[#EAE7DF] bg-white text-stone-600 hover:bg-stone-50'
                    }`}
                  >
                    E-mail + mot de passe
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('master_code')}
                    className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                      mode === 'master_code'
                        ? 'border-[#D4AF37] bg-[#FCF9F0] text-[#7A6126]'
                        : 'border-[#EAE7DF] bg-white text-stone-600 hover:bg-stone-50'
                    }`}
                  >
                    Code maître seul
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => switchMode('admin_primary')}
                    className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                      mode === 'admin_primary'
                        ? 'border-[#D4AF37] bg-[#FCF9F0] text-[#7A6126]'
                        : 'border-[#EAE7DF] bg-white text-stone-600 hover:bg-stone-50'
                    }`}
                  >
                    Principal (MdP + Code maître)
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('admin_secondary')}
                    className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                      mode === 'admin_secondary'
                        ? 'border-[#D4AF37] bg-[#FCF9F0] text-[#7A6126]'
                        : 'border-[#EAE7DF] bg-white text-stone-600 hover:bg-stone-50'
                    }`}
                  >
                    Secondaire (E-mail + MdP)
                  </button>
                </>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {needsEmail && (
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-[#1C1917]">
                    Adresse e-mail
                  </span>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="nom@electromen.bf"
                    className="h-11 w-full rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3.5 text-sm text-[#1C1917] outline-none transition placeholder:text-stone-400 focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#D4AF37]/25"
                  />
                </label>
              )}

              {needsPassword && (
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-[#1C1917]">
                    Mot de passe
                  </span>
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="••••••••"
                    className="h-11 w-full rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3.5 text-sm text-[#1C1917] outline-none transition placeholder:text-stone-400 focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#D4AF37]/25"
                  />
                </label>
              )}

              {needsMasterCode && (
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-[#1C1917]">
                    Code maître
                  </span>
                  <input
                    type="password"
                    required
                    autoComplete="off"
                    value={masterCode}
                    onChange={(event) => setMasterCode(event.target.value)}
                    placeholder="Saisir le code maître"
                    className="h-11 w-full rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3.5 text-sm text-[#1C1917] outline-none transition placeholder:text-stone-400 focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#D4AF37]/25"
                  />
                </label>
              )}

              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[#F3D06B] via-[#D4AF37] to-[#C89B2B] px-4 text-sm font-bold text-[#1A1407] shadow-[0_8px_20px_-10px_rgba(200,155,43,0.7)] transition hover:brightness-105 active:scale-[0.99] disabled:opacity-60"
              >
                {mode === 'master_code' ? <KeyRound size={15} /> : <Lock size={15} />}
                <span>{isSubmitting ? 'Vérification…' : 'Se connecter'}</span>
              </button>
            </form>
          </div>
        </div>
      </main>

      {/* Gold Footer */}
      <footer className="bg-gradient-to-r from-[#C89B2B] via-[#D4AF37] to-[#E6C45B]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 text-xs font-semibold text-[#1A1407] sm:px-6">
          <span>ELECTRO-MEN · Espace de Gestion</span>
          <span className="opacity-80">Ouagadougou, Burkina Faso</span>
        </div>
      </footer>
    </div>
  )
}
