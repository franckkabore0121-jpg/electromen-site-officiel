export interface ProductSpec {
  key: string
  value: string
}

export type SpecRow = ProductSpec

export interface Category {
  id?: string
  name: string
  slug: string
  display_order?: number
  created_at?: string
}

export interface Product {
  id?: string
  sku: string
  name: string
  brand: string
  category: string
  description: string
  price: number
  stock: number
  image: string
  specs: ProductSpec[]
  category_id?: string
  is_active?: boolean
}

export interface ProductRecord extends Product {
  id: string
  category_id: string
  is_active: boolean
}

export interface OrderItem {
  sku: string
  quantity: number
  price_fcfa: number
}

export type OrderStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled'
export type DeliveryMode = 'pickup' | 'delivery'

export interface Order {
  id?: string
  order_code: string
  customer_name: string
  customer_phone: string
  city: string
  delivery_mode: DeliveryMode
  items: OrderItem[]
  total_fcfa: number
  status: OrderStatus
  created_at?: string
}

export interface OrderRecord extends Order {
  id: string
  created_at: string
}

export interface AuditLog {
  id?: string
  admin_email: string
  action: string
  entity: string
  entity_id: string | null
  details: Record<string, unknown>
  created_at?: string
}

export interface AuditLogRecord extends AuditLog {
  id: string
  created_at: string
}

export interface AdminAccessRecord {
  email: string
  role: 'super_admin'
  is_active: boolean
  user_id: string | null
  created_at: string
}

export interface OrderInput {
  customer_name: string
  customer_phone: string
  city: string
  delivery_mode: DeliveryMode
  items: OrderItem[]
  total_fcfa: number
}

export interface ProductWrite {
  id?: string
  sku: string
  name: string
  brand: string
  category_id: string
  price_fcfa: number
  stock: number
  short_description: string
  image_url: string
  specs: ProductSpec[]
  is_active: boolean
}

export interface CartItem {
  product: Product
  quantity: number
}
