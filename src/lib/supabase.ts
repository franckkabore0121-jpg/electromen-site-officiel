import { createClient } from '@supabase/supabase-js'
import { categories as localCategories, products as localProducts } from '../data/products'
import type {
  AdminAccessRecord,
  AuditLog,
  AuditLogRecord,
  Category,
  Order,
  OrderInput,
  OrderRecord,
  OrderStatus,
  Product,
  ProductRecord,
  ProductSpec,
  ProductWrite,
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
  return (data ?? []) as unknown as Category[]
}

export async function fetchProducts(includeInactive = false): Promise<Product[]> {
  if (!supabase) return localProducts

  let query = supabase
    .from('products')
    .select(
      'id, sku, name, brand, category_id, price_fcfa, stock, short_description, image_url, specs, is_active, category:categories(name)',
    )
    .order('name')
  if (!includeInactive) query = query.eq('is_active', true)

  const { data, error } = await query
  if (error) throw new Error(`Impossible de charger les produits : ${error.message}`)
  return ((data ?? []) as unknown as ProductRow[]).map(mapProduct)
}

export async function fetchAdminProducts(): Promise<ProductRecord[]> {
  const products = await fetchProducts(true)
  return products.map((product) => {
    if (
      !product.id ||
      !product.category_id ||
      typeof product.is_active !== 'boolean'
    ) {
      throw new Error(`Le produit ${product.sku} ne contient pas les champs d’administration requis.`)
    }
    return {
      ...product,
      id: product.id,
      category_id: product.category_id,
      is_active: product.is_active,
    }
  })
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

export async function fetchOrders(): Promise<OrderRecord[]> {
  const { data, error } = await requireSupabase()
    .from('orders')
    .select(
      'id, order_code, customer_name, customer_phone, city, delivery_mode, items, total_fcfa, status, created_at',
    )
    .order('created_at', { ascending: false })
  if (error) throw new Error(`Impossible de charger les commandes : ${error.message}`)
  return (data ?? []) as unknown as OrderRecord[]
}

export async function updateOrderStatus(id: string, status: OrderStatus): Promise<void> {
  const { error } = await requireSupabase()
    .from('orders')
    .update({ status })
    .eq('id', id)
  if (error) throw new Error(`Mise à jour de la commande impossible : ${error.message}`)
}

export async function fetchAuditLogs(): Promise<AuditLogRecord[]> {
  const { data, error } = await requireSupabase()
    .from('audit_logs')
    .select('id, admin_email, action, entity, entity_id, details, created_at')
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) throw new Error(`Impossible de charger le journal d’audit : ${error.message}`)
  return (data ?? []) as unknown as AuditLogRecord[]
}

export async function fetchAdminAccess(): Promise<AdminAccessRecord[]> {
  const { data, error } = await requireSupabase()
    .from('admin_users')
    .select('email, role, is_active, user_id, created_at')
    .order('email')
  if (error) throw new Error(`Impossible de charger les accès administrateur : ${error.message}`)
  return (data ?? []) as unknown as AdminAccessRecord[]
}

export async function upsertAdminAccess(email: string, isActive: boolean): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error('Saisissez une adresse e-mail valide.')
  }
  if (normalizedEmail === 'franckkabore0121@gmail.com') {
    throw new Error('Le compte propriétaire ne peut pas être modifié ici.')
  }

  const { error } = await requireSupabase()
    .from('admin_users')
    .upsert(
      { email: normalizedEmail, role: 'super_admin', is_active: isActive },
      { onConflict: 'email' },
    )
  if (error) throw new Error(`Modification de l’accès administrateur impossible : ${error.message}`)
}

export async function logAdminAccessDenied(): Promise<void> {
  const { error } = await requireSupabase().rpc('log_admin_access_denied')
  if (error) throw new Error(`Journalisation de l’accès refusé impossible : ${error.message}`)
}

export async function upsertProduct(product: ProductWrite): Promise<{ id: string; sku: string }> {
  const client = requireSupabase()
  const { id, ...values } = product
  const result = id
    ? await client.from('products').update(values).eq('id', id).select('id, sku').single()
    : await client.from('products').insert(values).select('id, sku').single()
  if (result.error) throw new Error(`Enregistrement du produit impossible : ${result.error.message}`)
  return result.data as { id: string; sku: string }
}

export async function deleteOrToggleProduct(id: string, isActive: boolean): Promise<void> {
  const { error } = await requireSupabase()
    .from('products')
    .update({ is_active: isActive })
    .eq('id', id)
  if (error) throw new Error(`Modification de la disponibilité impossible : ${error.message}`)
}

export async function logAuditEvent(
  event: Omit<AuditLog, 'id' | 'created_at'>,
): Promise<void> {
  const { error } = await requireSupabase().from('audit_logs').insert(event)
  if (error) throw new Error(`Écriture du journal d’audit impossible : ${error.message}`)
}
