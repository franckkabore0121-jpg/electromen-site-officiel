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

export const PERMISSION_DEFINITIONS: Array<{
  key: PermissionKey
  label: string
  description: string
  restrictedByDefault?: boolean
}> = [
  {
    key: 'view_investors',
    label: 'Consulter les comptes investisseurs',
    description: 'Accéder aux profils, soldes, parts et montants investis des comptes investisseurs.',
  },
  {
    key: 'view_investments',
    label: 'Voir les investissements',
    description: 'Consulter les souscriptions, demandes de fonds et preuves de paiement.',
  },
  {
    key: 'confirm_investments',
    label: 'Confirmer / refuser les investissements',
    description: 'Valider ou refuser une souscription ou une opération d’investissement.',
  },
  {
    key: 'view_orders',
    label: 'Voir les commandes',
    description: 'Consulter les commandes clients et le détail des articles commandés.',
  },
  {
    key: 'manage_orders',
    label: 'Gérer les commandes',
    description: 'Mettre à jour le statut des commandes (en attente, confirmée, terminée, annulée).',
  },
  {
    key: 'view_payments',
    label: 'Voir les paiements',
    description: 'Consulter l’ensemble des flux de paiements et opérations financières.',
  },
  {
    key: 'confirm_training_payments',
    label: 'Confirmer les paiements formations',
    description: 'Valider ou refuser les règlements liés aux formations de l’Académie.',
  },
  {
    key: 'confirm_client_payments',
    label: 'Confirmer les paiements clients',
    description: 'Confirmer ou refuser les paiements des commandes et achats clients.',
  },
  {
    key: 'confirm_investor_payments',
    label: 'Approuver les paiements investisseurs',
    description: 'Confirmer et approuver les dépôts, retraits et règlements des investisseurs.',
  },
  {
    key: 'manage_dividends',
    label: 'Partager les dividendes',
    description: 'Approuver et déclencher la distribution des dividendes aux investisseurs.',
  },
  {
    key: 'manage_products',
    label: 'Catalogue produits (création / édition)',
    description: 'Bloqué par défaut pour les gestionnaires. Réservé à l’administrateur principal sauf autorisation explicite.',
    restrictedByDefault: true,
  },
]

export const EXTRA_ROLE_DEFINITIONS: Array<{
  key: string
  label: string
  description: string
}> = [
  {
    key: 'investor_manager',
    label: 'Suivi investisseurs',
    description: 'Consultation des comptes investisseurs et accompagnement des souscriptions.',
  },
  {
    key: 'training_manager',
    label: 'Gestion formations',
    description: 'Validation des inscriptions et des paiements de formations.',
  },
  {
    key: 'dividend_manager',
    label: 'Dividendes',
    description: 'Approbation et partage des dividendes selon les droits accordés.',
  },
  {
    key: 'finance_auditor',
    label: 'Auditeur financier',
    description: 'Lecture étendue des journaux et rapprochements financiers.',
  },
  {
    key: 'stock_manager',
    label: 'Suivi stock',
    description: 'Consultation complémentaire des disponibilités sans édition du catalogue.',
  },
  {
    key: 'admin_support',
    label: 'Support admin',
    description: 'Assistance client et suivi des demandes spéciales.',
  },
  {
    key: 'academy_editor',
    label: 'Académie',
    description: 'Accompagnement des activités pédagogiques attribuées par l’administrateur.',
  },
]

export function getRoleLabel(roleKey: string): string {
  if (roleKey === 'super_admin' || roleKey === 'admin') return 'Administrateur principal'
  if (roleKey === 'gestion') return 'Gestionnaire'
  const found = EXTRA_ROLE_DEFINITIONS.find((role) => role.key === roleKey)
  return found ? found.label : roleKey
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
