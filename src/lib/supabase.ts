import { createClient } from '@supabase/supabase-js'
import { categories as localCategories, products as localProducts } from '../data/products'
import type {
  Category,
  Order,
  OrderInput,
  Product,
  ProductSpec,
} from '../types/product'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? ''
const hasSupabaseCredentials =
  supabaseUrl.length > 0 &&
  supabaseAnonKey.length > 0 &&
  !supabaseUrl.startsWith('COLLE_ICI_') &&
  !supabaseAnonKey.startsWith('COLLE_ICI_')

export const supabase =
  hasSupabaseCredentials ? createClient(supabaseUrl, supabaseAnonKey) : null

interface ProductRow {
  id: string
  sku: string
  name: string
  brand: string
  category_id: string
  price_fcfa: number
  stock: number
  short_description: string
  image_url: string
  specs: ProductSpec[] | null
  is_active: boolean
  category: { name: string } | { name: string }[] | null
}

function requireSupabase() {
  if (!supabase) {
    throw new Error('Supabase n’est pas configuré. Vérifiez les deux variables VITE_SUPABASE.')
  }
  return supabase
}

function mapProduct(row: ProductRow): Product {
  const category = Array.isArray(row.category) ? row.category[0] : row.category
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    brand: row.brand,
    category: category?.name ?? '',
    description: row.short_description,
    price: Number(row.price_fcfa),
    stock: row.stock,
    image: row.image_url,
    specs: Array.isArray(row.specs) ? row.specs : [],
    category_id: row.category_id,
    is_active: row.is_active,
  }
}

export async function fetchCategories(): Promise<Category[]> {
  if (!supabase) return localCategories

  const { data, error } = await supabase
    .from('categories')
    .select('id, name, slug, display_order, created_at')
    .order('display_order')
  if (error) throw new Error(`Impossible de charger les catégories : ${error.message}`)
  if (!data?.length) return localCategories
  return (data ?? []) as unknown as Category[]
}

export async function fetchProducts(): Promise<Product[]> {
  if (!supabase) return localProducts

  const query = supabase
    .from('products')
    .select(
      'id, sku, name, brand, category_id, price_fcfa, stock, short_description, image_url, specs, is_active, category:categories(name)',
    )
    .order('name')
    .eq('is_active', true)

  const { data, error } = await query
  if (error) throw new Error(`Impossible de charger les produits : ${error.message}`)
  if (!data?.length) return localProducts
  return ((data ?? []) as unknown as ProductRow[]).map(mapProduct)
}

export async function createOrder(input: OrderInput): Promise<Order> {
  const client = requireSupabase()
  if (input.items.length === 0) throw new Error('La commande doit contenir au moins un article.')

  const order: Order = {
    ...input,
    order_code: `EM-${crypto.randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()}`,
    status: 'pending',
  }
  const { error } = await client.from('orders').insert(order)
  if (error) throw new Error(`Enregistrement impossible : ${error.message}`)
  return order
}
