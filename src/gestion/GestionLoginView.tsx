import { Lock } from 'lucide-react'
import { useState } from 'react'
import Logo from '../components/Logo'
import { loginGestionAccount } from './dataService'
import type { GestionSession } from './types'

interface GestionLoginViewProps {
  onAuthenticated: (session: GestionSession) => void
}

export default function GestionLoginView({ onAuthenticated }: GestionLoginViewProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)
    const result = await loginGestionAccount(email, password)
    setIsSubmitting(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    onAuthenticated(result.session)
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F7F7F5] px-4 py-10">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#EAE7DF] bg-white shadow-[0_18px_48px_-24px_rgba(28,25,23,0.18)]">
        <div className="h-[3px] w-full bg-gradient-to-r from-[#F3D06B] via-[#D4AF37] to-[#C89B2B]" />
        <div className="p-7">
          <div className="mb-5 flex flex-col gap-3 border-b border-[#F0EDE6] pb-5">
            <Logo />
            <div>
              <h1 className="text-lg font-bold tracking-tight text-[#1C1917]">
                Espace de Gestion
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-stone-600">
                Connectez-vous avec votre compte gestionnaire attribué depuis l’espace administrateur.
              </p>
            </div>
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
              placeholder="gestionnaire@electromen.bf"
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
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[#F3D06B] via-[#D4AF37] to-[#C89B2B] px-4 text-sm font-semibold text-[#1A1407] shadow-[0_8px_20px_-10px_rgba(200,155,43,0.65)] transition hover:brightness-105 active:scale-[0.99] disabled:opacity-60"
          >
            <Lock size={15} />
            <span>{isSubmitting ? 'Vérification…' : 'Se connecter'}</span>
          </button>
        </form>
        </div>
      </div>
    </div>
  )
}
