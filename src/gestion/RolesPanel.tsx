import {
  AlertTriangle,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { DEFAULT_GESTION_PERMISSIONS } from './config'
import type { GestionPermissions, PermissionKey } from './types'

interface ManagerAccount {
  id: string
  email: string
  full_name: string | null
  role: string
  extra_roles: string[]
  permissions: GestionPermissions
  is_active: boolean
  created_at: string | null
  updated_at: string | null
}

interface RolesPanelProps {
  sessionToken: string | null
  onNotify: (type: 'success' | 'error', text: string) => void
}

const ROLE_OPTIONS = [
  { value: 'gestion', label: 'Gestionnaire' },
  { value: 'admin_secondary', label: 'Administrateur secondaire' },
  { value: 'admin', label: 'Administrateur' },
  { value: 'super_admin', label: 'Super administrateur' },
]

const EXTRA_ROLE_LABELS: Record<string, string> = {
  admin_support: 'Support admin',
  stock_manager: 'Stocks',
  academy_editor: 'Académie',
  finance_auditor: 'Auditeur finance',
  investor_manager: 'Investisseurs',
  training_manager: 'Formations',
  dividend_manager: 'Dividendes',
}

const PERMISSION_LABELS: Array<{ key: PermissionKey; label: string }> = [
  { key: 'view_investments', label: 'Voir investissements' },
  { key: 'confirm_investments', label: 'Valider investissements' },
  { key: 'view_investors', label: 'Voir investisseurs' },
  { key: 'view_orders', label: 'Voir commandes' },
  { key: 'manage_orders', label: 'Gérer commandes' },
  { key: 'view_payments', label: 'Voir paiements' },
  { key: 'confirm_client_payments', label: 'Confirmer paiements clients' },
  { key: 'confirm_training_payments', label: 'Confirmer paiements formations' },
  { key: 'confirm_investor_payments', label: 'Confirmer paiements investisseurs' },
  { key: 'manage_dividends', label: 'Gérer dividendes' },
  { key: 'manage_products', label: 'Gérer catalogue produits' },
]

export default function RolesPanel({ sessionToken, onNotify }: RolesPanelProps) {
  const [managers, setManagers] = useState<ManagerAccount[]>([])
  const [availableExtraRoles, setAvailableExtraRoles] = useState<string[]>(
    Object.keys(EXTRA_ROLE_LABELS),
  )
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // Create form state
  const [showCreate, setShowCreate] = useState(false)
  const [newEmail, setNewEmail] = useState('')
  const [newName, setNewName] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newRole, setNewRole] = useState('gestion')
  const [newExtraRoles, setNewExtraRoles] = useState<string[]>([])
  const [newPermissions, setNewPermissions] = useState<GestionPermissions>({
    ...DEFAULT_GESTION_PERMISSIONS,
  })
  const [newReason, setNewReason] = useState('')

  // Edit form state
  const [editing, setEditing] = useState<ManagerAccount | null>(null)
  const [editRole, setEditRole] = useState('gestion')
  const [editExtraRoles, setEditExtraRoles] = useState<string[]>([])
  const [editPermissions, setEditPermissions] = useState<GestionPermissions>({
    ...DEFAULT_GESTION_PERMISSIONS,
  })
  const [editActive, setEditActive] = useState(true)
  const [editPassword, setEditPassword] = useState('')
  const [editReason, setEditReason] = useState('')
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)

  const authHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    }
    if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`
    return headers
  }, [sessionToken])

  const loadManagers = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/gestion/managers', {
        method: 'GET',
        cache: 'no-store',
        headers: authHeaders(),
      })
      const payload = (await response.json().catch(() => ({}))) as {
        managers?: ManagerAccount[]
        availableExtraRoles?: string[]
        error?: string
      }
      if (!response.ok) {
        setError(payload.error || `Erreur serveur (HTTP ${response.status}).`)
        return
      }
      setManagers(Array.isArray(payload.managers) ? payload.managers : [])
      if (Array.isArray(payload.availableExtraRoles) && payload.availableExtraRoles.length > 0) {
        setAvailableExtraRoles(payload.availableExtraRoles)
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Impossible de contacter /api/gestion/managers.',
      )
    } finally {
      setLoading(false)
    }
  }, [authHeaders])

  useEffect(() => {
    void loadManagers()
  }, [loadManagers])

  const startEdit = (m: ManagerAccount) => {
    setEditing(m)
    setEditRole(m.role)
    setEditExtraRoles([...m.extra_roles])
    setEditPermissions({ ...DEFAULT_GESTION_PERMISSIONS, ...m.permissions })
    setEditActive(m.is_active)
    setEditPassword('')
    setEditReason('')
    setShowCreate(false)
  }

  const toggleExtraRole = (current: string[], role: string, setter: (next: string[]) => void) => {
    setter(current.includes(role) ? current.filter((r) => r !== role) : [...current, role])
  }

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault()
    setSaving(true)
    try {
      const response = await fetch('/api/gestion/managers', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          email: newEmail.trim(),
          full_name: newName.trim() || undefined,
          password: newPassword,
          role: newRole,
          extra_roles: newExtraRoles,
          permissions: newPermissions,
          reason: newReason.trim() || 'Création du compte depuis /gestion',
        }),
      })
      const payload = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        onNotify('error', payload.error || `Échec création (HTTP ${response.status}).`)
        return
      }
      onNotify('success', 'Compte et rôle enregistrés avec succès.')
      setShowCreate(false)
      setNewEmail('')
      setNewName('')
      setNewPassword('')
      setNewRole('gestion')
      setNewExtraRoles([])
      setNewPermissions({ ...DEFAULT_GESTION_PERMISSIONS })
      setNewReason('')
      await loadManagers()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Erreur réseau lors de la création.')
    } finally {
      setSaving(false)
    }
  }

  const handleSaveEdit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!editing) return
    setSaving(true)
    try {
      const response = await fetch('/api/gestion/managers', {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({
          id: editing.id,
          role: editRole,
          extra_roles: editExtraRoles,
          permissions: editPermissions,
          is_active: editActive,
          password: editPassword || undefined,
          reason: editReason.trim() || 'Mise à jour des rôles et permissions depuis /gestion',
        }),
      })
      const payload = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        onNotify('error', payload.error || `Échec mise à jour (HTTP ${response.status}).`)
        return
      }
      onNotify('success', `Rôles et accès mis à jour pour ${editing.email}.`)
      setEditing(null)
      await loadManagers()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Erreur réseau lors de la mise à jour.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    setSaving(true)
    try {
      const response = await fetch('/api/gestion/managers', {
        method: 'DELETE',
        headers: authHeaders(),
        body: JSON.stringify({
          id,
          reason: 'Suppression du compte gestionnaire depuis /gestion',
        }),
      })
      const payload = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        onNotify('error', payload.error || `Échec suppression (HTTP ${response.status}).`)
        return
      }
      onNotify('success', 'Compte supprimé et journalisé dans l’audit.')
      setPendingDeleteId(null)
      if (editing?.id === id) setEditing(null)
      await loadManagers()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Erreur réseau lors de la suppression.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EAE7DF] bg-white p-4">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#FCF9F0] text-[#C89B2B]">
            <ShieldCheck size={20} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#1C1917]">Gestion des rôles &amp; accès</h2>
            <p className="mt-0.5 text-xs text-stone-500">
              Attribution contrôlée côté serveur (`super_admin` ou clé `GESTION_ADMIN_API_KEY`).
              Chaque modification est tracée dans l’audit unique.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadManagers()}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#EAE7DF] bg-white px-3 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-60"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            Actualiser
          </button>
          <button
            type="button"
            onClick={() => {
              setEditing(null)
              setShowCreate((prev) => !prev)
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#C89B2B] px-3 text-xs font-semibold text-white hover:bg-[#B28722]"
          >
            <UserPlus size={14} />
            Nouveau compte
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50/70 px-4 py-3 text-xs text-red-900"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle size={15} className="shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadManagers()}
            className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-50"
          >
            Réessayer
          </button>
        </div>
      )}

      {showCreate && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="space-y-4 rounded-2xl border border-[#DFBE68] bg-white p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
              <Plus size={16} className="text-[#C89B2B]" />
              Créer un compte &amp; attribuer les rôles
            </h3>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
            >
              <X size={16} />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="E-mail *"
              className="h-9 rounded-lg border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
            />
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nom complet"
              className="h-9 rounded-lg border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
            />
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Mot de passe (8+ car.) *"
              className="h-9 rounded-lg border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
            />
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              className="h-9 rounded-lg border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
            >
              {ROLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <p className="mb-1.5 text-[11px] font-semibold text-stone-600">Rôles complémentaires</p>
            <div className="flex flex-wrap gap-2">
              {availableExtraRoles.map((role) => (
                <label
                  key={role}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
                    newExtraRoles.includes(role)
                      ? 'border-[#C89B2B] bg-[#FCF9F0] text-[#7A5915]'
                      : 'border-[#EAE7DF] bg-white text-stone-600'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={newExtraRoles.includes(role)}
                    onChange={() => toggleExtraRole(newExtraRoles, role, setNewExtraRoles)}
                    className="accent-[#C89B2B]"
                  />
                  {EXTRA_ROLE_LABELS[role] ?? role}
                </label>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-[11px] font-semibold text-stone-600">Permissions granulaires</p>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {PERMISSION_LABELS.map(({ key, label }) => (
                <label
                  key={key}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#F0EDE6] bg-[#FCFCFB] px-2.5 py-1.5 text-[11px] text-stone-700"
                >
                  <input
                    type="checkbox"
                    checked={newPermissions[key]}
                    onChange={(e) =>
                      setNewPermissions((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                    className="accent-[#C89B2B]"
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newReason}
              onChange={(e) => setNewReason(e.target.value)}
              placeholder="Motif d’audit (optionnel)"
              className="h-9 min-w-[220px] flex-1 rounded-lg border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#C89B2B] px-4 text-xs font-semibold text-white hover:bg-[#B28722] disabled:opacity-60"
            >
              <Save size={14} />
              Enregistrer
            </button>
          </div>
        </form>
      )}

      {editing && (
        <form
          onSubmit={(e) => void handleSaveEdit(e)}
          className="space-y-4 rounded-2xl border border-[#DFBE68] bg-white p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#1C1917]">
              Modifier les rôles : <span className="text-[#8F6518]">{editing.email}</span>
            </h3>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
            >
              <X size={16} />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              value={editRole}
              onChange={(e) => setEditRole(e.target.value)}
              className="h-9 rounded-lg border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
            >
              {ROLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <input
              type="password"
              minLength={8}
              value={editPassword}
              onChange={(e) => setEditPassword(e.target.value)}
              placeholder="Nouveau mot de passe (optionnel)"
              className="h-9 rounded-lg border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
            />
            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs font-medium text-stone-700">
              <input
                type="checkbox"
                checked={editActive}
                onChange={(e) => setEditActive(e.target.checked)}
                className="accent-[#1E7A46]"
              />
              Compte actif
            </label>
          </div>
          <div>
            <p className="mb-1.5 text-[11px] font-semibold text-stone-600">Rôles complémentaires</p>
            <div className="flex flex-wrap gap-2">
              {availableExtraRoles.map((role) => (
                <label
                  key={role}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
                    editExtraRoles.includes(role)
                      ? 'border-[#C89B2B] bg-[#FCF9F0] text-[#7A5915]'
                      : 'border-[#EAE7DF] bg-white text-stone-600'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={editExtraRoles.includes(role)}
                    onChange={() => toggleExtraRole(editExtraRoles, role, setEditExtraRoles)}
                    className="accent-[#C89B2B]"
                  />
                  {EXTRA_ROLE_LABELS[role] ?? role}
                </label>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-[11px] font-semibold text-stone-600">Permissions granulaires</p>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {PERMISSION_LABELS.map(({ key, label }) => (
                <label
                  key={key}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#F0EDE6] bg-[#FCFCFB] px-2.5 py-1.5 text-[11px] text-stone-700"
                >
                  <input
                    type="checkbox"
                    checked={editPermissions[key]}
                    onChange={(e) =>
                      setEditPermissions((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                    className="accent-[#C89B2B]"
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={editReason}
              onChange={(e) => setEditReason(e.target.value)}
              placeholder="Motif d’audit de la modification"
              className="h-9 min-w-[220px] flex-1 rounded-lg border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#C89B2B] px-4 text-xs font-semibold text-white hover:bg-[#B28722] disabled:opacity-60"
            >
              <Save size={14} />
              Mettre à jour
            </button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-2xl border border-[#EAE7DF] bg-white">
        {loading && managers.length === 0 ? (
          <p className="px-6 py-10 text-center text-xs text-stone-500">
            Chargement des comptes et rôles…
          </p>
        ) : managers.length === 0 ? (
          <p className="px-6 py-10 text-center text-xs text-stone-500">
            Aucun compte gestionnaire enregistré dans `gestion_managers`.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-xs">
              <thead className="border-b border-[#F0EDE6] bg-[#FCFCFB] text-[10.5px] uppercase tracking-[0.06em] text-stone-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Compte</th>
                  <th className="px-4 py-3 font-semibold">Rôle principal</th>
                  <th className="px-4 py-3 font-semibold">Rôles complémentaires</th>
                  <th className="px-4 py-3 font-semibold">Produits</th>
                  <th className="px-4 py-3 font-semibold">Statut</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5F2EC]">
                {managers.map((m) => (
                  <tr key={m.id} className="hover:bg-[#FCFBF7]">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#1C1917]">{m.full_name || m.email}</p>
                      <p className="text-[11px] text-stone-500">{m.email}</p>
                    </td>
                    <td className="px-4 py-3 font-medium text-[#7A5915]">
                      {ROLE_OPTIONS.find((r) => r.value === m.role)?.label ?? m.role}
                    </td>
                    <td className="px-4 py-3 text-stone-600">
                      {m.extra_roles.length > 0
                        ? m.extra_roles.map((r) => EXTRA_ROLE_LABELS[r] ?? r).join(', ')
                        : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                          m.role === 'super_admin' ||
                          m.role === 'admin' ||
                          m.permissions.manage_products
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-stone-100 text-stone-500'
                        }`}
                      >
                        {m.role === 'super_admin' ||
                        m.role === 'admin' ||
                        m.permissions.manage_products
                          ? 'Autorisé'
                          : 'Lecture'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                          m.is_active
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {m.is_active ? 'Actif' : 'Désactivé'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEdit(m)}
                          className="rounded-lg border border-[#EAE7DF] bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-700 hover:border-[#C89B2B] hover:text-[#8F6518]"
                        >
                          Modifier
                        </button>
                        {pendingDeleteId === m.id ? (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleDelete(m.id)}
                            className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700"
                          >
                            Confirmer
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(m.id)}
                            aria-label={`Supprimer ${m.email}`}
                            className="rounded-lg border border-red-100 p-1 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
