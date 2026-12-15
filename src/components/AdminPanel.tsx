import {
  ArrowLeft,
  ClipboardList,
  Download,
  FileText,
  LogOut,
  PackagePlus,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import Logo from './Logo'
import {
  deleteOrToggleProduct,
  fetchAdminAccess,
  fetchAdminProducts,
  fetchAuditLogs,
  fetchCategories,
  fetchOrders,
  logAuditEvent,
  logAdminAccessDenied,
  supabase,
  upsertAdminAccess,
  updateOrderStatus as persistOrderStatus,
  upsertProduct,
} from '../lib/supabase'
import type {
  AdminAccessRecord,
  AuditLogRecord,
  Category,
  OrderRecord,
  OrderStatus,
  Product,
  ProductRecord,
  ProductSpec,
  ProductWrite,
} from '../types/product'

const authorizedEmail = 'franckkabore0121@gmail.com'

interface AdminPanelProps {
  products: Product[]
  onExit: () => void
}

type CategoryRow = Category & { id: string }
type ProductRow = ProductRecord
type OrderRow = OrderRecord
type AuditRow = AuditLogRecord

interface NewProductForm {
  sku: string
  name: string
  brand: string
  category_id: string
  price_fcfa: string
  stock: string
  short_description: string
  image_url: string
  specs: string
}

type AdminTab = 'products' | 'orders' | 'audit' | 'access'

interface AdminAuthorization {
  email: string
  userId: string
}

const emptyProductForm: NewProductForm = {
  sku: '',
  name: '',
  brand: '',
  category_id: '',
  price_fcfa: '',
  stock: '',
  short_description: '',
  image_url: '',
  specs: '[]',
}

const lockoutStorageKey = 'electromen-admin-login-lockout-v1'
const loginWindowMs = 15 * 60 * 1000
const loginLockoutMs = 15 * 60 * 1000
const maxLoginAttempts = 5

interface LoginLockout {
  failures: number
  windowStartedAt: number
  lockedUntil: number
}

function readLoginLockout(): LoginLockout {
  try {
    const stored = localStorage.getItem(lockoutStorageKey)
    if (!stored) return { failures: 0, windowStartedAt: 0, lockedUntil: 0 }
    const parsed: unknown = JSON.parse(stored)
    if (
      parsed &&
      typeof parsed === 'object' &&
      'failures' in parsed &&
      'windowStartedAt' in parsed &&
      'lockedUntil' in parsed &&
      typeof parsed.failures === 'number' &&
      typeof parsed.windowStartedAt === 'number' &&
      typeof parsed.lockedUntil === 'number'
    ) {
      return {
        failures: parsed.failures,
        windowStartedAt: parsed.windowStartedAt,
        lockedUntil: parsed.lockedUntil,
      }
    }
  } catch (error) {
    console.error('Impossible de lire la durée de verrouillage administrateur.', error)
  }
  return { failures: 0, windowStartedAt: 0, lockedUntil: 0 }
}

function saveLoginLockout(lockout: LoginLockout) {
  try {
    localStorage.setItem(lockoutStorageKey, JSON.stringify(lockout))
  } catch (error) {
    console.error('Impossible de mémoriser le verrouillage administrateur.', error)
  }
}

function parseProductSpecs(value: string): ProductSpec[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(value)
  } catch {
    throw new Error('Les caractéristiques doivent être un tableau JSON valide.')
  }
  if (
    !Array.isArray(parsed) ||
    parsed.some(
      (spec) =>
        !spec ||
        typeof spec !== 'object' ||
        typeof spec.key !== 'string' ||
        typeof spec.value !== 'string' ||
        !spec.key.trim(),
    )
  ) {
    throw new Error('Chaque caractéristique doit contenir une clé et une valeur textuelles.')
  }
  return parsed
}

function formatFcfa(amount: number) {
  return `${Number(amount).toLocaleString('fr-FR')} FCFA`
}

function formatDate(value: string) {
  return new Date(value).toLocaleString('fr-FR')
}

function cleanPdfText(value: unknown) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ')
}

async function downloadPdf(title: string, rows: string[][], filename: string) {
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ orientation: 'landscape' })
  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  const margin = 14
  const widths = rows[0]?.map(() => (pageWidth - margin * 2) / Math.max(rows[0].length, 1)) ?? []
  let y = 30

  const drawHeader = () => {
    pdf.setFillColor(10, 10, 10)
    pdf.rect(0, 0, pageWidth, 22, 'F')
    pdf.setTextColor(212, 175, 55)
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(14)
    pdf.text('ELECTRO-MEN', margin, 14)
    pdf.setTextColor(255, 255, 255)
    pdf.setFontSize(10)
    pdf.text(cleanPdfText(title), pageWidth - margin, 14, { align: 'right' })
    pdf.setTextColor(10, 10, 10)
  }

  drawHeader()
  rows.forEach((row, rowIndex) => {
    const cells = row.map((cell, index) =>
      pdf.splitTextToSize(cleanPdfText(cell), Math.max(widths[index] - 6, 12)),
    )
    const rowHeight = Math.max(9, ...cells.map((cell) => cell.length * 4 + 4))
    if (y + rowHeight > pageHeight - margin) {
      pdf.addPage()
      drawHeader()
      y = 30
    }
    if (rowIndex === 0) {
      pdf.setFillColor(212, 175, 55)
      pdf.rect(margin, y - 5, pageWidth - margin * 2, rowHeight, 'F')
      pdf.setFont('helvetica', 'bold')
    } else {
      pdf.setFillColor(255, 255, 255)
      pdf.rect(margin, y - 5, pageWidth - margin * 2, rowHeight, 'F')
      pdf.setFont('helvetica', 'normal')
    }
    cells.forEach((cell, index) => pdf.text(cell, margin + 3 + widths.slice(0, index).reduce((sum, width) => sum + width, 0), y))
    y += rowHeight
  })

  pdf.save(filename)
}

export default function AdminPanel({ products: fallbackProducts, onExit }: AdminPanelProps) {
  const [email, setEmail] = useState(authorizedEmail)
  const [password, setPassword] = useState('')
  const [adminEmail, setAdminEmail] = useState<string | null>(null)
  const [adminUserId, setAdminUserId] = useState<string | null>(null)
  const [accessDenied, setAccessDenied] = useState(false)
  const [activeTab, setActiveTab] = useState<AdminTab>('products')
  const [lowStockOnly, setLowStockOnly] = useState(false)
  const [productRows, setProductRows] = useState<ProductRow[]>([])
  const [categories, setCategories] = useState<CategoryRow[]>([])
  const [orders, setOrders] = useState<OrderRow[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([])
  const [adminAccessRows, setAdminAccessRows] = useState<AdminAccessRecord[]>([])
  const [newAdminEmail, setNewAdminEmail] = useState('')
  const [newProduct, setNewProduct] = useState<NewProductForm>(emptyProductForm)
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [lockedUntil, setLockedUntil] = useState(() => readLoginLockout().lockedUntil)
  const [lockoutNow, setLockoutNow] = useState(Date.now())

  useEffect(() => {
    if (lockedUntil <= Date.now()) return
    const timer = window.setInterval(() => {
      const now = Date.now()
      setLockoutNow(now)
      if (now >= lockedUntil) window.clearInterval(timer)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [lockedUntil])

  const recordFailedLogin = () => {
    const now = Date.now()
    const previous = readLoginLockout()
    const windowStartedAt =
      previous.windowStartedAt && now - previous.windowStartedAt < loginWindowMs
        ? previous.windowStartedAt
        : now
    const failures = now - windowStartedAt < loginWindowMs ? previous.failures + 1 : 1
    const next = {
      failures,
      windowStartedAt,
      lockedUntil: failures >= maxLoginAttempts ? now + loginLockoutMs : 0,
    }
    saveLoginLockout(next)
    setLockedUntil(next.lockedUntil)
    setLockoutNow(now)
  }

  const clearLoginLockout = () => {
    const emptyLockout = { failures: 0, windowStartedAt: 0, lockedUntil: 0 }
    saveLoginLockout(emptyLockout)
    setLockedUntil(0)
  }

  const verifyAdmin = useCallback(async (
    user: { id: string; email?: string } | null,
  ): Promise<AdminAuthorization | null> => {
    const normalizedEmail = user?.email?.trim().toLowerCase()
    if (!supabase || !user || !normalizedEmail) return null
    const { data, error } = await supabase
      .from('admin_users')
      .select('email, role, user_id, is_active')
      .eq('email', normalizedEmail)
      .eq('role', 'super_admin')
      .eq('is_active', true)
      .maybeSingle()
    if (error) throw error
    if (
      data?.email?.toLowerCase() !== normalizedEmail ||
      data.role !== 'super_admin' ||
      data.is_active !== true ||
      (data.user_id && data.user_id !== user.id)
    ) {
      return null
    }
    return {
      email: normalizedEmail,
      userId: user.id,
    }
  }, [])

  const denyAccess = useCallback(async (client: NonNullable<typeof supabase>) => {
    let auditErrorMessage = ''
    try {
      await logAdminAccessDenied()
    } catch (error) {
      auditErrorMessage = error instanceof Error ? error.message : 'Journalisation impossible.'
    }

    let signOutErrorMessage = ''
    const { error } = await client.auth.signOut()
    if (error) {
      signOutErrorMessage = error.message
    }

    setAdminEmail(null)
    setAdminUserId(null)
    setAccessDenied(true)
    const failures = [auditErrorMessage, signOutErrorMessage].filter(Boolean)
    setErrorMessage(
      failures.length
        ? `Accès refusé. ${failures.join(' ')}`
        : 'Accès refusé : ce compte ne dispose pas d’un rôle super_admin actif.',
    )
  }, [])

  const loadAdminData = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setErrorMessage('')
    try {
      const [categoryData, productData, orderData, auditData] = await Promise.all([
        fetchCategories(),
        fetchAdminProducts(),
        fetchOrders(),
        fetchAuditLogs(),
      ])
      const accessData = adminEmail === authorizedEmail ? await fetchAdminAccess() : []
      const adminCategories = categoryData.map((category) => {
        if (!category.id) throw new Error(`L’identifiant de la catégorie ${category.name} est manquant.`)
        return { ...category, id: category.id }
      })
      setCategories(adminCategories)
      setProductRows(productData)
      setOrders(orderData)
      setAuditLogs(auditData)
      setAdminAccessRows(accessData)
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Impossible de charger les données administrateur.')
    } finally {
      setLoading(false)
    }
  }, [adminEmail])

  useEffect(() => {
    const client = supabase
    if (!client) return
    let active = true
    const checkSession = async () => {
      const { data, error } = await client.auth.getSession()
      if (!active) return
      if (error) {
        setErrorMessage(error.message)
        return
      }
      const sessionUser = data.session?.user ?? null
      try {
        if (sessionUser) {
          const authorization = await verifyAdmin(sessionUser)
          if (!active) return
          if (authorization) {
            setAccessDenied(false)
            setAdminEmail(authorization.email)
            setAdminUserId(authorization.userId)
          } else {
            await denyAccess(client)
          }
        }
      } catch (error) {
        if (active) setErrorMessage(error instanceof Error ? error.message : 'Vérification administrateur impossible.')
      }
    }
    void checkSession()
    const { data: authListener } = client.auth.onAuthStateChange((_event, session) => {
      const user = session?.user
      if (!user || (adminUserId !== null && user.id !== adminUserId)) {
        setAdminEmail(null)
        setAdminUserId(null)
      }
    })
    return () => {
      active = false
      authListener.subscription.unsubscribe()
    }
  }, [adminUserId, denyAccess, verifyAdmin])

  useEffect(() => {
    const client = supabase
    if (!adminEmail || !client) return

    let active = true
    let isChecking = false
    const checkAuthorization = async () => {
      if (isChecking) return
      isChecking = true
      try {
        const { data, error } = await client.auth.getUser()
        if (error) throw error
        const authorization = await verifyAdmin(data.user)
        if (!authorization && active) await denyAccess(client)
      } catch (error) {
        if (active) {
          setAdminEmail(null)
          setAdminUserId(null)
          setErrorMessage(
            error instanceof Error
              ? `Vérification des droits impossible; accès suspendu. ${error.message}`
              : 'Vérification des droits impossible; accès suspendu.',
          )
        }
      } finally {
        isChecking = false
      }
    }

    const interval = window.setInterval(() => void checkAuthorization(), 30_000)
    window.addEventListener('focus', checkAuthorization)
    return () => {
      active = false
      window.clearInterval(interval)
      window.removeEventListener('focus', checkAuthorization)
    }
  }, [adminEmail, denyAccess, verifyAdmin])

  useEffect(() => {
    if (adminEmail) void loadAdminData()
  }, [adminEmail, loadAdminData])

  const writeAuditLog = async (action: string, entity: string, entityId: string, details: Record<string, unknown>) => {
    if (!supabase || !adminEmail) throw new Error('Session administrateur indisponible.')
    await logAuditEvent({
      admin_email: adminEmail,
      action,
      entity,
      entity_id: entityId,
      details,
    })
  }

  const handleAdminAccessChange = async (targetEmail: string, isActive: boolean) => {
    const normalizedEmail = targetEmail.trim().toLowerCase()
    if (adminEmail !== authorizedEmail) {
      setErrorMessage('Seul le propriétaire peut gérer les accès administrateur.')
      return
    }
    if (normalizedEmail === authorizedEmail) {
      setErrorMessage('Le compte propriétaire ne peut pas être révoqué.')
      return
    }

    setSubmitting(true)
    setErrorMessage('')
    setMessage('')
    try {
      await upsertAdminAccess(normalizedEmail, isActive)
      await writeAuditLog(isActive ? 'grant_access' : 'revoke_access', 'admin_user', normalizedEmail, {
        email: normalizedEmail,
        role: 'super_admin',
        is_active: isActive,
      })
      setNewAdminEmail('')
      setMessage(
        isActive
          ? `Accès super_admin activé pour ${normalizedEmail}.`
          : `Accès révoqué pour ${normalizedEmail}.`,
      )
      await loadAdminData()
    } catch (error) {
      const failure =
        error instanceof Error ? error.message : 'Modification de l’accès impossible.'
      await loadAdminData()
      setErrorMessage((current) => [failure, current].filter(Boolean).join(' '))
    } finally {
      setSubmitting(false)
    }
  }

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMessage('')
    setMessage('')
    setAccessDenied(false)
    if (!supabase) {
      setErrorMessage('Supabase n’est pas configuré. Vérifiez VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY.')
      return
    }
    if (lockedUntil > Date.now()) {
      setErrorMessage('Trop de tentatives. Réessayez après la fin du verrouillage.')
      return
    }
    setSubmitting(true)
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      })
      if (error) throw error
      const authorization = await verifyAdmin(data.user)
      if (!authorization) {
        setPassword('')
        await denyAccess(supabase)
        return
      }
      clearLoginLockout()
      setAdminEmail(authorization.email)
      setAdminUserId(authorization.userId)
      setPassword('')
    } catch (error) {
      recordFailedLogin()
      setErrorMessage(error instanceof Error ? error.message : 'Connexion refusée.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleLogout = async () => {
    try {
      if (supabase) {
        const { error } = await supabase.auth.signOut()
        if (error) throw error
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Déconnexion impossible.')
    } finally {
      setAdminEmail(null)
      setAdminUserId(null)
      setProductRows([])
      setOrders([])
      setAuditLogs([])
      setAdminAccessRows([])
      setActiveTab('products')
      setAccessDenied(false)
    }
  }

  const handleProductUpdate = async (
    product: ProductRow,
    patch: Partial<
      Pick<
        ProductRow,
        | 'name'
        | 'brand'
        | 'category_id'
        | 'description'
        | 'image'
        | 'price'
        | 'stock'
        | 'is_active'
        | 'specs'
      >
    >,
  ) => {
    if (!supabase) return
    setErrorMessage('')
    try {
      const productWrite: ProductWrite = {
        id: product.id,
        sku: product.sku,
        name: patch.name ?? product.name,
        brand: patch.brand ?? product.brand,
        category_id: patch.category_id ?? product.category_id,
        price_fcfa: patch.price ?? product.price,
        stock: patch.stock ?? product.stock,
        short_description: patch.description ?? product.description,
        image_url: patch.image ?? product.image,
        specs: patch.specs ?? product.specs,
        is_active: patch.is_active ?? product.is_active,
      }
      await upsertProduct({ ...productWrite, is_active: product.is_active })
      if (patch.is_active !== undefined && patch.is_active !== product.is_active) {
        await deleteOrToggleProduct(product.id, patch.is_active)
      }
      await writeAuditLog('update', 'product', product.id, { sku: product.sku, ...patch })
      setMessage(`Produit ${product.sku} mis à jour.`)
      await loadAdminData()
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Mise à jour impossible.')
    }
  }

  const handleAddProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase) return
    setSubmitting(true)
    setErrorMessage('')
    setMessage('')
    try {
      const formData: ProductWrite = {
        sku: newProduct.sku.trim().toUpperCase(),
        name: newProduct.name.trim(),
        brand: newProduct.brand.trim(),
        category_id: newProduct.category_id,
        price_fcfa: Number(newProduct.price_fcfa),
        stock: Number(newProduct.stock),
        short_description: newProduct.short_description.trim(),
        image_url: newProduct.image_url.trim(),
        specs: parseProductSpecs(newProduct.specs),
        is_active: true,
      }
      const data = await upsertProduct(formData)
      await writeAuditLog('create', 'product', data.id, { sku: data.sku, name: formData.name })
      setNewProduct(emptyProductForm)
      setMessage(`Produit ${data.sku} ajouté au catalogue.`)
      await loadAdminData()
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Ajout du produit impossible.')
    } finally {
      setSubmitting(false)
    }
  }

  const updateOrderStatus = async (order: OrderRow, status: OrderStatus) => {
    if (!supabase) return
    setErrorMessage('')
    try {
      await persistOrderStatus(order.id, status)
      await writeAuditLog('update', 'order', order.id, { order_code: order.order_code, status })
      setMessage(`Commande ${order.order_code} mise à jour.`)
      await loadAdminData()
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Mise à jour de la commande impossible.')
    }
  }

  const exportCatalog = async () => {
    const rows = [
      ['SKU', 'Produit', 'Marque', 'Catégorie', 'Prix', 'Stock', 'État', 'Caractéristiques'],
      ...productRows.map((product) => [
        product.sku,
        product.name,
        product.brand,
        product.category,
        formatFcfa(product.price),
        String(product.stock),
        product.is_active ? 'Actif' : 'Inactif',
        JSON.stringify(product.specs),
      ]),
    ]
    try {
      await downloadPdf('Catalogue officiel', rows, 'electro-men-catalogue.pdf')
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Export du catalogue impossible.')
    }
  }

  const exportAudit = async () => {
    const rows = [
      ['Date', 'Administrateur', 'Action', 'Entité', 'Référence', 'Détails'],
      ...auditLogs.map((entry) => [
        formatDate(entry.created_at),
        entry.admin_email,
        entry.action,
        entry.entity,
        entry.entity_id ?? '',
        JSON.stringify(entry.details),
      ]),
    ]
    try {
      await downloadPdf('Journal d’audit', rows, 'electro-men-journal-audit.pdf')
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Export du journal impossible.')
    }
  }

  const tabButtonClass = (tab: AdminTab) =>
    `inline-flex items-center gap-2 border-b-2 px-3 py-3 text-sm font-semibold ${activeTab === tab ? 'border-gold text-neutral-950' : 'border-transparent text-neutral-800 hover:text-neutral-950'}`
  const inputClass = 'mt-1 w-full rounded-md border border-neutral-800/20 bg-white px-3 py-2 text-sm text-neutral-950 outline-none focus:border-gold focus:ring-2 focus:ring-gold/20'
  const buttonClass = 'inline-flex items-center justify-center gap-2 rounded-md bg-neutral-950 px-3 py-2 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50'
  const isLockedOut = lockedUntil > lockoutNow
  const lockoutSeconds = Math.ceil(Math.max(0, lockedUntil - lockoutNow) / 1000)
  const lowStockCount = productRows.filter((product) => product.stock <= 3).length
  const displayedProducts = lowStockOnly
    ? productRows.filter((product) => product.stock <= 3)
    : productRows
  const estimatedRevenue = orders.reduce(
    (total, order) => total + (order.status === 'cancelled' ? 0 : Number(order.total_fcfa)),
    0,
  )

  return (
    <main className="min-h-screen bg-white text-neutral-950">
      <header className="border-b border-neutral-800/15 bg-neutral-950 text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Logo />
            <div>
              <h1 className="text-lg font-bold">Administration</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {adminEmail && <span className="hidden text-xs text-white/75 sm:inline">{adminEmail}</span>}
            {adminEmail ? (
              <button type="button" className="inline-flex items-center gap-2 rounded-md border border-white/25 px-3 py-2 text-sm hover:border-gold hover:text-gold" onClick={() => void handleLogout()}>
                <LogOut size={16} /> Déconnexion
              </button>
            ) : (
              <button type="button" className="inline-flex items-center gap-2 rounded-md border border-white/25 px-3 py-2 text-sm hover:border-gold hover:text-gold" onClick={onExit}>
                <ArrowLeft size={16} /> Retour au site
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {accessDenied && (
          <section role="alert" className="mx-auto mt-8 max-w-xl border border-gold bg-white p-6 text-neutral-950">
            <h2 className="text-xl font-bold">Accès refusé</h2>
            <p className="mt-2 text-sm">Ce compte n’a pas de droit super_admin actif. Le panneau d’administration reste inaccessible.</p>
            {errorMessage && <p className="mt-3 border-l-2 border-gold pl-3 text-sm">{errorMessage}</p>}
          </section>
        )}
        {errorMessage && !accessDenied && <p role="alert" className="mb-4 rounded-md border border-neutral-950 bg-white px-4 py-3 text-sm text-neutral-950">{errorMessage}</p>}
        {message && <p role="status" className="mb-4 rounded-md border border-gold bg-white px-4 py-3 text-sm text-neutral-950">{message}</p>}

        {!adminEmail ? (
          <section className="mx-auto mt-8 max-w-md border border-neutral-800/15 bg-white p-6 sm:p-8">
            <div className="mb-5 flex size-11 items-center justify-center rounded-md bg-neutral-950 text-gold"><ShieldCheck size={22} /></div>
            <h2 className="text-xl font-bold">Connexion administrateur</h2>
            <p className="mt-1 text-sm text-neutral-800">Accès réservé au propriétaire ou aux comptes super_admin actifs.</p>
            {!supabase && <p className="mt-3 text-sm text-neutral-800">Supabase indisponible. {fallbackProducts.length} références locales ne donnent pas accès à l’administration.</p>}
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <label className="block text-sm font-semibold">Adresse e-mail
                <input className={inputClass} type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
              </label>
              <label className="block text-sm font-semibold">Mot de passe
                <input className={inputClass} type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
              </label>
              {isLockedOut && (
                <p role="status" className="text-sm text-neutral-800">
                  Connexion verrouillée. Réessayez dans {Math.floor(lockoutSeconds / 60)} min {lockoutSeconds % 60} s.
                </p>
              )}
              <button className={`${buttonClass} w-full`} type="submit" disabled={submitting || !supabase || isLockedOut}>{submitting ? 'Connexion…' : isLockedOut ? 'Connexion verrouillée' : 'Se connecter'}</button>
            </form>
          </section>
        ) : (
          <>
            <section className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Indicateurs clés">
              <div className="border border-neutral-800/15 bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-neutral-800">Total produits</p>
                <p className="mt-2 text-2xl font-bold text-neutral-950">{productRows.length}</p>
              </div>
              <div className="border border-gold/50 bg-gold/10 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-neutral-950">Stock faible (≤ 3)</p>
                <p className="mt-2 text-2xl font-bold text-neutral-950">{lowStockCount}</p>
              </div>
              <div className="border border-neutral-800/15 bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-neutral-800">Commandes reçues</p>
                <p className="mt-2 text-2xl font-bold text-neutral-950">{orders.length}</p>
              </div>
              <div className="border border-neutral-800/15 bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-neutral-800">CA estimé</p>
                <p className="mt-2 text-2xl font-bold text-neutral-950">{formatFcfa(estimatedRevenue)}</p>
                <p className="mt-1 text-xs text-neutral-800">Hors commandes annulées</p>
              </div>
            </section>

            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800/15">
              <nav className="flex flex-wrap gap-1" aria-label="Sections administrateur">
                <button className={tabButtonClass('products')} onClick={() => setActiveTab('products')}><PackagePlus size={16} /> Produits</button>
                <button className={tabButtonClass('orders')} onClick={() => setActiveTab('orders')}><ClipboardList size={16} /> Commandes</button>
                <button className={tabButtonClass('audit')} onClick={() => setActiveTab('audit')}><FileText size={16} /> Journal d’audit</button>
                {adminEmail === authorizedEmail && (
                  <button className={tabButtonClass('access')} onClick={() => setActiveTab('access')}>
                    <ShieldCheck size={16} /> Gestion des accès
                  </button>
                )}
              </nav>
              <button type="button" onClick={() => void loadAdminData()} className="mb-2 inline-flex items-center gap-2 rounded-md border border-neutral-800/20 px-3 py-2 text-sm font-semibold hover:border-gold" disabled={loading}>
                <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Actualiser
              </button>
            </div>

            {activeTab === 'products' && (
              <section className="pt-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div><h2 className="text-lg font-bold">Catalogue produits</h2><p className="text-sm text-neutral-800">{displayedProducts.length} sur {productRows.length} références · prix en FCFA</p></div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      aria-pressed={lowStockOnly}
                      onClick={() => setLowStockOnly((current) => !current)}
                      className={`inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-semibold transition ${
                        lowStockOnly
                          ? 'border-gold bg-gold/15 text-neutral-950'
                          : 'border-neutral-800/20 text-neutral-800 hover:border-gold'
                      }`}
                    >
                      Stock faible ≤ 3 ({lowStockCount})
                    </button>
                    <button type="button" className={buttonClass} onClick={exportCatalog}><Download size={16} /> Exporter le catalogue PDF</button>
                  </div>
                </div>
                <form onSubmit={handleAddProduct} className="mb-6 border border-neutral-800/15 p-4">
                  <h3 className="mb-3 flex items-center gap-2 font-bold"><PackagePlus size={17} className="text-gold" /> Ajouter un produit</h3>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="text-xs font-semibold">SKU<input className={inputClass} required value={newProduct.sku} onChange={(event) => setNewProduct({ ...newProduct, sku: event.target.value })} /></label>
                    <label className="text-xs font-semibold">Nom<input className={inputClass} required value={newProduct.name} onChange={(event) => setNewProduct({ ...newProduct, name: event.target.value })} /></label>
                    <label className="text-xs font-semibold">Marque<input className={inputClass} required value={newProduct.brand} onChange={(event) => setNewProduct({ ...newProduct, brand: event.target.value })} /></label>
                    <label className="text-xs font-semibold">Catégorie<select className={inputClass} required value={newProduct.category_id} onChange={(event) => setNewProduct({ ...newProduct, category_id: event.target.value })}><option value="">Sélectionner</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
                    <label className="text-xs font-semibold">Prix FCFA<input className={inputClass} type="number" min="0" step="1" required value={newProduct.price_fcfa} onChange={(event) => setNewProduct({ ...newProduct, price_fcfa: event.target.value })} /></label>
                    <label className="text-xs font-semibold">Stock<input className={inputClass} type="number" min="0" step="1" required value={newProduct.stock} onChange={(event) => setNewProduct({ ...newProduct, stock: event.target.value })} /></label>
                    <label className="text-xs font-semibold sm:col-span-2">Description courte<input className={inputClass} required value={newProduct.short_description} onChange={(event) => setNewProduct({ ...newProduct, short_description: event.target.value })} /></label>
                    <label className="text-xs font-semibold sm:col-span-2 lg:col-span-4">URL de l’image<input className={inputClass} type="url" required value={newProduct.image_url} onChange={(event) => setNewProduct({ ...newProduct, image_url: event.target.value })} /></label>
                    <label className="text-xs font-semibold sm:col-span-2 lg:col-span-4">Caractéristiques techniques (JSON)<textarea className={`${inputClass} min-h-24 font-mono`} required placeholder={'[{"key":"Processeur","value":"Intel"}]'} value={newProduct.specs} onChange={(event) => setNewProduct({ ...newProduct, specs: event.target.value })} /></label>
                  </div>
                  <button className={`${buttonClass} mt-4`} type="submit" disabled={submitting || categories.length === 0}>{submitting ? 'Enregistrement…' : 'Ajouter au catalogue'}</button>
                </form>

                <div className="overflow-x-auto border border-neutral-800/15">
                  <table className="w-full min-w-[1050px] text-left text-sm">
                    <thead className="bg-neutral-950 text-white"><tr><th className="px-3 py-3">Produit</th><th className="px-3 py-3">Catégorie</th><th className="px-3 py-3">Prix FCFA</th><th className="px-3 py-3">Stock</th><th className="px-3 py-3">Caractéristiques JSON</th><th className="px-3 py-3">État</th><th className="px-3 py-3">Action</th></tr></thead>
                    <tbody>{displayedProducts.map((product) => {
                      return <ProductAdminRow key={product.id} product={product} categories={categories} onSave={handleProductUpdate} />
                    })}</tbody>
                  </table>
                  {!loading && displayedProducts.length === 0 && <p className="p-6 text-center text-sm text-neutral-800">{lowStockOnly ? 'Aucun produit à stock faible.' : 'Aucun produit trouvé.'}</p>}
                </div>
              </section>
            )}

            {activeTab === 'orders' && (
              <section className="pt-5">
                <h2 className="mb-4 text-lg font-bold">Commandes <span className="text-sm font-normal text-neutral-800">({orders.length})</span></h2>
                <div className="space-y-3">{orders.map((order) => (
                  <article key={order.id} className="border border-neutral-800/15 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div><p className="font-bold">{order.order_code} <span className="font-normal text-neutral-800">· {formatDate(order.created_at)}</span></p><p className="mt-1 text-sm">{order.customer_name} · {order.customer_phone} · {order.city}</p><p className="text-xs text-neutral-800">{order.delivery_mode === 'pickup' ? 'Retrait' : 'Livraison'} · {order.items?.map((item) => `${item.sku} × ${item.quantity}`).join(', ')}</p></div>
                      <div className="flex items-center gap-3"><strong className="whitespace-nowrap">{formatFcfa(order.total_fcfa)}</strong><select aria-label={`Statut ${order.order_code}`} className="rounded-md border border-neutral-800/20 bg-white px-2 py-2 text-sm focus:border-gold focus:outline-none" value={order.status} onChange={(event) => {
                        const status = event.target.value
                        if (status === 'pending' || status === 'confirmed' || status === 'completed' || status === 'cancelled') {
                          void updateOrderStatus(order, status)
                        }
                      }}><option value="pending">En attente</option><option value="confirmed">Confirmée</option><option value="completed">Terminée</option><option value="cancelled">Annulée</option></select></div>
                    </div>
                  </article>
                ))}</div>
                {!loading && orders.length === 0 && <p className="border border-neutral-800/15 p-8 text-center text-sm text-neutral-800">Aucune commande enregistrée.</p>}
              </section>
            )}

            {activeTab === 'audit' && (
              <section className="pt-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">Journal d’audit</h2><p className="text-sm text-neutral-800">Les 200 actions les plus récentes</p></div><button type="button" className={buttonClass} onClick={exportAudit}><Download size={16} /> Exporter l’audit PDF</button></div>
                <div className="overflow-x-auto border border-neutral-800/15">
                  <table className="w-full min-w-[720px] text-left text-sm"><thead className="bg-neutral-950 text-white"><tr><th className="px-3 py-3">Date</th><th className="px-3 py-3">Administrateur</th><th className="px-3 py-3">Action</th><th className="px-3 py-3">Entité</th><th className="px-3 py-3">Détails</th></tr></thead><tbody>{auditLogs.map((entry) => <tr key={entry.id} className="border-t border-neutral-800/10 even:bg-neutral-800/[0.03]"><td className="whitespace-nowrap px-3 py-3">{formatDate(entry.created_at)}</td><td className="px-3 py-3">{entry.admin_email}</td><td className="px-3 py-3">{entry.action}</td><td className="px-3 py-3">{entry.entity} {entry.entity_id && `· ${entry.entity_id}`}</td><td className="max-w-sm break-words px-3 py-3 text-xs">{JSON.stringify(entry.details)}</td></tr>)}</tbody></table>
                  {!loading && auditLogs.length === 0 && <p className="p-6 text-center text-sm text-neutral-800">Aucune action enregistrée.</p>}
                </div>
              </section>
            )}

            {activeTab === 'access' && adminEmail === authorizedEmail && (
              <section className="pt-5">
                <div className="mb-4">
                  <h2 className="text-lg font-bold">Gestion des accès</h2>
                  <p className="text-sm text-neutral-800">
                    Seul le propriétaire peut accorder ou révoquer le rôle super_admin.
                  </p>
                </div>
                <form
                  className="mb-5 flex flex-wrap gap-2 border border-neutral-800/15 p-4"
                  onSubmit={(event) => {
                    event.preventDefault()
                    void handleAdminAccessChange(newAdminEmail, true)
                  }}
                >
                  <label className="min-w-60 flex-1 text-xs font-semibold">
                    Adresse e-mail à autoriser
                    <input
                      className={inputClass}
                      type="email"
                      autoComplete="email"
                      required
                      value={newAdminEmail}
                      onChange={(event) => setNewAdminEmail(event.target.value)}
                    />
                  </label>
                  <button className={`${buttonClass} self-end`} type="submit" disabled={submitting}>
                    {submitting ? 'Enregistrement…' : 'Autoriser super_admin'}
                  </button>
                </form>
                <div className="overflow-x-auto border border-neutral-800/15">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead className="bg-neutral-950 text-white">
                      <tr>
                        <th className="px-3 py-3">Compte</th>
                        <th className="px-3 py-3">Rôle</th>
                        <th className="px-3 py-3">Accès</th>
                        <th className="px-3 py-3">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {adminAccessRows.map((access) => (
                        <tr key={access.email} className="border-t border-neutral-800/10">
                          <td className="px-3 py-3">{access.email}</td>
                          <td className="px-3 py-3">{access.role}</td>
                          <td className="px-3 py-3">{access.is_active ? 'Actif' : 'Révoqué'}</td>
                          <td className="px-3 py-3">
                            <button
                              type="button"
                              disabled={submitting || access.email.toLowerCase() === authorizedEmail}
                              onClick={() => void handleAdminAccessChange(access.email, !access.is_active)}
                              className="rounded-md border border-neutral-800/20 px-3 py-2 text-xs font-semibold hover:border-gold disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {access.email.toLowerCase() === authorizedEmail
                                ? 'Propriétaire'
                                : access.is_active
                                  ? 'Révoquer'
                                  : 'Activer'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!loading && adminAccessRows.length === 0 && (
                    <p className="p-6 text-center text-sm text-neutral-800">Aucun accès administrateur enregistré.</p>
                  )}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  )
}

interface ProductAdminRowProps {
  product: ProductRow
  categories: CategoryRow[]
  onSave: (
    product: ProductRow,
    patch: Partial<
      Pick<
        ProductRow,
        | 'name'
        | 'brand'
        | 'category_id'
        | 'description'
        | 'image'
        | 'price'
        | 'stock'
        | 'is_active'
        | 'specs'
      >
    >,
  ) => Promise<void>
}

function ProductAdminRow({ product, categories, onSave }: ProductAdminRowProps) {
  const [name, setName] = useState(product.name)
  const [brand, setBrand] = useState(product.brand)
  const [categoryId, setCategoryId] = useState(product.category_id)
  const [description, setDescription] = useState(product.description)
  const [image, setImage] = useState(product.image)
  const [price, setPrice] = useState(String(product.price))
  const [stock, setStock] = useState(String(product.stock))
  const [isActive, setIsActive] = useState(product.is_active)
  const [specs, setSpecs] = useState(JSON.stringify(product.specs, null, 2))
  const [rowError, setRowError] = useState('')
  const [saving, setSaving] = useState(false)
  const inputClass = 'w-28 rounded-md border border-neutral-800/20 px-2 py-1.5 focus:border-gold focus:outline-none'

  useEffect(() => {
    setName(product.name)
    setBrand(product.brand)
    setCategoryId(product.category_id)
    setDescription(product.description)
    setImage(product.image)
    setPrice(String(product.price))
    setStock(String(product.stock))
    setIsActive(product.is_active)
    setSpecs(JSON.stringify(product.specs, null, 2))
  }, [product])

  const save = async () => {
    setSaving(true)
    setRowError('')
    try {
      const nextPrice = Number(price)
      const nextStock = Number(stock)
      if (!name.trim() || !brand.trim() || !description.trim() || !image.trim()) {
        throw new Error('Nom, marque, description et URL de l’image sont requis.')
      }
      if (!Number.isFinite(nextPrice) || nextPrice < 0 || !Number.isInteger(nextStock) || nextStock < 0) {
        throw new Error('Le prix et le stock doivent être des nombres positifs valides.')
      }
      if (!categoryId) throw new Error('Sélectionnez une catégorie.')
      await onSave(product, {
        name: name.trim(),
        brand: brand.trim(),
        category_id: categoryId,
        description: description.trim(),
        image: image.trim(),
        price: nextPrice,
        stock: nextStock,
        is_active: isActive,
        specs: parseProductSpecs(specs),
      })
    } catch (error) {
      setRowError(error instanceof Error ? error.message : 'Modification impossible.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <tr className="border-t border-neutral-800/10 align-middle even:bg-neutral-800/[0.03]">
      <td className="space-y-1 px-3 py-3">
        <input aria-label={`Nom ${product.sku}`} className="w-48 rounded-md border border-neutral-800/20 px-2 py-1.5 font-semibold focus:border-gold focus:outline-none" value={name} onChange={(event) => setName(event.target.value)} />
        <input aria-label={`Marque ${product.sku}`} className="w-48 rounded-md border border-neutral-800/20 px-2 py-1.5 text-xs focus:border-gold focus:outline-none" value={brand} onChange={(event) => setBrand(event.target.value)} />
        <span className="block text-xs text-neutral-800">{product.sku}</span>
      </td>
      <td className="px-3 py-3">
        <select aria-label={`Catégorie ${product.sku}`} className="w-40 rounded-md border border-neutral-800/20 bg-white px-2 py-1.5 text-xs focus:border-gold focus:outline-none" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
          {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select>
      </td>
      <td className="px-3 py-3"><input aria-label={`Prix ${product.sku}`} className={inputClass} type="number" min="0" step="1" value={price} onChange={(event) => setPrice(event.target.value)} /></td>
      <td className="px-3 py-3"><input aria-label={`Stock ${product.sku}`} className="w-20 rounded-md border border-neutral-800/20 px-2 py-1.5 focus:border-gold focus:outline-none" type="number" min="0" step="1" value={stock} onChange={(event) => setStock(event.target.value)} /></td>
      <td className="space-y-1 px-3 py-3">
        <textarea aria-label={`Description ${product.sku}`} className="min-h-16 w-56 rounded-md border border-neutral-800/20 p-2 text-xs focus:border-gold focus:outline-none" value={description} onChange={(event) => setDescription(event.target.value)} />
        <input aria-label={`URL image ${product.sku}`} className="w-56 rounded-md border border-neutral-800/20 px-2 py-1.5 text-xs focus:border-gold focus:outline-none" type="url" value={image} onChange={(event) => setImage(event.target.value)} />
      </td>
      <td className="px-3 py-3"><textarea aria-label={`Caractéristiques ${product.sku}`} className="min-h-24 w-64 rounded-md border border-neutral-800/20 p-2 font-mono text-xs focus:border-gold focus:outline-none" value={specs} onChange={(event) => setSpecs(event.target.value)} /></td>
      <td className="px-3 py-3"><label className="inline-flex items-center gap-2"><input className="accent-gold" type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} /><span>{isActive ? 'Actif' : 'Inactif'}</span></label></td>
      <td className="px-3 py-3"><button className="rounded-md border border-neutral-800/20 px-3 py-2 text-xs font-semibold hover:border-gold disabled:opacity-50" type="button" onClick={() => void save()} disabled={saving}>{saving ? '…' : 'Enregistrer'}</button>{rowError && <p role="alert" className="mt-1 max-w-48 text-xs text-neutral-950">{rowError}</p>}</td>
    </tr>
  )
}