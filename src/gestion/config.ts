import type { GestionPermissions } from './types'

/**
 * Authentification verrouillée par défaut à l'ouverture de /gestion.
 * L'accès exige une connexion e-mail + mot de passe valide vérifiée.
 */
export const GESTION_AUTH_REQUIRED = true

export const GESTION_SESSION_STORAGE_KEY = 'electromen_gestion_session_v1'

export const DEFAULT_GESTION_PERMISSIONS: GestionPermissions = {
  view_investments: false,
  confirm_investments: false,
  view_investors: false,
  view_orders: false,
  manage_orders: false,
  view_payments: false,
  confirm_training_payments: false,
  confirm_client_payments: false,
  confirm_investor_payments: false,
  manage_dividends: false,
  // Strictement désactivé par défaut : seul l'administrateur principal peut l'activer.
  manage_products: false,
}

export function formatFcfa(amount: number): string {
  return `${Math.round(amount || 0).toLocaleString('fr-FR')} FCFA`
}

export function formatDateTime(raw: string | null | undefined): string {
  if (!raw) return '—'
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function normalizeStatus(raw: string | null | undefined): string {
  return (raw ?? '')
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

export function getStatusMeta(status: string): {
  label: string
  className: string
  textClass: string
  group: 'pending' | 'confirmed' | 'rejected' | 'completed'
} {
  const s = normalizeStatus(status)
  if (s === 'distributed' || s === 'shared' || s === 'partage') {
    return {
      label: 'Partagé',
      className: 'bg-sky-50 text-sky-800 border-sky-200',
      textClass: 'text-sky-700',
      group: 'completed',
    }
  }
  if (s === 'partial_paid' || s === 'partiel' || s === 'paiement_partiel') {
    return {
      label: 'Paiement partiel',
      className: 'bg-amber-50 text-amber-800 border-amber-200',
      textClass: 'text-amber-700',
      group: 'pending',
    }
  }
  if (s === 'paid' || s === 'payee' || s === 'paye') {
    return {
      label: 'Payée',
      className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      textClass: 'text-emerald-700',
      group: 'confirmed',
    }
  }
  if (s === 'refunded' || s === 'remboursee' || s === 'rembourse') {
    return {
      label: 'Remboursée',
      className: 'bg-purple-50 text-purple-800 border-purple-200',
      textClass: 'text-purple-700',
      group: 'rejected',
    }
  }
  if (s === 'approved' || s === 'approuve') {
    return {
      label: 'Approuvé',
      className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      textClass: 'text-emerald-700',
      group: 'confirmed',
    }
  }
  if (s === 'confirmed' || s === 'confirme' || s === 'validated') {
    return {
      label: 'Confirmé',
      className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      textClass: 'text-emerald-700',
      group: 'confirmed',
    }
  }
  if (s === 'completed' || s === 'delivered' || s === 'termine' || s === 'livre' || s === 'closed' || s === 'cloturee') {
    return {
      label: s === 'closed' || s === 'cloturee' ? 'Clôturée' : 'Terminé',
      className: 'bg-sky-50 text-sky-800 border-sky-200',
      textClass: 'text-sky-700',
      group: 'completed',
    }
  }
  if (s === 'rejected' || s === 'refuse' || s === 'cancelled' || s === 'canceled' || s === 'annule' || s === 'annulee') {
    return {
      label: s.includes('cancel') || s.includes('annul') ? 'Annulée' : 'Refusé',
      className: 'bg-rose-50 text-rose-800 border-rose-200',
      textClass: 'text-rose-700',
      group: 'rejected',
    }
  }
  return {
    label: 'En attente',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
    textClass: 'text-amber-700',
    group: 'pending',
  }
}
