export interface GestionPermissions {
  view_investments: boolean
  confirm_investments: boolean
  view_orders: boolean
  manage_orders: boolean
  view_payments: boolean
}

export type PermissionKey = keyof GestionPermissions

export type GestionTab =
  | 'dashboard'
  | 'investments'
  | 'orders'
  | 'payments'
  | 'logs'
  | 'managers'

export interface GestionManager {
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

export interface GestionSession {
  token: string
  user: {
    id: string
    email: string
    fullName: string | null
    role: string
    extraRoles: string[]
    permissions: GestionPermissions
  }
}

export type InvestmentTableName =
  | 'investments'
  | 'investment_operations'
  | 'share_subscriptions'
  | 'fund_requests'

export interface GestionInvestmentRecord {
  id: string
  sourceTable: InvestmentTableName
  investorName: string
  investorEmail: string | null
  investorPhone: string | null
  title: string
  amountFcfa: number
  sharesCount: number | null
  channel: string | null
  reference: string | null
  proofUrl: string | null
  message: string | null
  status: string
  confirmedBy: string | null
  confirmedAt: string | null
  source: string | null
  decisionNote: string | null
  createdAt: string | null
}

export interface GestionOrderItem {
  sku: string
  quantity: number
  price_fcfa: number
}

export interface GestionOrderRecord {
  id: string
  order_code: string
  customer_name: string
  customer_phone: string
  city: string
  delivery_mode: 'pickup' | 'delivery' | string
  items: GestionOrderItem[]
  total_fcfa: number
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled' | string
  created_at: string | null
}

export interface GestionPaymentRecord {
  id: string
  kind: 'investment' | 'order' | 'fund_request'
  label: string
  party: string
  amountFcfa: number
  method: string
  reference: string | null
  status: string
  date: string | null
  source: string | null
}

export interface GestionAuditLog {
  id: string
  actor_id: string | null
  actor_email: string | null
  actor_role: string | null
  action: string
  entity_type: string
  entity_id: string | null
  source: string
  summary: string
  metadata: Record<string, unknown>
  created_at: string | null
}
