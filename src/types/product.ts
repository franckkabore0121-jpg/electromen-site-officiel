export interface SpecRow {
  key: string
  value: string
}

export interface Category {
  name: string
  slug: string
}

export interface Product {
  sku: string
  name: string
  brand: string
  category: string
  description: string
  price: number
  stock: number
  image: string
  specs: SpecRow[]
}

export interface CartItem {
  product: Product
  quantity: number
}
