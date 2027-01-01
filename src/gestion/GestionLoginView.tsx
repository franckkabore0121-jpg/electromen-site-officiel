import { Lock, ShieldCheck, UserCheck } from 'lucide-react'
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
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const switchSection = (next: 'gestion' | 'admin') => {
    setSection(next)
    setError(null)
    setMode(next === 'gestion' ? 'manager' : 'admin_secondary')
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)

    const trimmedEmail = email.trim().toLowerCase()
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Veuillez saisir une adresse e-mail valide.')
      return
    }
    if (!password) {
      setError('Veuillez saisir votre mot de passe.')
      return
    }

    setIsSubmitting(true)
    const result = await loginGestionAccount({
      mode,
      email: trimmedEmail,
      password,
    })

    setIsSubmitting(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    onAuthenticated(result.session)
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F7F5] text-[#1C1917]">
      <header className="bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <Logo bare />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#EAE7DF] bg-white shadow-[0_18px_48px_-28px_rgba(28,25,23,0.16)]">
          <div className="h-[3px] w-full bg-gradient-to-r from-[#D4AF37] via-[#C89B2B] to-[#E6BE53]" />
          <div className="p-7">
            <div className="mb-5">
              <h1 className="text-lg font-bold tracking-tight text-[#1C1917]">
                Connexion à l’espace Gestion
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-stone-600">
                {section === 'gestion'
                  ? 'Connectez-vous avec l’e-mail et le mot de passe créés par l’administrateur.'
                  : 'Connectez-vous avec vos identifiants administrateur (e-mail + mot de passe).'}
              </p>
            </div>

            <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] p-1">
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
                <span>Administrateur</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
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
                <Lock size={15} />
                <span>{isSubmitting ? 'Vérification…' : 'Se connecter'}</span>
              </button>
            </form>
          </div>
        </div>
      </main>

      <footer className="bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-center px-4 py-4 sm:px-6">
          <Logo bare />
        </div>
      </footer>
    </div>
  )
}
