import type { GestionPermissions, PermissionKey } from './types'

/**
 * Drapeau de contrôle d'accès à /gestion.
 * - false (phase de test actuelle) : accès direct sans mot de passe.
 * - true : active immédiatement l'écran de connexion par e-mail + mot de passe
 *   vérifié côté serveur via /api/gestion/auth/login (scrypt + jeton Bearer).
 * Penser à définir également GESTION_AUTH_REQUIRED=true côté serveur (Vercel).
 */
export const GESTION_AUTH_REQUIRED = false

export const DEFAULT_GESTION_PERMISSIONS: GestionPermissions = {
  view_investments: true,
  confirm_investments: true,
  view_orders: true,
  manage_orders: true,
  view_payments: true,
}

export const PERMISSION_DEFINITIONS: Array<{
  key: PermissionKey
  label: string
  description: string
}> = [
  {
    key: 'view_investments',
    label: 'Voir les investissements',
    description: 'Consulter les souscriptions, messages et preuves de paiement.',
  },
  {
    key: 'confirm_investments',
    label: 'Confirmer / refuser',
    description: 'Valider ou refuser un investissement avec traçabilité directe.',
  },
  {
    key: 'view_orders',
    label: 'Voir les commandes',
    description: 'Consulter les commandes clients et le détail des articles.',
  },
  {
    key: 'manage_orders',
    label: 'Gérer les commandes',
    description: 'Mettre à jour le statut des commandes (en attente, confirmée, livrée…).',
  },
  {
    key: 'view_payments',
    label: 'Voir les paiements',
    description: 'Consulter les flux financiers et demandes de dépôt/retrait.',
  },
]

export const EXTRA_ROLE_DEFINITIONS: Array<{
  key: string
  label: string
  description: string
}> = [
  {
    key: 'finance_auditor',
    label: 'Auditeur financier',
    description: 'Lecture étendue des journaux et rapprochements financiers.',
  },
  {
    key: 'stock_manager',
    label: 'Gestion stock',
    description: 'Droits complémentaires pour le suivi des disponibilités.',
  },
  {
    key: 'admin_support',
    label: 'Support admin',
    description: 'Assistance client et suivi des demandes spéciales.',
  },
  {
    key: 'academy_editor',
    label: 'Éditeur académie',
    description: 'Gestion complémentaire des supports pédagogiques.',
  },
]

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
  if (s === 'confirmed' || s === 'confirme' || s === 'approved' || s === 'validated' || s === 'paid') {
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
