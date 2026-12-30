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
  id: string
  ref: string
  name: string
  brand: string | null
  category: string
  categoryLabel: string
  domain: string
  subGroup: string | null
  subGroupLabel: string | null
  price: number
  oldPrice: number | null
  image: string
  hasRealPhoto: boolean
  description: string
  details: unknown[]
  specs: ProductSpec[]
  stock: number
  inStock: boolean
  stockStatus: string
  videoUrl: string | null
  isPublished: boolean
  isDraft: boolean
  isFeaturedOnHome: boolean
  isPremium: boolean
  isPromo: boolean
  isNew: boolean
  isNewArrival: boolean
  isFlashSale: boolean
  createdAt: string
  updatedAt: string
  badge: string | null
  badgeStyle: string | null
  images: string[]
  youtubeUrl: string | null
  datasheetUrl: string | null
  pdfUrl: string | null
  homeOrder: number | null
  flashSaleDiscountPercent: number | null
  publishedOnMobile: boolean
  publishedOnWebsite: boolean
  countryCode?: string | null
  isDeleted?: boolean
  deletedAt?: string | null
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

export interface OrderInput {
  customer_name: string
  customer_phone: string
  city: string
  delivery_mode: DeliveryMode
  items: OrderItem[]
  total_fcfa: number
}

export interface CartItem {
  product: Product
  quantity: number
}
