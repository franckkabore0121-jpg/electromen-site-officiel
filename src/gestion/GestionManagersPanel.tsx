import {
  KeyRound,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react'
import { useState } from 'react'
import {
  DEFAULT_GESTION_PERMISSIONS,
  EXTRA_ROLE_DEFINITIONS,
  PERMISSION_DEFINITIONS,
  formatDateTime,
} from './config'
import {
  createManagerApi,
  deleteManagerApi,
  fetchManagersApi,
  updateManagerApi,
} from './dataService'
import type { GestionManager, GestionPermissions, PermissionKey } from './types'

interface GestionManagersPanelProps {
  onAuditUpdated?: () => void
}

export default function GestionManagersPanel({
  onAuditUpdated,
}: GestionManagersPanelProps) {
  // Admin API key kept strictly in React memory (never persisted to localStorage).
  const [adminKey, setAdminKey] = useState('')
  const [isConnected, setIsConnected] = useState(false)
  const [managers, setManagers] = useState<GestionManager[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const [newEmail, setNewEmail] = useState('')
  const [newFullName, setNewFullName] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newPermissions, setNewPermissions] = useState<GestionPermissions>({
    ...DEFAULT_GESTION_PERMISSIONS,
  })
  const [newExtraRoles, setNewExtraRoles] = useState<string[]>([])
  const [isCreating, setIsCreating] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  const loadManagers = async (key = adminKey) => {
    if (!key.trim()) {
      setNotice({
        type: 'error',
        text: 'Renseignez votre clé administrateur serveur (GESTION_ADMIN_API_KEY) pour charger et gérer les comptes.',
      })
      return
    }
    setIsLoading(true)
    setNotice(null)
    const result = await fetchManagersApi(key)
    setIsLoading(false)
    if (!result.ok) {
      setIsConnected(false)
      setNotice({ type: 'error', text: result.error })
      return
    }
    setIsConnected(true)
    setManagers(result.managers)
  }

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!adminKey.trim()) {
      setNotice({ type: 'error', text: 'Clé administrateur requise.' })
      return
    }
    setIsCreating(true)
    setNotice(null)
    const result = await createManagerApi(adminKey, {
      email: newEmail,
      password: newPassword,
      full_name: newFullName,
      extra_roles: newExtraRoles,
      permissions: newPermissions,
    })
    setIsCreating(false)
    if (!result.ok) {
      setNotice({ type: 'error', text: result.error })
      return
    }
    setManagers((prev) => [result.manager, ...prev])
    setNewEmail('')
    setNewFullName('')
    setNewPassword('')
    setNewPermissions({ ...DEFAULT_GESTION_PERMISSIONS })
    setNewExtraRoles([])
    setNotice({
      type: 'success',
      text: `Gestionnaire ${result.manager.email} créé avec le rôle gestion et les 5 permissions actives.`,
    })
    onAuditUpdated?.()
  }

  const togglePermission = async (manager: GestionManager, key: PermissionKey) => {
    setBusyId(manager.id)
    setNotice(null)
    const updatedPermissions: GestionPermissions = {
      ...manager.permissions,
      [key]: !manager.permissions[key],
    }
    const result = await updateManagerApi(adminKey, {
      id: manager.id,
      permissions: updatedPermissions,
    })
    setBusyId(null)
    if (!result.ok) {
      setNotice({ type: 'error', text: result.error })
      return
    }
    setManagers((prev) => prev.map((m) => (m.id === manager.id ? result.manager : m)))
    onAuditUpdated?.()
  }

  const toggleExtraRole = async (manager: GestionManager, roleKey: string) => {
    setBusyId(manager.id)
    setNotice(null)
    const exists = manager.extra_roles.includes(roleKey)
    const nextRoles = exists
      ? manager.extra_roles.filter((r) => r !== roleKey)
      : [...manager.extra_roles, roleKey]
    const result = await updateManagerApi(adminKey, {
      id: manager.id,
      extra_roles: nextRoles,
    })
    setBusyId(null)
    if (!result.ok) {
      setNotice({ type: 'error', text: result.error })
      return
    }
    setManagers((prev) => prev.map((m) => (m.id === manager.id ? result.manager : m)))
    onAuditUpdated?.()
  }

  const toggleActive = async (manager: GestionManager) => {
    setBusyId(manager.id)
    setNotice(null)
    const result = await updateManagerApi(adminKey, {
      id: manager.id,
      is_active: !manager.is_active,
    })
    setBusyId(null)
    if (!result.ok) {
      setNotice({ type: 'error', text: result.error })
      return
    }
    setManagers((prev) => prev.map((m) => (m.id === manager.id ? result.manager : m)))
    onAuditUpdated?.()
  }

  const handleDelete = async (manager: GestionManager) => {
    setBusyId(manager.id)
    setNotice(null)
    const result = await deleteManagerApi(adminKey, manager.id)
    setBusyId(null)
    if (!result.ok) {
      setNotice({ type: 'error', text: result.error || 'Suppression impossible.' })
      return
    }
    setManagers((prev) => prev.filter((m) => m.id !== manager.id))
    setNotice({ type: 'success', text: `Compte ${manager.email} supprimé.` })
    onAuditUpdated?.()
  }

  return (
    <div className="space-y-5">
      {/* Connection bar for server-side admin endpoint */}
      <div className="rounded-2xl border border-[#EAE7DF] bg-white p-5 shadow-[0_6px_24px_-18px_rgba(28,25,23,0.12)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#E6D5A3] bg-[#FCF9F0] text-[#9A741B]">
              <KeyRound size={18} />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#1C1917]">
                Connexion API Administrateur
              </h2>
              <p className="mt-0.5 text-xs text-stone-500">
                La gestion des comptes (hachage sécurisé <code className="font-mono text-[11px]">scrypt</code>) passe par <code className="font-mono text-[11px]">/api/gestion/managers</code>. La clé reste uniquement en mémoire pour cette session.
              </p>
            </div>
          </div>
          {isConnected && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-800">
              <UserCheck size={13} />
              Synchronisé
            </span>
          )}
        </div>

        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          <input
            type="password"
            value={adminKey}
            onChange={(event) => setAdminKey(event.target.value)}
            placeholder="Clé GESTION_ADMIN_API_KEY"
            autoComplete="off"
            className="h-10 flex-1 rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3.5 text-xs text-[#1C1917] outline-none transition placeholder:text-stone-400 focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#D4AF37]/25"
          />
          <button
            type="button"
            onClick={() => void loadManagers()}
            disabled={isLoading}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-[#F3D06B] via-[#D4AF37] to-[#C89B2B] px-4 text-xs font-semibold text-[#1A1407] shadow-sm transition hover:brightness-105 disabled:opacity-60"
          >
            <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
            <span>{isConnected ? 'Actualiser' : 'Charger les gestionnaires'}</span>
          </button>
        </div>

        {notice && (
          <p
            role="status"
            className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              notice.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            {notice.text}
          </p>
        )}
      </div>

      {/* Create manager form */}
      <form
        onSubmit={handleCreate}
        className="rounded-2xl border border-[#EAE7DF] bg-white p-5 shadow-[0_6px_24px_-18px_rgba(28,25,23,0.12)]"
      >
        <div className="mb-4 flex items-center gap-2.5">
          <UserPlus size={18} className="text-[#C89B2B]" />
          <div>
            <h3 className="text-sm font-bold text-[#1C1917]">
              Créer un compte gestionnaire
            </h3>
            <p className="text-[11.5px] text-stone-500">
              Rôle principal <span className="font-mono font-semibold text-[#7A6126]">gestion</span> — active automatiquement les 5 permissions par défaut.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-stone-700">Nom complet</span>
            <input
              type="text"
              value={newFullName}
              onChange={(event) => setNewFullName(event.target.value)}
              placeholder="Ex. Issa Ouédraogo"
              className="h-10 w-full rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs text-[#1C1917] outline-none focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#D4AF37]/25"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-stone-700">E-mail *</span>
            <input
              type="email"
              required
              value={newEmail}
              onChange={(event) => setNewEmail(event.target.value)}
              placeholder="gestion@electromen.bf"
              className="h-10 w-full rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs text-[#1C1917] outline-none focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#D4AF37]/25"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-stone-700">Mot de passe (8+ car.) *</span>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="••••••••"
              className="h-10 w-full rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs text-[#1C1917] outline-none focus:border-[#D4AF37] focus:bg-white focus:ring-2 focus:ring-[#D4AF37]/25"
            />
          </label>
        </div>

        <div className="mt-4">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#7A6126]">
            Permissions de gestion (actives par défaut)
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {PERMISSION_DEFINITIONS.map((perm) => {
              const checked = newPermissions[perm.key]
              return (
                <button
                  key={perm.key}
                  type="button"
                  onClick={() =>
                    setNewPermissions((prev) => ({ ...prev, [perm.key]: !prev[perm.key] }))
                  }
                  className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                    checked
                      ? 'border-[#D4AF37] bg-[#FCF9F0]'
                      : 'border-[#EAE7DF] bg-white hover:bg-stone-50'
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-[#1C1917]">{perm.label}</span>
                    <span className="block font-mono text-[10px] text-stone-500">{perm.key}</span>
                  </span>
                  <span
                    className={`mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition ${
                      checked ? 'bg-[#C89B2B]' : 'bg-stone-300'
                    }`}
                  >
                    <span
                      className={`size-4 rounded-full bg-white shadow transition-transform ${
                        checked ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F0EDE6] pt-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {EXTRA_ROLE_DEFINITIONS.map((role) => {
              const active = newExtraRoles.includes(role.key)
              return (
                <button
                  key={role.key}
                  type="button"
                  onClick={() =>
                    setNewExtraRoles((prev) =>
                      prev.includes(role.key)
                        ? prev.filter((r) => r !== role.key)
                        : [...prev, role.key],
                    )
                  }
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    active
                      ? 'border-[#D4AF37] bg-[#FCF9F0] text-[#7A6126]'
                      : 'border-[#EAE7DF] bg-white text-stone-600 hover:bg-stone-50'
                  }`}
                >
                  + {role.label}
                </button>
              )
            })}
          </div>

          <button
            type="submit"
            disabled={isCreating || !isConnected}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-br from-[#F3D06B] via-[#D4AF37] to-[#C89B2B] px-4 text-xs font-semibold text-[#1A1407] shadow-sm transition hover:brightness-105 disabled:opacity-50"
          >
            <Plus size={15} />
            <span>{isCreating ? 'Création…' : 'Créer le gestionnaire'}</span>
          </button>
        </div>
      </form>

      {/* Managers list with live permission switches */}
      <div className="space-y-3">
        {managers.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#EAE7DF] bg-white px-6 py-10 text-center">
            <Shield size={24} className="mx-auto text-[#C89B2B]" />
            <p className="mt-2 text-xs font-semibold text-[#1C1917]">
              {isConnected
                ? 'Aucun gestionnaire enregistré pour le moment.'
                : 'Chargez les gestionnaires avec la clé administrateur pour gérer les rôles et permissions.'}
            </p>
          </div>
        ) : (
          managers.map((manager) => {
            const busy = busyId === manager.id
            return (
              <article
                key={manager.id}
                className="rounded-2xl border border-[#EAE7DF] bg-white p-4 shadow-[0_6px_22px_-18px_rgba(28,25,23,0.12)] sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F0EDE6] pb-3.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-bold text-[#1C1917]">
                        {manager.full_name || manager.email}
                      </h4>
                      <span className="rounded-full border border-[#E6D5A3] bg-[#FCF9F0] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#7A6126]">
                        {manager.role}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          manager.is_active
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-rose-200 bg-rose-50 text-rose-800'
                        }`}
                      >
                        {manager.is_active ? 'Actif' : 'Désactivé'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-stone-500">
                      {manager.email} · Créé le {formatDateTime(manager.created_at)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void toggleActive(manager)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#EAE7DF] bg-[#FCFCFB] px-2.5 text-[11px] font-semibold text-stone-700 transition hover:border-[#D4AF37] disabled:opacity-50"
                    >
                      {manager.is_active ? <UserX size={13} /> : <UserCheck size={13} />}
                      <span>{manager.is_active ? 'Désactiver' : 'Activer'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDelete(manager)}
                      aria-label={`Supprimer ${manager.email}`}
                      className="inline-flex size-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {PERMISSION_DEFINITIONS.map((perm) => {
                    const enabled = manager.permissions[perm.key]
                    return (
                      <button
                        key={perm.key}
                        type="button"
                        disabled={busy}
                        onClick={() => void togglePermission(manager, perm.key)}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition disabled:opacity-60 ${
                          enabled
                            ? 'border-[#E6D5A3] bg-[#FCF9F0]'
                            : 'border-[#EAE7DF] bg-white hover:bg-stone-50'
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-semibold text-[#1C1917]">
                            {perm.label}
                          </span>
                          <span className="block font-mono text-[10px] text-stone-500">
                            {perm.key}
                          </span>
                        </span>
                        <span
                          className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition ${
                            enabled ? 'bg-[#C89B2B]' : 'bg-stone-300'
                          }`}
                        >
                          <span
                            className={`size-4 rounded-full bg-white shadow transition-transform ${
                              enabled ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </span>
                      </button>
                    )
                  })}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className="text-[10.5px] font-semibold text-stone-500">
                    Rôles complémentaires :
                  </span>
                  {EXTRA_ROLE_DEFINITIONS.map((role) => {
                    const active = manager.extra_roles.includes(role.key)
                    return (
                      <button
                        key={role.key}
                        type="button"
                        disabled={busy}
                        onClick={() => void toggleExtraRole(manager, role.key)}
                        className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium transition ${
                          active
                            ? 'border-[#D4AF37] bg-[#FCF9F0] text-[#7A6126]'
                            : 'border-[#EAE7DF] bg-white text-stone-500 hover:bg-stone-50'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {role.label}
                      </button>
                    )
                  })}
                </div>
              </article>
            )
          })
        )}
      </div>
    </div>
  )
}
