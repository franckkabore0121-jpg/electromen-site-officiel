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
  group: 'pending' | 'confirmed' | 'rejected' | 'completed'
} {
  const s = normalizeStatus(status)
  if (s === 'distributed' || s === 'shared' || s === 'partage') {
    return {
      label: 'Partagé',
      className: 'bg-sky-50 text-sky-800 border-sky-200',
      group: 'completed',
    }
  }
  if (s === 'approved' || s === 'approuve') {
    return {
      label: 'Approuvé',
      className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      group: 'confirmed',
    }
  }
  if (s === 'confirmed' || s === 'confirme' || s === 'validated' || s === 'paid') {
    return {
      label: 'Confirmé',
      className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      group: 'confirmed',
    }
  }
  if (s === 'completed' || s === 'delivered' || s === 'termine' || s === 'livre') {
    return {
      label: 'Terminé',
      className: 'bg-sky-50 text-sky-800 border-sky-200',
      group: 'completed',
    }
  }
  if (s === 'rejected' || s === 'refuse' || s === 'cancelled' || s === 'canceled' || s === 'annule') {
    return {
      label: s.includes('cancel') || s.includes('annul') ? 'Annulé' : 'Refusé',
      className: 'bg-rose-50 text-rose-800 border-rose-200',
      group: 'rejected',
    }
  }
  return {
    label: 'En attente',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
    group: 'pending',
  }
}
