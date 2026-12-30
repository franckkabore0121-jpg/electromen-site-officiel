import type { GestionPermissions } from './types'

/**
 * Valeur de repli locale si l'endpoint serveur /api/gestion/auth/status
 * n'est pas joignable. En production, GESTION_AUTH_REQUIRED côté serveur
 * (Vercel) prime toujours sans exposer aucun secret au client.
 */
export const GESTION_AUTH_REQUIRED = false

export const DEFAULT_GESTION_PERMISSIONS: GestionPermissions = {
  view_investments: true,
  confirm_investments: true,
  view_investors: true,
  view_orders: true,
  manage_orders: true,
  view_payments: true,
  confirm_training_payments: true,
  confirm_client_payments: true,
  confirm_investor_payments: true,
  manage_dividends: true,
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
