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
  | 'finance'
  | 'orders'
  | 'payments'
  | 'stocks'
  | 'treasury'
  | 'investments'
  | 'investors'
  | 'products'
  | 'roles'
  | 'logs'

export type StockMovementType = 'in' | 'out' | 'reservation' | 'return' | 'damaged'

export interface StockMovementRecord {
  id: string
  boutique: FinanceBoutique
  sku: string
  product_name: string
  movement_type: StockMovementType | string
  quantity: string | number
  lot_id: string | null
  reference: string | null
  reason: string
  created_by: string
  created_at: string | null
}

export interface StockBalanceRow {
  sku: string
  product_name: string
  boutique: string
  qty_in: string
  qty_out: string
  qty_reserved: string
  qty_returned: string
  qty_damaged: string
  available: string
}

export interface StocksOverviewResponse {
  ok: boolean
  boutiquesScope: FinanceBoutique[]
  movements: StockMovementRecord[]
  balances: StockBalanceRow[]
  totals: {
    total_in: string
    total_out: string
    total_reserved: string
    total_returned: string
    total_damaged: string
    net_available: string
  }
  missingTables: MissingTableDiagnostic[]
  error?: string
}

export type TreasuryAccount = 'cash' | 'mobile_money' | 'bank'
export type TreasuryCategory =
  | 'sale_revenue'
  | 'expense'
  | 'capital_in'
  | 'dividend_payout'
  | 'refund'
  | 'internal_transfer'
  | 'other'

export interface TreasuryEntryRecord {
  id: string
  account: TreasuryAccount | string
  direction: 'inflow' | 'outflow' | string
  entry_category: TreasuryCategory | string
  is_internal_transfer: boolean
  transfer_pair_id: string | null
  destination_account: string | null
  boutique: string | null
  operation_id: string | null
  amount_fcfa: string | number
  label: string
  receipt_url: string | null
  receipt_reference: string | null
  idempotency_key: string | null
  reason: string
  created_by: string
  created_at: string | null
}

export interface TreasuryOverviewResponse {
  ok: boolean
  entries: TreasuryEntryRecord[]
  balances: {
    cash: string
    mobile_money: string
    bank: string
    total_liquidity: string
    revenue_excl_transfers: string
    expenses_excl_transfers: string
    internal_transfers_volume: string
  }
  missingTables: MissingTableDiagnostic[]
  error?: string
}

export type FinanceBoutique = 'Électronique' | 'Informatique' | 'Électrotechnique'

export interface MissingTableDiagnostic {
  table: string
  code: string
  message: string
}

export interface FinanceOperation {
  id: string
  code: string
  title: string
  boutique: FinanceBoutique
  status: 'open' | 'closed' | 'withdrawn' | string
  is_loan: false
  capital_invested_fcfa: string | number
  remaining_capital_fcfa: string | number
  cash_collected_fcfa: string | number
  cogs_fcfa: string | number
  expenses_fcfa: string | number
  investor_share_pct: string | number
  override_enabled: boolean
  override_pct: string | number | null
  override_reason: string | null
  net_result_fcfa?: string
  investor_share_fcfa?: string
  loss_imputation_fcfa?: string
  active_share_pct?: string
  is_override_active?: boolean
  created_by: string | null
  created_at: string | null
  updated_at: string | null
}

export interface FinanceLot {
  id: string
  operation_id: string
  boutique: FinanceBoutique
  label: string
  quantity: string | number
  unit_purchase_fcfa: string | number
  transport_fcfa: string | number
  customs_fcfa: string | number
  other_fees_fcfa: string | number
  pricing_coefficient: string | number
  total_landed_cost_fcfa?: string
  unit_landed_cost_fcfa?: string
  selling_price_unit_fcfa?: string
  created_by: string | null
  created_at: string | null
}

export interface FinanceCoefficientSnapshot {
  id: string
  lot_id: string
  old_coefficient: string | number | null
  new_coefficient: string | number
  unit_landed_cost_fcfa: string | number
  selling_price_snapshot_fcfa: string | number
  changed_by: string
  reason: string
  created_at: string | null
}

export interface FinancePayment {
  id: string
  operation_id: string
  investor_id: string | null
  amount_fcfa: string | number
  payment_type: 'capital_in' | 'dividend_payout' | 'early_withdrawal' | 'refund' | 'expense_settlement' | string
  idempotency_key: string
  status: string
  validated_by: string
  reason: string
  created_at: string | null
}

export interface FinanceLedgerEntry {
  id: string
  operation_id: string
  entry_type:
    | 'revenue'
    | 'cogs'
    | 'expense'
    | 'loss_imputation'
    | 'dividend_accrual'
    | 'early_withdrawal'
    | 'correction'
    | 'payment'
    | string
  amount_fcfa: string | number
  related_entry_id: string | null
  reason: string
  created_by: string
  created_at: string | null
}

export interface FinanceSummary {
  operations_count: number
  total_cash_collected_fcfa: string
  total_cogs_fcfa: string
  total_expenses_fcfa: string
  total_net_result_fcfa: string
  total_investor_share_fcfa: string
  total_capital_invested_fcfa: string
  total_remaining_capital_fcfa: string
}

export interface FinanceOverviewResponse {
  ok: boolean
  boutiquesScope: FinanceBoutique[]
  summary: FinanceSummary
  operations: FinanceOperation[]
  lots: FinanceLot[]
  snapshots: FinanceCoefficientSnapshot[]
  payments: FinancePayment[]
  ledger: FinanceLedgerEntry[]
  missingTables: MissingTableDiagnostic[]
  schemaWarnings?: string[]
  error?: string
}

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
  dividendsFcfa: number
  sharesCount: number
  createdAt: string | null
}

export interface GestionOrderItem {
  sku: string
  quantity: number
  price_fcfa: number
  real_cost_fcfa?: number
  product_name?: string
}

export interface GestionCatalogProduct {
  id: string
  sku: string
  name: string
  category: string
  price_fcfa: number | null
  stock: number | null
  description?: string | null
  brand?: string | null
  warranty?: string | null
  image_url?: string | null
  unit?: string | null
  specs?: Record<string, string>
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
  status:
    | 'pending'
    | 'partial_paid'
    | 'paid'
    | 'confirmed'
    | 'completed'
    | 'cancelled'
    | 'refunded'
    | string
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
  reason: string | null
  old_values: Record<string, unknown> | null
  new_values: Record<string, unknown> | null
  metadata: Record<string, unknown>
  created_at: string | null
}
