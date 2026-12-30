import {
  AlertTriangle,
  Package,
  Plus,
  RefreshCw,
  Save,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { formatFcfa } from './config'

interface ManagedProduct {
  id: string
  ref?: string | null
  name?: string | null
  category?: string | null
  domain?: string | null
  price?: number | string | null
  stock?: number | string | null
  is_published?: boolean | null
  is_draft?: boolean | null
  published_on_website?: boolean | null
}

interface ProductsAdminPanelProps {
  sessionToken: string | null
  onNotify: (type: 'success' | 'error', text: string) => void
}

const BOUTIQUES = ['Électronique', 'Informatique', 'Électrotechnique'] as const

export default function ProductsAdminPanel({
  sessionToken,
  onNotify,
}: ProductsAdminPanelProps) {
  const [products, setProducts] = useState<ManagedProduct[]>([])
  const [canManage, setCanManage] = useState(false)
  const [syncConfigured, setSyncConfigured] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [name, setName] = useState('')
  const [ref, setRef] = useState('')
  const [category, setCategory] = useState('general')
  const [boutique, setBoutique] = useState<(typeof BOUTIQUES)[number]>('Électronique')
  const [price, setPrice] = useState('')
  const [stock, setStock] = useState('1')
  const [description, setDescription] = useState('')

  const authHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    }
    if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`
    return headers
  }, [sessionToken])

  const loadProducts = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/gestion/products', {
        method: 'GET',
        cache: 'no-store',
        headers: authHeaders(),
      })
      const payload = (await response.json().catch(() => ({}))) as {
        products?: ManagedProduct[]
        canManageProducts?: boolean
        syncBridgeConfigured?: boolean
        error?: string
        code?: string | null
      }
      if (!response.ok) {
        const prefix = payload.code ? `[${payload.code}] ` : ''
        setError(`${prefix}${payload.error || `Erreur serveur (HTTP ${response.status}).`}`)
        return
      }
      setProducts(Array.isArray(payload.products) ? payload.products : [])
      setCanManage(payload.canManageProducts === true)
      setSyncConfigured(payload.syncBridgeConfigured === true)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Impossible de contacter /api/gestion/products.',
      )
    } finally {
      setLoading(false)
    }
  }, [authHeaders])

  useEffect(() => {
    void loadProducts()
  }, [loadProducts])

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault()
    setSaving(true)
    try {
      const response = await fetch('/api/gestion/products', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          name: name.trim(),
          ref: ref.trim() || undefined,
          category: category.trim() || 'general',
          domain: boutique,
          price: Number(price),
          stock: Number(stock),
          description: description.trim(),
          is_published: true,
          is_draft: false,
        }),
      })
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string
        sync?: { attempted: boolean; ok: boolean; error: string | null }
      }
      if (!response.ok) {
        onNotify('error', payload.error || `Échec création produit (HTTP ${response.status}).`)
        return
      }
      if (payload.sync?.attempted && !payload.sync.ok) {
        onNotify(
          'error',
          `Produit créé dans siteSupabase, mais échec sync admin : ${payload.sync.error ?? 'inconnu'}`,
        )
      } else {
        onNotify('success', 'Produit créé et enregistré dans l’audit.')
      }
      setShowCreate(false)
      setName('')
      setRef('')
      setPrice('')
      setStock('1')
      setDescription('')
      await loadProducts()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Erreur réseau création produit.')
    } finally {
      setSaving(false)
    }
  }

  const togglePublication = async (product: ManagedProduct) => {
    setSaving(true)
    try {
      const nextPublished = !(product.is_published !== false && product.published_on_website !== false)
      const response = await fetch('/api/gestion/products', {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({
          id: product.id,
          is_published: nextPublished,
          is_draft: !nextPublished,
          published_on_website: nextPublished,
          reason: nextPublished ? 'Publication depuis /gestion' : 'Mise en brouillon depuis /gestion',
        }),
      })
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string
        sync?: { attempted: boolean; ok: boolean; error: string | null }
      }
      if (!response.ok) {
        onNotify('error', payload.error || `Échec mise à jour (HTTP ${response.status}).`)
        return
      }
      if (payload.sync?.attempted && !payload.sync.ok) {
        onNotify(
          'error',
          `Statut modifié localement, mais échec sync admin : ${payload.sync.error ?? 'inconnu'}`,
        )
      } else {
        onNotify('success', nextPublished ? 'Produit publié.' : 'Produit mis en brouillon.')
      }
      await loadProducts()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Erreur réseau mise à jour.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EAE7DF] bg-white p-4">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#FCF9F0] text-[#C89B2B]">
            <Package size={20} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#1C1917]">Catalogue produits &amp; synchronisation</h2>
            <p className="mt-0.5 text-xs text-stone-500">
              Pont webhook admin :{' '}
              <span className={syncConfigured ? 'font-semibold text-emerald-700' : 'font-semibold text-amber-700'}>
                {syncConfigured ? 'Configuré' : 'Non configuré (ADMIN_APP_API_URL / ADMIN_APP_API_KEY)'}
              </span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadProducts()}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#EAE7DF] bg-white px-3 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-60"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            Actualiser
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => setShowCreate((prev) => !prev)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#C89B2B] px-3 text-xs font-semibold text-white hover:bg-[#B28722]"
            >
              <Plus size={14} />
              Nouveau produit
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50/70 px-4 py-3 text-xs text-red-900"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle size={15} className="shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadProducts()}
            className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-50"
          >
            Réessayer
          </button>
        </div>
      )}

      {showCreate && canManage && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="space-y-3 rounded-2xl border border-[#DFBE68] bg-white p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#1C1917]">Ajouter un produit</h3>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg p-1 text-stone-400 hover:bg-stone-100"
            >
              <X size={16} />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nom du produit *"
              className="h-9 rounded-lg border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
            />
            <input
              type="text"
              value={ref}
              onChange={(e) => setRef(e.target.value)}
              placeholder="Référence / SKU"
              className="h-9 rounded-lg border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
            />
            <select
              value={boutique}
              onChange={(e) => setBoutique(e.target.value as (typeof BOUTIQUES)[number])}
              className="h-9 rounded-lg border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
            >
              {BOUTIQUES.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Catégorie"
              className="h-9 rounded-lg border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
            />
            <input
              type="number"
              required
              min={0}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="Prix FCFA *"
              className="h-9 rounded-lg border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
            />
            <input
              type="number"
              required
              min={0}
              value={stock}
              onChange={(e) => setStock(e.target.value)}
              placeholder="Stock *"
              className="h-9 rounded-lg border border-[#EAE7DF] bg-[#FCFCFB] px-3 text-xs outline-none focus:border-[#D4AF37]"
            />
          </div>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description courte"
            className="w-full rounded-lg border border-[#EAE7DF] bg-[#FCFCFB] p-3 text-xs outline-none focus:border-[#D4AF37]"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#C89B2B] px-4 text-xs font-semibold text-white hover:bg-[#B28722] disabled:opacity-60"
          >
            <Save size={14} />
            Créer et synchroniser
          </button>
        </form>
      )}

      <div className="overflow-hidden rounded-2xl border border-[#EAE7DF] bg-white">
        {loading && products.length === 0 ? (
          <p className="px-6 py-10 text-center text-xs text-stone-500">
            Chargement du catalogue réel…
          </p>
        ) : products.length === 0 ? (
          <p className="px-6 py-10 text-center text-xs text-stone-500">
            Aucun produit retourné par `siteSupabase`.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead className="border-b border-[#F0EDE6] bg-[#FCFCFB] text-[10.5px] uppercase tracking-[0.06em] text-stone-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Produit</th>
                  <th className="px-4 py-3 font-semibold">Boutique</th>
                  <th className="px-4 py-3 text-right font-semibold">Prix</th>
                  <th className="px-4 py-3 text-right font-semibold">Stock</th>
                  <th className="px-4 py-3 font-semibold">Statut</th>
                  {canManage && <th className="px-4 py-3 text-right font-semibold">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5F2EC]">
                {products.map((p) => {
                  const published =
                    p.is_published !== false && p.is_draft !== true && p.published_on_website !== false
                  return (
                    <tr key={p.id} className="hover:bg-[#FCFBF7]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#1C1917]">{p.name || 'Sans nom'}</p>
                        <p className="text-[11px] text-stone-500">{p.ref || p.category || p.id}</p>
                      </td>
                      <td className="px-4 py-3 text-stone-600">{p.domain || '—'}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#1C1917]">
                        {formatFcfa(Number(p.price ?? 0))}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-stone-700">
                        {Number(p.stock ?? 0)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                            published
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {published ? 'Publié' : 'Brouillon'}
                        </span>
                      </td>
                      {canManage && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void togglePublication(p)}
                            className="rounded-lg border border-[#EAE7DF] bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-700 hover:border-[#C89B2B] hover:text-[#8F6518] disabled:opacity-50"
                          >
                            {published ? 'Mettre en brouillon' : 'Publier'}
                          </button>
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
