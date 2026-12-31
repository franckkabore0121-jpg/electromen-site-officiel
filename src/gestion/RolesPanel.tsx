import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UserCog,
  UserPlus,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { DEFAULT_GESTION_PERMISSIONS, formatDateTime } from './config'
import type {
  GestionPermissions,
  GestionSession,
  GestionTab,
  MissingTableDiagnostic,
  PermissionKey,
} from './types'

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
  currentUser: GestionSession['user'] | null
  canManageRoles: boolean
  canNominateAdmins?: boolean
  syncTick: number
  onNavigate?: (tab: GestionTab) => void
  onNotify: (type: 'success' | 'error', text: string) => void
}

const ALL_ROLE_OPTIONS = [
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

function getRoleLabel(role: string): string {
  return ALL_ROLE_OPTIONS.find((opt) => opt.value === role)?.label ?? role
}

function getInitials(name: string | null, email: string): string {
  const source = (name || email || 'EM').trim()
  const parts = source.split(/[\s@._-]+/).filter(Boolean)
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  return source.slice(0, 2).toUpperCase()
}

function isAdminRole(role: string): boolean {
  return role === 'super_admin' || role === 'admin' || role === 'admin_secondary'
}

interface AccountRoleCardProps {
  account: ManagerAccount
  isCurrentUser?: boolean
  canEdit?: boolean
  saving?: boolean
  pendingDelete?: boolean
  onEdit?: () => void
  onRequestDelete?: () => void
  onConfirmDelete?: () => void
  onCancelDelete?: () => void
}

function AccountRoleCard({
  account,
  isCurrentUser = false,
  canEdit = false,
  saving = false,
  pendingDelete = false,
  onEdit,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}: AccountRoleCardProps) {
  const activePermissions = PERMISSION_LABELS.filter(({ key }) =>
    account.role === 'super_admin' || account.role === 'admin'
      ? true
      : Boolean(account.permissions[key]),
  )
  const canManageProducts =
    account.role === 'super_admin' ||
    account.role === 'admin' ||
    Boolean(account.permissions.manage_products)

  return (
    <article className="flex flex-col rounded-2xl border border-[#EAE7DF] bg-white p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div
            aria-hidden="true"
            className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-[#E8DEC0] bg-[#FAF7EE] font-mono text-sm font-bold text-[#8F6518]"
          >
            {getInitials(account.full_name, account.email)}
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold text-[#1C1917]">
              {account.full_name || account.email}
            </h3>
            <p className="truncate text-xs text-stone-500">{account.email}</p>
          </div>
        </div>

        <span
          className={`shrink-0 text-[11.5px] font-semibold ${
            account.is_active ? 'text-emerald-700' : 'text-rose-700'
          }`}
        >
          {account.is_active ? 'Actif' : 'Désactivé'}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-y border-[#F2EFE8] py-3 text-xs">
        <div className="min-w-0">
          <p className="text-[11px] text-stone-500">Rôle principal</p>
          <p className="mt-0.5 truncate font-semibold text-[#8F6518]">
            {getRoleLabel(account.role)}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-[11px] text-stone-500">Catalogue produits</p>
          <p
            className={`mt-0.5 truncate font-semibold ${
              canManageProducts ? 'text-emerald-700' : 'text-stone-600'
            }`}
          >
            {canManageProducts ? 'Autorisé' : 'Sur attribution'}
          </p>
        </div>
        <div className="col-span-2 min-w-0">
          <p className="text-[11px] text-stone-500">Rôles complémentaires</p>
          <p className="mt-0.5 text-xs font-medium text-stone-700">
            {account.extra_roles.length > 0
              ? account.extra_roles.map((r) => EXTRA_ROLE_LABELS[r] ?? r).join(' · ')
              : 'Aucun rôle complémentaire attribué'}
          </p>
        </div>
      </div>

      <div className="mt-3 flex-1">
        <p className="mb-2 text-[11px] font-medium text-stone-500">
          Droits actifs ({activePermissions.length}/{PERMISSION_LABELS.length})
        </p>
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
          {PERMISSION_LABELS.map(({ key, label }) => {
            const granted =
              account.role === 'super_admin' ||
              account.role === 'admin' ||
              Boolean(account.permissions[key])
            return (
              <div
                key={key}
                className={`flex items-center gap-1.5 text-[11px] ${
                  granted ? 'font-medium text-[#1C1917]' : 'text-stone-400'
                }`}
              >
                {granted ? (
                  <Check size={12} className="shrink-0 text-emerald-600" />
                ) : (
                  <Lock size={11} className="shrink-0 text-stone-300" />
                )}
                <span className="truncate">{label}</span>
              </div>
            )
          })}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#F2EFE8] pt-3 text-[11px] text-stone-500">
        <span className="font-mono">
          {isCurrentUser
            ? 'Session active'
            : account.updated_at
              ? `Maj ${formatDateTime(account.updated_at)}`
              : `Créé ${formatDateTime(account.created_at)}`}
        </span>

        {canEdit && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onEdit}
              className="h-8 rounded-lg border border-[#EAE7DF] bg-white px-3 text-[11px] font-semibold text-[#1C1917] transition hover:border-[#C89B2B] hover:text-[#8F6518]"
            >
              Modifier
            </button>
            {pendingDelete ? (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={onCancelDelete}
                  className="h-8 rounded-lg border border-[#EAE7DF] bg-white px-2.5 text-[11px] font-semibold text-stone-600 hover:bg-stone-50"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={onConfirmDelete}
                  className="h-8 rounded-lg bg-rose-600 px-2.5 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  Confirmer
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onRequestDelete}
                aria-label={`Supprimer ${account.email}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#EAE7DF] bg-white text-stone-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  )
}

const INPUT_CLASS =
  'h-10 w-full rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs text-[#1C1917] outline-none focus:border-[#C89B2B] focus:bg-white'
const LABEL_CLASS = 'mb-1 block text-[11px] font-semibold text-stone-700'

export default function RolesPanel({
  sessionToken,
  currentUser,
  canManageRoles,
  canNominateAdmins = false,
  syncTick,
  onNavigate,
  onNotify,
}: RolesPanelProps) {
  const [managers, setManagers] = useState<ManagerAccount[]>([])
  const [missingTables, setMissingTables] = useState<MissingTableDiagnostic[]>([])
  const [availableExtraRoles, setAvailableExtraRoles] = useState<string[]>(
    Object.keys(EXTRA_ROLE_LABELS),
  )
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(canManageRoles)
  const [error, setError] = useState<string | null>(null)
  const [errorHint, setErrorHint] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [saving, setSaving] = useState(false)

  // Unified create form state (preset for either manager or secondary admin)
  const [createPreset, setCreatePreset] = useState<'none' | 'manager' | 'admin_secondary'>('none')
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

  const assignableRoleOptions = useMemo(
    () =>
      canNominateAdmins
        ? ALL_ROLE_OPTIONS
        : ALL_ROLE_OPTIONS.filter((opt) => opt.value === 'gestion'),
    [canNominateAdmins],
  )

  const authHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    }
    if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`
    return headers
  }, [sessionToken])

  const loadManagers = useCallback(async () => {
    if (!canManageRoles) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    setErrorHint(null)
    try {
      const response = await fetch('/api/gestion/managers', {
        method: 'GET',
        cache: 'no-store',
        headers: authHeaders(),
      })
      const payload = (await response.json().catch(() => ({}))) as {
        managers?: ManagerAccount[]
        availableExtraRoles?: string[]
        missingTables?: MissingTableDiagnostic[]
        error?: string
        code?: string | null
        hint?: string | null
      }
      if (!response.ok) {
        const prefix = payload.code ? `[${payload.code}] ` : ''
        setError(`${prefix}${payload.error || `Erreur serveur (HTTP ${response.status}).`}`)
        setErrorHint(
          payload.hint ||
            (response.status === 401 || response.status === 403
              ? 'La vérification serveur a refusé la requête. Assurez-vous d’être connecté avec un compte administrateur autorisé.'
              : response.status === 404
                ? 'Route serveur /api/gestion/managers introuvable sur cet environnement.'
                : null),
        )
        return
      }
      setManagers(Array.isArray(payload.managers) ? payload.managers : [])
      setMissingTables(Array.isArray(payload.missingTables) ? payload.missingTables : [])
      if (Array.isArray(payload.availableExtraRoles) && payload.availableExtraRoles.length > 0) {
        setAvailableExtraRoles(payload.availableExtraRoles)
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Impossible de contacter /api/gestion/managers.',
      )
      setErrorHint('Vérifiez le déploiement de la route /api/gestion/managers et la connexion réseau.')
    } finally {
      setLoading(false)
    }
  }, [authHeaders, canManageRoles])

  useEffect(() => {
    void loadManagers()
  }, [loadManagers, syncTick])

  const filteredManagers = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('fr')
    if (!q) return managers
    return managers.filter((m) =>
      `${m.full_name ?? ''} ${m.email} ${m.role} ${m.extra_roles.join(' ')}`
        .toLocaleLowerCase('fr')
        .includes(q),
    )
  }, [managers, search])

  const currentAccountCard: ManagerAccount | null = currentUser
    ? {
        id: currentUser.id,
        email: currentUser.email,
        full_name: currentUser.fullName,
        role: currentUser.role,
        extra_roles: currentUser.extraRoles,
        permissions: currentUser.permissions,
        is_active: true,
        created_at: null,
        updated_at: null,
      }
    : null

  const openCreatePreset = (preset: 'manager' | 'admin_secondary') => {
    setEditing(null)
    setFeedback(null)
    if (createPreset === preset) {
      setCreatePreset('none')
      return
    }
    setCreatePreset(preset)
    if (preset === 'admin_secondary') {
      setNewRole('admin_secondary')
      setNewExtraRoles(['admin_support'])
      setNewPermissions({ ...DEFAULT_GESTION_PERMISSIONS, manage_products: true })
    } else {
      setNewRole('gestion')
      setNewExtraRoles([])
      setNewPermissions({ ...DEFAULT_GESTION_PERMISSIONS })
    }
  }

  const startEdit = (m: ManagerAccount) => {
    setCreatePreset('none')
    setFeedback(null)
    setEditing(m)
    setEditRole(m.role)
    setEditExtraRoles([...m.extra_roles])
    setEditPermissions({ ...DEFAULT_GESTION_PERMISSIONS, ...m.permissions })
    setEditActive(m.is_active)
    setEditPassword('')
    setEditReason('')
  }

  const toggleExtraRole = (current: string[], role: string, setter: (next: string[]) => void) => {
    setter(current.includes(role) ? current.filter((r) => r !== role) : [...current, role])
  }

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault()
    setFeedback(null)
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
          reason:
            newReason.trim() ||
            (newRole === 'admin_secondary'
              ? 'Nomination d’un administrateur secondaire depuis Sécurité & Gestion'
              : 'Création d’un gestionnaire depuis Sécurité & Gestion'),
        }),
      })
      const payload = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        const msg = payload.error || `Échec création (HTTP ${response.status}).`
        setFeedback({ type: 'error', text: msg })
        onNotify('error', msg)
        return
      }
      const msg =
        newRole === 'admin_secondary'
          ? `Administrateur secondaire ${newEmail.trim()} nommé avec succès.`
          : `Gestionnaire ${newEmail.trim()} créé avec succès.`
      setFeedback({ type: 'success', text: msg })
      onNotify('success', msg)
      setCreatePreset('none')
      setNewEmail('')
      setNewName('')
      setNewPassword('')
      setNewRole('gestion')
      setNewExtraRoles([])
      setNewPermissions({ ...DEFAULT_GESTION_PERMISSIONS })
      setNewReason('')
      await loadManagers()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur réseau lors de la création.'
      setFeedback({ type: 'error', text: msg })
      onNotify('error', msg)
    } finally {
      setSaving(false)
    }
  }

  const handleSaveEdit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!editing) return
    setFeedback(null)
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
          reason: editReason.trim() || 'Mise à jour des droits depuis Sécurité & Gestion',
        }),
      })
      const payload = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        const msg = payload.error || `Échec mise à jour (HTTP ${response.status}).`
        setFeedback({ type: 'error', text: msg })
        onNotify('error', msg)
        return
      }
      const msg = `Rôles et accès mis à jour pour ${editing.email}.`
      setFeedback({ type: 'success', text: msg })
      onNotify('success', msg)
      setEditing(null)
      await loadManagers()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur réseau lors de la mise à jour.'
      setFeedback({ type: 'error', text: msg })
      onNotify('error', msg)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    setFeedback(null)
    setSaving(true)
    try {
      const response = await fetch('/api/gestion/managers', {
        method: 'DELETE',
        headers: authHeaders(),
        body: JSON.stringify({
          id,
          reason: 'Suppression du compte depuis Sécurité & Gestion',
        }),
      })
      const payload = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        const msg = payload.error || `Échec suppression (HTTP ${response.status}).`
        setFeedback({ type: 'error', text: msg })
        onNotify('error', msg)
        return
      }
      const msg = 'Compte supprimé et journalisé.'
      setFeedback({ type: 'success', text: msg })
      onNotify('success', msg)
      setPendingDeleteId(null)
      if (editing?.id === id) setEditing(null)
      await loadManagers()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur réseau lors de la suppression.'
      setFeedback({ type: 'error', text: msg })
      onNotify('error', msg)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Unified Security & Gestion access card */}
      <section className="rounded-2xl border border-[#EAE7DF] bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#E8DEC0] bg-[#FAF7EE] text-[#8F6518]">
              <ShieldCheck size={19} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#1C1917]">Sécurité &amp; Gestion</h2>
              <p className="mt-0.5 text-xs text-stone-500">
                Accès opérationnel Gestion, nomination d’un administrateur secondaire et gestion directe des comptes gestionnaires.
              </p>
            </div>
          </div>

          {canManageRoles && (
            <div className="flex flex-wrap items-center gap-2">
              {canNominateAdmins && (
                <button
                  type="button"
                  onClick={() => openCreatePreset('admin_secondary')}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[#D4AF37] bg-[#FAF7EE] px-3 text-xs font-semibold text-[#8F6518] transition hover:bg-[#F4ECDA]"
                >
                  <UserCog size={14} />
                  <span>Admin secondaire</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => openCreatePreset('manager')}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[#C89B2B] px-3.5 text-xs font-semibold text-white transition hover:bg-[#B28722]"
              >
                <UserPlus size={14} />
                <span>Nouveau gestionnaire</span>
              </button>
            </div>
          )}
        </div>

        {/* Direct Gestion access strip (no second password required once authenticated) */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#F2EFE8] pt-3.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600">
            <CheckCircle2 size={14} className="shrink-0 text-emerald-600" />
            <span>
              {currentUser
                ? `Session active : ${currentUser.email} (${getRoleLabel(currentUser.role)}) — accès direct aux modules sans double mot de passe.`
                : 'Accès direct aux modules opérationnels.'}
            </span>
          </div>
          {onNavigate && (
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'finance', label: 'Lots & Finance' },
                  { id: 'stocks', label: 'Stocks' },
                  { id: 'treasury', label: 'Trésorerie' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#EAE7DF] bg-[#FCFCFB] px-2.5 text-[11px] font-semibold text-[#1C1917] transition hover:border-[#C89B2B] hover:text-[#8F6518]"
                >
                  <span>{item.label}</span>
                  <ArrowRight size={11} className="text-[#C89B2B]" />
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-xs ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <span className="font-medium">{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] font-semibold opacity-70 hover:opacity-100"
          >
            Fermer
          </button>
        </div>
      )}

      {(error || missingTables.length > 0) && (
        <div
          role="alert"
          className="flex flex-col gap-2.5 rounded-2xl border border-[#EAE7DF] bg-white px-4 py-3.5 text-xs sm:flex-row sm:items-start sm:justify-between"
        >
          <div className="flex min-w-0 items-start gap-2.5">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-rose-600" />
            <div className="min-w-0 space-y-1">
              <p className="font-semibold text-[#1C1917]">
                {missingTables.length > 0
                  ? 'Table ou schéma manquant (PGRST205)'
                  : 'Chargement des comptes interrompu'}
              </p>
              {error && <p className="text-stone-700">{error}</p>}
              {errorHint && <p className="text-[11px] text-stone-500">{errorHint}</p>}
              {missingTables.length > 0 && (
                <ul className="space-y-0.5 font-mono text-[11px] text-stone-600">
                  {missingTables.map((m) => (
                    <li key={m.table}>
                      public.{m.table} · {m.code} — {m.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          {canManageRoles && (
            <button
              type="button"
              onClick={() => void loadManagers()}
              disabled={loading}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 self-start rounded-lg border border-[#EAE7DF] bg-white px-3 text-[11px] font-semibold text-[#8F6518] transition hover:border-[#C89B2B] hover:bg-[#FAF7EE] disabled:opacity-60"
            >
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
              <span>Réessayer</span>
            </button>
          )}
        </div>
      )}

      {/* Active manager card when non-admin */}
      {!canManageRoles && currentAccountCard && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <AccountRoleCard account={currentAccountCard} isCurrentUser canEdit={false} />
          <div className="flex flex-col justify-center rounded-2xl border border-[#EAE7DF] bg-white p-5 text-xs text-stone-600">
            <p className="font-bold text-[#1C1917]">Droits opérationnels actifs</p>
            <p className="mt-1.5 leading-relaxed">
              Vos accès aux ventes, stocks, trésorerie, commandes, paiements et investissements sont appliqués directement selon votre profil. La nomination d’administrateurs secondaires et la création de comptes sont réservées à l’administrateur.
            </p>
          </div>
        </div>
      )}

      {/* Unified create form (manager or secondary admin) */}
      {canManageRoles && createPreset !== 'none' && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="space-y-4 rounded-2xl border border-[#DFBE68] bg-white p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
              <Plus size={16} className="text-[#C89B2B]" />
              {createPreset === 'admin_secondary'
                ? 'Nommer un administrateur secondaire'
                : 'Créer un compte gestionnaire'}
            </h3>
            <button
              type="button"
              onClick={() => setCreatePreset('none')}
              aria-label="Fermer"
              className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
            >
              <X size={16} />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="sec-new-email" className={LABEL_CLASS}>
                E-mail *
              </label>
              <input
                id="sec-new-email"
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="compte@domaine.com"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="sec-new-name" className={LABEL_CLASS}>
                Nom complet
              </label>
              <input
                id="sec-new-name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Prénom Nom"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="sec-new-pass" className={LABEL_CLASS}>
                Mot de passe (8+ car.) *
              </label>
              <input
                id="sec-new-pass"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Définir le mot de passe"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="sec-new-role" className={LABEL_CLASS}>
                Rôle attribué *
              </label>
              <select
                id="sec-new-role"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                className={`${INPUT_CLASS} font-medium`}
              >
                {assignableRoleOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-[11px] font-semibold text-stone-600">Rôles complémentaires</p>
            <div className="flex flex-wrap gap-2">
              {availableExtraRoles.map((role) => (
                <label
                  key={role}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                    newExtraRoles.includes(role)
                      ? 'border-[#C89B2B] bg-[#FAF7EE] text-[#8F6518]'
                      : 'border-[#EAE7DF] bg-white text-stone-600 hover:bg-stone-50'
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
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#F0EDE6] bg-[#FCFCFB] px-2.5 py-2 text-[11px] text-stone-700"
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
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[220px] flex-1">
              <label htmlFor="sec-new-reason" className={LABEL_CLASS}>
                Motif d’audit (optionnel)
              </label>
              <input
                id="sec-new-reason"
                type="text"
                value={newReason}
                onChange={(e) => setNewReason(e.target.value)}
                placeholder="Motif de création ou nomination"
                className={INPUT_CLASS}
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#C89B2B] px-4 text-xs font-semibold text-white hover:bg-[#B28722] disabled:opacity-60"
            >
              <Save size={14} />
              <span>{saving ? 'Enregistrement…' : 'Enregistrer'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Edit account form */}
      {canManageRoles && editing && (
        <form
          onSubmit={(e) => void handleSaveEdit(e)}
          className="space-y-4 rounded-2xl border border-[#DFBE68] bg-white p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#1C1917]">
              Modifier les droits : <span className="text-[#8F6518]">{editing.email}</span>
            </h3>
            <button
              type="button"
              onClick={() => setEditing(null)}
              aria-label="Fermer"
              className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
            >
              <X size={16} />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="sec-edit-role" className={LABEL_CLASS}>
                Rôle principal
              </label>
              <select
                id="sec-edit-role"
                value={editRole}
                onChange={(e) => setEditRole(e.target.value)}
                className={`${INPUT_CLASS} font-medium`}
              >
                {assignableRoleOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sec-edit-pass" className={LABEL_CLASS}>
                Nouveau mot de passe (optionnel)
              </label>
              <input
                id="sec-edit-pass"
                type="password"
                minLength={8}
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
                placeholder="Laisser vide pour conserver"
                className={INPUT_CLASS}
              />
            </div>
            <label className="mt-5 inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs font-medium text-stone-700">
              <input
                type="checkbox"
                checked={editActive}
                onChange={(e) => setEditActive(e.target.checked)}
                className="accent-emerald-700"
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
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                    editExtraRoles.includes(role)
                      ? 'border-[#C89B2B] bg-[#FAF7EE] text-[#8F6518]'
                      : 'border-[#EAE7DF] bg-white text-stone-600 hover:bg-stone-50'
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
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#F0EDE6] bg-[#FCFCFB] px-2.5 py-2 text-[11px] text-stone-700"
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
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[220px] flex-1">
              <label htmlFor="sec-edit-reason" className={LABEL_CLASS}>
                Motif d’audit
              </label>
              <input
                id="sec-edit-reason"
                type="text"
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder="Motif de la modification"
                className={INPUT_CLASS}
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#C89B2B] px-4 text-xs font-semibold text-white hover:bg-[#B28722] disabled:opacity-60"
            >
              <Save size={14} />
              <span>{saving ? 'Mise à jour…' : 'Mettre à jour'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Search + accounts list */}
      {canManageRoles && (
        <div className="space-y-3">
          {managers.length > 0 && (
            <label className="relative block sm:max-w-xs">
              <Search
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrer un compte…"
                className="h-9 w-full rounded-xl border border-[#EAE7DF] bg-white pl-8 pr-3 text-xs outline-none focus:border-[#C89B2B]"
              />
            </label>
          )}

          {loading && managers.length === 0 ? (
            <div className="rounded-2xl border border-[#EAE7DF] bg-white px-6 py-10 text-center text-xs text-stone-500">
              Chargement des comptes…
            </div>
          ) : error && managers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#EAE7DF] bg-white px-6 py-8 text-center text-xs text-stone-500">
              Comptes indisponibles tant que la route /api/gestion/managers n’a pas répondu.
            </div>
          ) : filteredManagers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#EAE7DF] bg-white px-6 py-10 text-center text-xs text-stone-500">
              {managers.length === 0
                ? 'Aucun compte enregistré dans public.gestion_managers.'
                : 'Aucun compte ne correspond à cette recherche.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {filteredManagers.map((m) => (
                <AccountRoleCard
                  key={m.id}
                  account={m}
                  isCurrentUser={currentUser?.id === m.id}
                  canEdit={canNominateAdmins || !isAdminRole(m.role)}
                  saving={saving}
                  pendingDelete={pendingDeleteId === m.id}
                  onEdit={() => startEdit(m)}
                  onRequestDelete={() => setPendingDeleteId(m.id)}
                  onCancelDelete={() => setPendingDeleteId(null)}
                  onConfirmDelete={() => void handleDelete(m.id)}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
