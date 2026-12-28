export interface GestionPermissions {
  view_investments: boolean
  confirm_investments: boolean
  view_investors: boolean
  view_orders: boolean
  manage_orders: boolean
  view_payments: boolean
  confirm_training_payments: boolean
  confirm_client_payments: boolean
  confirm_investor_payments: boolean
  manage_dividends: boolean
  /** Strictement false par défaut : réservé à l'administrateur principal. */
  manage_products: boolean
}

export type PermissionKey = keyof GestionPermissions

export type GestionTab =
  | 'dashboard'
  | 'orders'
  | 'payments'
  | 'investments'
  | 'investors'
  | 'logs'

export type GestionLoginMode =
  | 'manager'
  | 'master_code'
  | 'admin_primary'
  | 'admin_secondary'

export type PaymentCategory = 'client' | 'training' | 'investor' | 'dividend'

export type PaymentActionType =
  | 'confirm_payment'
  | 'approve_payment'
  | 'reject_payment'
  | 'share_dividend'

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

export type PaymentTableName =
  | 'orders'
  | 'payments'
  | 'client_payments'
  | 'training_payments'
  | 'formation_payments'
  | 'investments'
  | 'investment_operations'
  | 'share_subscriptions'
  | 'fund_requests'
  | 'dividend_distributions'
  | 'dividends'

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

export interface GestionInvestorAccount {
  id: string
  fullName: string
  email: string | null
  phone: string | null
  status: string
  balanceFcfa: number
  investedFcfa: number
  sharesCount: number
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

export interface GestionExtraPaymentRow {
  id: string
  sourceTable: PaymentTableName
  category: PaymentCategory
  label: string
  party: string
  amountFcfa: number
  method: string
  reference: string | null
  status: string
  date: string | null
  source: string | null
  confirmedBy: string | null
}

export interface GestionPaymentRecord {
  id: string
  recordId: string
  orderCode?: string
  sourceTable: PaymentTableName
  category: PaymentCategory
  kind: 'investment' | 'order' | 'fund_request' | 'training' | 'client' | 'dividend'
  label: string
  party: string
  amountFcfa: number
  method: string
  reference: string | null
  status: string
  date: string | null
  source: string | null
  confirmedBy?: string | null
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
