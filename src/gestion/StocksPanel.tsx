import {
  AlertCircle,
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Package,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShoppingCart,
  Store,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { formatDateTime } from './config'
import { submitSale, submitStockMovement } from './dataService'
import type {
  FinanceBoutique,
  FinanceLot,
  GestionCatalogProduct,
  StockBalanceRow,
  StockMovementType,
  StocksOverviewResponse,
} from './types'

const BOUTIQUES: readonly FinanceBoutique[] = [
  'Électronique',
  'Informatique',
  'Électrotechnique',
]

type MovementFormChoice =
  | StockMovementType
  | 'adjustment_in'
  | 'adjustment_out'

type OpenStockForm = 'none' | 'sale' | 'movement'

const MOVEMENT_META: Record<StockMovementType, { label: string; badge: string }> = {
  in: { label: 'Entrée', badge: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  out: { label: 'Sortie', badge: 'border-sky-200 bg-sky-50 text-sky-800' },
  reservation: { label: 'Réservation', badge: 'border-amber-200 bg-amber-50 text-amber-800' },
  return: { label: 'Retour', badge: 'border-stone-200 bg-stone-50 text-stone-700' },
  damaged: { label: 'Perte / Endommagé', badge: 'border-rose-200 bg-rose-50 text-rose-800' },
}

const INPUT_CLASS =
  'h-10 w-full rounded-xl border border-[#E6D5A3] bg-[#FCFCFB] px-3 text-xs text-[#1C1917] outline-none transition placeholder:text-stone-400 focus:border-[#C89B2B] focus:bg-white'
const LABEL_CLASS = 'mb-1 block text-[11px] font-semibold text-stone-600'

function fmtQty(value: string | number | null | undefined): string {
  const num = Number(value ?? 0)
  if (!Number.isFinite(num)) return String(value ?? '0')
  return num.toLocaleString('fr-FR', { maximumFractionDigits: 4 })
}

function fmtFcfaOrDash(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—'
  return `${Math.round(value).toLocaleString('fr-FR')} FCFA`
}

function fmtFcfaShort(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—'
  return `${Math.round(value).toLocaleString('fr-FR')} F`
}

function normKey(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
}

function normalizeBoutiqueName(raw: string | null | undefined): FinanceBoutique {
  const key = normKey(raw)
  if (key.includes('info') || key.includes('pc') || key.includes('ordi')) return 'Informatique'
  if (key.includes('tech') || key.includes('solair') || key.includes('onduleur')) return 'Électrotechnique'
  return 'Électronique'
}

function parseRealNum(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const num = Number(value)
  return Number.isFinite(num) && num >= 0 ? num : null
}

interface StockCardItem {
  key: string
  sku: string
  productName: string
  boutique: FinanceBoutique
  available: number | null
  qtyIn: string | null
  qtyOut: string | null
  qtyReserved: string | null
  qtyReturned: string | null
  qtyDamaged: string | null
  realCost: number | null
  salePrice: number | null
  expectedProfit: number | null
  priceSource: string | null
  catalog: GestionCatalogProduct | null
  balance: StockBalanceRow | null
}

function resolveProductEconomics(
  sku: string,
  productName: string,
  boutique: string,
  lots: FinanceLot[],
  catalogProducts: GestionCatalogProduct[],
): {
  realCost: number | null
  salePrice: number | null
  expectedProfit: number | null
  source: string | null
  matchedCatalog: GestionCatalogProduct | null
} {
  const skuKey = normKey(sku)
  const nameKey = normKey(productName)

  const matchedLot =
    lots.find(
      (l) =>
        l.boutique === boutique &&
        ((skuKey && normKey(l.label).includes(skuKey)) ||
          (nameKey && normKey(l.label) === nameKey)),
    ) ??
    lots.find(
      (l) =>
        (skuKey && normKey(l.label).includes(skuKey)) ||
        (nameKey && normKey(l.label).includes(nameKey)),
    )

  const matchedCatalog =
    catalogProducts.find((p) => skuKey && normKey(p.sku) === skuKey) ??
    catalogProducts.find((p) => nameKey && normKey(p.name) === nameKey) ??
    null

  const realCost = matchedLot
    ? parseRealNum(matchedLot.unit_landed_cost_fcfa) ?? parseRealNum(matchedLot.unit_purchase_fcfa)
    : null

  const lotSale = matchedLot ? parseRealNum(matchedLot.selling_price_unit_fcfa) : null
  const catalogSale = matchedCatalog ? parseRealNum(matchedCatalog.price_fcfa) : null
  const salePrice = catalogSale ?? lotSale

  const expectedProfit =
    realCost !== null && salePrice !== null
      ? Math.round((salePrice - realCost) * 100) / 100
      : null

  const source = matchedLot
    ? 'Lot finance'
    : matchedCatalog
      ? 'Catalogue'
      : null

  return { realCost, salePrice, expectedProfit, source, matchedCatalog }
}

interface StocksPanelProps {
  overview: StocksOverviewResponse | null
  lots?: FinanceLot[]
  catalogProducts?: GestionCatalogProduct[]
  sessionToken: string | null
  actorEmail?: string
  canManage: boolean
  onRefresh: () => Promise<void>
  onNotify: (type: 'success' | 'error', text: string) => void
}

export default function StocksPanel({
  overview,
  lots = [],
  catalogProducts = [],
  sessionToken,
  actorEmail = 'gestion-web@electromen',
  canManage,
  onRefresh,
  onNotify,
}: StocksPanelProps) {
  // All forms CLOSED by default
  const [openForm, setOpenForm] = useState<OpenStockForm>('none')
  const [selectedCard, setSelectedCard] = useState<StockCardItem | null>(null)

  // Stock movement state
  const [boutique, setBoutique] = useState<FinanceBoutique>('Électronique')
  const [sku, setSku] = useState('')
  const [productName, setProductName] = useState('')
  const [movementChoice, setMovementChoice] = useState<MovementFormChoice>('in')
  const [quantity, setQuantity] = useState('')
  const [reference, setReference] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [moveFeedback, setMoveFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Sale state (isolated from stock movement state)
  const [saleBoutique, setSaleBoutique] = useState<FinanceBoutique>('Électronique')
  const [saleSku, setSaleSku] = useState('')
  const [saleProductName, setSaleProductName] = useState('')
  const [saleQuantity, setSaleQuantity] = useState('')
  const [saleUnitPrice, setSaleUnitPrice] = useState('')
  const [saleMontant, setSaleMontant] = useState('')
  const [saleMode, setSaleMode] = useState<'caisse' | 'mobile_money' | 'banque'>('caisse')
  const [saleRef, setSaleRef] = useState('')
  const [saleBusy, setSaleBusy] = useState(false)
  const [saleFeedback, setSaleFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const [filterBoutique, setFilterBoutique] = useState<'all' | FinanceBoutique>('all')

  const movements = (overview?.movements ?? []).filter(
    (m) => filterBoutique === 'all' || m.boutique === filterBoutique,
  )

  // Build unified card items from real stock balances + unlinked real catalog products
  const allCardItems = useMemo<StockCardItem[]>(() => {
    const seenSkus = new Set<string>()
    const items: StockCardItem[] = []

    for (const b of overview?.balances ?? []) {
      const bq = normalizeBoutiqueName(b.boutique)
      const econ = resolveProductEconomics(b.sku, b.product_name, bq, lots, catalogProducts)
      const availNum = Number(b.available)
      seenSkus.add(`${bq}::${normKey(b.sku)}`)
      items.push({
        key: `bal-${bq}-${b.sku}`,
        sku: b.sku,
        productName: b.product_name,
        boutique: bq,
        available: Number.isFinite(availNum) ? availNum : null,
        qtyIn: b.qty_in,
        qtyOut: b.qty_out,
        qtyReserved: b.qty_reserved,
        qtyReturned: b.qty_returned,
        qtyDamaged: b.qty_damaged,
        realCost: econ.realCost,
        salePrice: econ.salePrice,
        expectedProfit: econ.expectedProfit,
        priceSource: econ.source,
        catalog: econ.matchedCatalog,
        balance: b,
      })
    }

    for (const p of catalogProducts) {
      const bq = normalizeBoutiqueName(p.category)
      const dedupeKey = `${bq}::${normKey(p.sku)}`
      if (seenSkus.has(dedupeKey)) continue
      seenSkus.add(dedupeKey)
      const econ = resolveProductEconomics(p.sku, p.name, bq, lots, catalogProducts)
      items.push({
        key: `cat-${p.id}`,
        sku: p.sku,
        productName: p.name,
        boutique: bq,
        available: p.stock,
        qtyIn: null,
        qtyOut: null,
        qtyReserved: null,
        qtyReturned: null,
        qtyDamaged: null,
        realCost: econ.realCost,
        salePrice: p.price_fcfa ?? econ.salePrice,
        expectedProfit: econ.expectedProfit,
        priceSource: econ.source ?? 'Catalogue',
        catalog: p,
        balance: null,
      })
    }

    return items
  }, [overview?.balances, lots, catalogProducts])

  const filteredItems = useMemo(
    () => allCardItems.filter((item) => filterBoutique === 'all' || item.boutique === filterBoutique),
    [allCardItems, filterBoutique],
  )

  const groupedByBoutique = useMemo(() => {
    const targetBoutiques = filterBoutique === 'all' ? BOUTIQUES : [filterBoutique]
    return targetBoutiques
      .map((bq) => ({
        boutique: bq,
        items: filteredItems.filter((item) => item.boutique === bq),
      }))
      .filter((group) => filterBoutique !== 'all' || group.items.length > 0)
  }, [filteredItems, filterBoutique])

  const rupturesCount = filteredItems.filter((i) => i.available !== null && i.available <= 0).length
  const totals = overview?.totals
  const missingTables = overview?.missingTables ?? []

  const matchedSaleBalance = (overview?.balances ?? []).find(
    (b) =>
      b.boutique === saleBoutique &&
      saleSku.trim().length > 0 &&
      b.sku.trim().toLowerCase() === saleSku.trim().toLowerCase(),
  )

  const matchedSaleEcon = useMemo(
    () =>
      saleSku.trim() || saleProductName.trim()
        ? resolveProductEconomics(saleSku, saleProductName, saleBoutique, lots, catalogProducts)
        : null,
    [saleSku, saleProductName, saleBoutique, lots, catalogProducts],
  )

  const openPrefilledSale = (card: StockCardItem) => {
    setSaleBoutique(card.boutique)
    setSaleSku(card.sku)
    setSaleProductName(card.productName)
    setSaleUnitPrice(card.salePrice !== null ? String(card.salePrice) : '')
    setSaleQuantity('1')
    setSaleMontant(card.salePrice !== null ? String(card.salePrice) : '')
    setSaleFeedback(null)
    setSelectedCard(null)
    setOpenForm('sale')
  }

  const openPrefilledMovement = (card: StockCardItem) => {
    setBoutique(card.boutique)
    setSku(card.sku)
    setProductName(card.productName)
    setMoveFeedback(null)
    setSelectedCard(null)
    setOpenForm('movement')
  }

  const handleSaleQtyChange = (nextQtyRaw: string) => {
    setSaleQuantity(nextQtyRaw)
    const q = Number(nextQtyRaw.replace(',', '.'))
    const u = Number(saleUnitPrice.replace(',', '.'))
    if (Number.isFinite(q) && q > 0 && Number.isFinite(u) && u > 0) {
      setSaleMontant(String(Math.round(q * u * 100) / 100))
    }
  }

  const handleSaleUnitPriceChange = (nextPriceRaw: string) => {
    setSaleUnitPrice(nextPriceRaw)
    const q = Number(saleQuantity.replace(',', '.'))
    const u = Number(nextPriceRaw.replace(',', '.'))
    if (Number.isFinite(q) && q > 0 && Number.isFinite(u) && u > 0) {
      setSaleMontant(String(Math.round(q * u * 100) / 100))
    }
  }

  const handleSubmitMovement = async (e: React.FormEvent) => {
    e.preventDefault()
    setMoveFeedback(null)

    const qtyNum = Number(quantity.replace(',', '.'))
    if (!sku.trim() || !productName.trim()) {
      const msg = 'SKU et nom du produit sont obligatoires.'
      setMoveFeedback({ type: 'error', text: msg })
      onNotify('error', msg)
      return
    }
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      const msg = 'La quantité doit être strictement supérieure à 0.'
      setMoveFeedback({ type: 'error', text: msg })
      onNotify('error', msg)
      return
    }
    if (reason.trim().length < 3) {
      const msg = 'Veuillez saisir un motif justificatif (min. 3 caractères).'
      setMoveFeedback({ type: 'error', text: msg })
      onNotify('error', msg)
      return
    }

    const dbMovementType: StockMovementType =
      movementChoice === 'adjustment_in'
        ? 'in'
        : movementChoice === 'adjustment_out'
          ? 'out'
          : movementChoice
    const formattedReason =
      movementChoice === 'adjustment_in'
        ? `[Ajustement +] ${reason.trim()}`
        : movementChoice === 'adjustment_out'
          ? `[Ajustement −] ${reason.trim()}`
          : reason.trim()

    setBusy(true)
    const res = await submitStockMovement(
      {
        boutique,
        sku: sku.trim(),
        product_name: productName.trim(),
        movement_type: dbMovementType,
        quantity: qtyNum,
        reference: reference.trim() || null,
        reason: formattedReason,
      },
      sessionToken,
      actorEmail,
    )
    setBusy(false)

    if (!res.ok) {
      const msg = res.error || 'Mouvement de stock refusé.'
      setMoveFeedback({ type: 'error', text: msg })
      onNotify('error', msg)
      return
    }
    const label =
      movementChoice === 'adjustment_in'
        ? 'Ajustement positif (+)'
        : movementChoice === 'adjustment_out'
          ? 'Ajustement négatif (−)'
          : MOVEMENT_META[dbMovementType].label
    const okMsg = `Mouvement « ${label} » enregistré dans la base et audité.`
    setMoveFeedback({ type: 'success', text: okMsg })
    onNotify('success', okMsg)
    setSku('')
    setProductName('')
    setQuantity('')
    setReference('')
    setReason('')
    setOpenForm('none')
    await onRefresh()
  }

  const handleSubmitSale = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaleFeedback(null)

    const qty = Number(saleQuantity.replace(',', '.'))
    const montant = Number(saleMontant.replace(',', '.'))
    if (!saleSku.trim() || !saleProductName.trim() || !saleRef.trim()) {
      const msg = 'SKU, produit et nom/référence client ou reçu sont obligatoires.'
      setSaleFeedback({ type: 'error', text: msg })
      onNotify('error', msg)
      return
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      const msg = 'Quantité invalide (doit être strictement positive).'
      setSaleFeedback({ type: 'error', text: msg })
      onNotify('error', msg)
      return
    }
    if (!Number.isFinite(montant) || montant <= 0) {
      const msg = 'Montant total FCFA invalide (doit être strictement positif).'
      setSaleFeedback({ type: 'error', text: msg })
      onNotify('error', msg)
      return
    }
    if (matchedSaleBalance) {
      const available = Number(matchedSaleBalance.available)
      if (Number.isFinite(available) && qty > available) {
        const msg = `Stock insuffisant pour ${matchedSaleBalance.sku} (${saleBoutique}) : disponible ${fmtQty(available)}, demandé ${fmtQty(qty)}.`
        setSaleFeedback({ type: 'error', text: msg })
        onNotify('error', msg)
        return
      }
    }

    setSaleBusy(true)
    const res = await submitSale(
      {
        boutique: saleBoutique,
        sku: saleSku.trim(),
        produit: saleProductName.trim(),
        quantite: qty,
        montant,
        compte: saleMode,
        reference: saleRef.trim(),
        mode: 'sale',
      },
      sessionToken,
      actorEmail,
    )
    setSaleBusy(false)

    if (!res.ok) {
      const msg = res.error || 'Vente refusée.'
      setSaleFeedback({ type: 'error', text: msg })
      onNotify('error', msg)
      return
    }
    const okMsg = 'Vente enregistrée, stock déduit automatiquement et trésorerie/CA créditée.'
    setSaleFeedback({ type: 'success', text: okMsg })
    onNotify('success', okMsg)
    setSaleSku('')
    setSaleProductName('')
    setSaleQuantity('')
    setSaleUnitPrice('')
    setSaleRef('')
    setSaleMontant('')
    setOpenForm('none')
    await onRefresh()
  }

  return (
    <div className="space-y-4">
      {overview?.error && (
        <div
          role="alert"
          className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#F3D06B] bg-white px-4 py-3 text-xs text-stone-700"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold text-[#1C1917]">Erreur de synchronisation Stocks</p>
              <p className="mt-0.5 text-stone-600">{overview.error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#F3D06B] bg-white px-3 text-[11px] font-semibold text-[#8F6518] hover:border-[#C89B2B] hover:bg-[#FAF7EE]"
          >
            <RefreshCw size={12} />
            Réessayer
          </button>
        </div>
      )}

      {missingTables.length > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#F3D06B] bg-white px-4 py-3 text-xs text-stone-700"
        >
          <div>
            <div className="flex items-center gap-2 font-semibold text-[#1C1917]">
              <ShieldAlert size={15} className="shrink-0 text-rose-600" />
              <span>Table SQL manquante (exécutez la migration Stocks)</span>
            </div>
            <ul className="mt-1.5 space-y-0.5 font-mono text-[11px] text-stone-600">
              {missingTables.map((m) => (
                <li key={m.table}>
                  public.{m.table} · {m.code} — {m.message}
                </li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#F3D06B] bg-white px-3 text-[11px] font-semibold text-[#8F6518] hover:border-[#C89B2B] hover:bg-[#FAF7EE]"
          >
            <RefreshCw size={12} />
            Réessayer
          </button>
        </div>
      )}

      {/* KPI Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(() => {
          const hasData = overview !== null && overview.ok && !overview.error && missingTables.length === 0
          return [
            { label: 'Produits suivis', value: hasData || catalogProducts.length > 0 ? String(filteredItems.length) : '—', tone: 'text-[#1C1917]' },
            { label: 'Disponible net', value: hasData ? fmtQty(totals?.net_available) : '—', tone: 'text-[#8F6518]' },
            { label: 'Boutiques actives', value: String(groupedByBoutique.length || 0), tone: 'text-[#1C1917]' },
            {
              label: 'Ruptures',
              value: hasData || catalogProducts.length > 0 ? String(rupturesCount) : '—',
              tone: rupturesCount > 0 ? 'text-rose-700' : 'text-emerald-700',
            },
          ].map((kpi) => (
            <div key={kpi.label} className="rounded-2xl border border-[#EAE7DF] bg-white p-3.5">
              <p className="text-[11px] font-medium text-stone-500">{kpi.label}</p>
              <p className={`mt-1 font-mono text-lg font-bold tabular-nums ${kpi.tone}`}>
                {kpi.value}
              </p>
            </div>
          ))
        })()}
      </div>

      {/* Action bar — forms CLOSED by default */}
      {canManage && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#EAE7DF] bg-white px-4 py-3">
          <p className="text-xs font-medium text-stone-600">
            Touchez une carte produit pour voir son détail complet.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setSaleFeedback(null)
                setOpenForm((cur) => (cur === 'sale' ? 'none' : 'sale'))
              }}
              aria-expanded={openForm === 'sale'}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition ${
                openForm === 'sale'
                  ? 'bg-[#C89B2B] text-white'
                  : 'border border-[#D4AF37] bg-[#FCF9F0] text-[#8F6518] hover:bg-[#F5E9C4]'
              }`}
            >
              <ShoppingCart size={14} />
              {openForm === 'sale' ? 'Fermer la vente' : 'Enregistrer une vente'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMoveFeedback(null)
                setOpenForm((cur) => (cur === 'movement' ? 'none' : 'movement'))
              }}
              aria-expanded={openForm === 'movement'}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition ${
                openForm === 'movement'
                  ? 'bg-[#1C1917] text-white'
                  : 'border border-[#EAE7DF] bg-white text-[#1C1917] hover:border-[#C89B2B]'
              }`}
            >
              <Plus size={14} />
              {openForm === 'movement' ? 'Fermer le mouvement' : 'Mouvement de stock'}
            </button>
          </div>
        </div>
      )}

      {/* Persistent feedback outside closed forms */}
      {saleFeedback && openForm !== 'sale' && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
            saleFeedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {saleFeedback.type === 'success' ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
            {saleFeedback.text}
          </span>
          <button type="button" onClick={() => setSaleFeedback(null)} aria-label="Fermer">
            <X size={13} />
          </button>
        </div>
      )}
      {moveFeedback && openForm !== 'movement' && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
            moveFeedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {moveFeedback.type === 'success' ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
            {moveFeedback.text}
          </span>
          <button type="button" onClick={() => setMoveFeedback(null)} aria-label="Fermer">
            <X size={13} />
          </button>
        </div>
      )}

      {/* Form 1: Enregistrer une vente (closed by default) */}
      {canManage && openForm === 'sale' && (
        <form
          onSubmit={(e) => void handleSubmitSale(e)}
          className="rounded-2xl border border-[#F3D06B] bg-white p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
                <ShoppingCart size={16} className="text-[#C89B2B]" />
                Enregistrer une vente
              </h3>
              <p className="mt-0.5 text-[11px] text-stone-500">
                Décrémente automatiquement le stock (blocage si insuffisant) et crédite la trésorerie / CA.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {matchedSaleBalance && (
                <span
                  className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold ${
                    Number(matchedSaleBalance.available) <= 0
                      ? 'border-rose-200 bg-rose-50 text-rose-700'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  }`}
                >
                  Dispo : {fmtQty(matchedSaleBalance.available)}
                </span>
              )}
              <button
                type="button"
                onClick={() => setOpenForm('none')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#EAE7DF] text-stone-500 hover:bg-stone-50"
                aria-label="Fermer le formulaire"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          {matchedSaleEcon && (matchedSaleEcon.realCost !== null || matchedSaleEcon.salePrice !== null) && (
            <div className="mt-3 flex flex-wrap gap-3 rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] px-3.5 py-2 text-[11px]">
              <span>
                Coût réel unit. :{' '}
                <strong className="font-mono text-[#1C1917]">
                  {fmtFcfaShort(matchedSaleEcon.realCost)}
                </strong>
              </span>
              <span>
                Prix vente réf. :{' '}
                <strong className="font-mono text-[#1C1917]">
                  {fmtFcfaShort(matchedSaleEcon.salePrice)}
                </strong>
              </span>
              <span>
                Bénéfice unit. attendu :{' '}
                <strong
                  className={`font-mono ${
                    matchedSaleEcon.expectedProfit !== null && matchedSaleEcon.expectedProfit >= 0
                      ? 'text-emerald-700'
                      : matchedSaleEcon.expectedProfit !== null
                        ? 'text-rose-700'
                        : 'text-stone-500'
                  }`}
                >
                  {fmtFcfaShort(matchedSaleEcon.expectedProfit)}
                </strong>
              </span>
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="stock-sale-boutique" className={LABEL_CLASS}>
                Catégorie / Boutique *
              </label>
              <select
                id="stock-sale-boutique"
                value={saleBoutique}
                onChange={(e) => setSaleBoutique(e.target.value as FinanceBoutique)}
                className={INPUT_CLASS}
              >
                {BOUTIQUES.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="stock-sale-sku" className={LABEL_CLASS}>
                SKU / Référence *
              </label>
              <input
                id="stock-sale-sku"
                required
                list="stock-balances-skus"
                value={saleSku}
                onChange={(e) => {
                  const val = e.target.value
                  setSaleSku(val)
                  const match = allCardItems.find(
                    (b) => b.boutique === saleBoutique && b.sku.toLowerCase() === val.trim().toLowerCase(),
                  )
                  if (match && !saleProductName) setSaleProductName(match.productName)
                }}
                placeholder="ex. EL-TV-55"
                className={`${INPUT_CLASS} font-mono`}
              />
              <datalist id="stock-balances-skus">
                {allCardItems.map((b) => (
                  <option key={b.key} value={b.sku}>
                    {b.productName} ({b.available !== null ? `${fmtQty(b.available)} dispo` : 'catalogue'})
                  </option>
                ))}
              </datalist>
            </div>
            <div>
              <label htmlFor="stock-sale-product" className={LABEL_CLASS}>
                Produit *
              </label>
              <input
                id="stock-sale-product"
                required
                value={saleProductName}
                onChange={(e) => setSaleProductName(e.target.value)}
                placeholder="Désignation du produit"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="stock-sale-qty" className={LABEL_CLASS}>
                Quantité (&gt; 0) *
              </label>
              <input
                id="stock-sale-qty"
                required
                type="number"
                min={0.0001}
                step="any"
                value={saleQuantity}
                onChange={(e) => handleSaleQtyChange(e.target.value)}
                placeholder="ex. 2"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="stock-sale-unit" className={LABEL_CLASS}>
                Prix unitaire (FCFA)
              </label>
              <input
                id="stock-sale-unit"
                type="number"
                min={0}
                step="any"
                value={saleUnitPrice}
                onChange={(e) => handleSaleUnitPriceChange(e.target.value)}
                placeholder="Calcul auto du total"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="stock-sale-total" className={LABEL_CLASS}>
                Montant total (FCFA) *
              </label>
              <input
                id="stock-sale-total"
                required
                type="number"
                min={1}
                step="any"
                value={saleMontant}
                onChange={(e) => setSaleMontant(e.target.value)}
                placeholder="ex. 150000"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="stock-sale-account" className={LABEL_CLASS}>
                Compte d’encaissement *
              </label>
              <select
                id="stock-sale-account"
                value={saleMode}
                onChange={(e) => setSaleMode(e.target.value as 'caisse' | 'mobile_money' | 'banque')}
                className={INPUT_CLASS}
              >
                <option value="caisse">Caisse</option>
                <option value="mobile_money">Mobile Money</option>
                <option value="banque">Banque</option>
              </select>
            </div>
            <div>
              <label htmlFor="stock-sale-ref" className={LABEL_CLASS}>
                Nom / Référence client ou reçu *
              </label>
              <input
                id="stock-sale-ref"
                required
                value={saleRef}
                onChange={(e) => setSaleRef(e.target.value)}
                placeholder="ex. RECU-2026-042"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {saleFeedback && (
            <p
              role="status"
              className={`mt-3 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                saleFeedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              {saleFeedback.type === 'success' ? (
                <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
              ) : (
                <AlertCircle size={14} className="mt-0.5 shrink-0" />
              )}
              <span>{saleFeedback.text}</span>
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={saleBusy}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#C89B2B] px-4 text-xs font-semibold text-white transition hover:bg-[#B28722] disabled:opacity-60"
            >
              <Boxes size={14} />
              {saleBusy ? 'Enregistrement…' : 'Enregistrer la vente'}
            </button>
            <button
              type="button"
              onClick={() => setOpenForm('none')}
              className="inline-flex h-10 items-center rounded-xl border border-[#EAE7DF] bg-white px-4 text-xs font-semibold text-stone-600 hover:bg-stone-50"
            >
              Annuler
            </button>
          </div>
        </form>
      )}

      {/* Form 2: Mouvement de stock (closed by default) */}
      {canManage && openForm === 'movement' && (
        <form
          onSubmit={(e) => void handleSubmitMovement(e)}
          className="rounded-2xl border border-[#F3D06B] bg-white p-5"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
                <Plus size={16} className="text-[#C89B2B]" />
                Mouvement de stock
              </h3>
              <p className="mt-0.5 text-[11px] text-stone-500">
                Entrée, sortie, réservation, retour, perte/endommagé ou ajustement justifié (historique immuable audité).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpenForm('none')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#EAE7DF] text-stone-500 hover:bg-stone-50"
              aria-label="Fermer le formulaire"
            >
              <X size={14} />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="stock-move-boutique" className={LABEL_CLASS}>
                Catégorie / Boutique *
              </label>
              <select
                id="stock-move-boutique"
                value={boutique}
                onChange={(e) => setBoutique(e.target.value as FinanceBoutique)}
                className={INPUT_CLASS}
              >
                {BOUTIQUES.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="stock-move-type" className={LABEL_CLASS}>
                Type de mouvement *
              </label>
              <select
                id="stock-move-type"
                value={movementChoice}
                onChange={(e) => setMovementChoice(e.target.value as MovementFormChoice)}
                className={INPUT_CLASS}
              >
                <option value="in">Entrée</option>
                <option value="out">Sortie</option>
                <option value="reservation">Réservation</option>
                <option value="return">Retour</option>
                <option value="damaged">Perte / Endommagé</option>
                <option value="adjustment_in">Ajustement justifié (+)</option>
                <option value="adjustment_out">Ajustement justifié (−)</option>
              </select>
            </div>
            <div>
              <label htmlFor="stock-move-sku" className={LABEL_CLASS}>
                SKU / Référence *
              </label>
              <input
                id="stock-move-sku"
                required
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="ex. INF-PC-01"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="stock-move-product" className={LABEL_CLASS}>
                Nom du produit *
              </label>
              <input
                id="stock-move-product"
                required
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="Désignation"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="stock-move-qty" className={LABEL_CLASS}>
                Quantité (&gt; 0) *
              </label>
              <input
                id="stock-move-qty"
                required
                type="number"
                min={0.0001}
                step="any"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="ex. 10"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="stock-move-ref" className={LABEL_CLASS}>
                N° bon / commande (optionnel)
              </label>
              <input
                id="stock-move-ref"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="ex. BL-2026-18"
                className={INPUT_CLASS}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="stock-move-reason" className={LABEL_CLASS}>
                Motif / Justificatif obligatoire *
              </label>
              <input
                id="stock-move-reason"
                required
                minLength={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ex. Réception fournisseur, inventaire physique, casse transport…"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {moveFeedback && (
            <p
              role="status"
              className={`mt-3 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                moveFeedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              {moveFeedback.type === 'success' ? (
                <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
              ) : (
                <AlertCircle size={14} className="mt-0.5 shrink-0" />
              )}
              <span>{moveFeedback.text}</span>
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#C89B2B] px-4 text-xs font-semibold text-white transition hover:bg-[#B28722] disabled:opacity-60"
            >
              {busy ? 'Validation…' : 'Valider le mouvement'}
            </button>
            <button
              type="button"
              onClick={() => setOpenForm('none')}
              className="inline-flex h-10 items-center rounded-xl border border-[#EAE7DF] bg-white px-4 text-xs font-semibold text-stone-600 hover:bg-stone-50"
            >
              Annuler
            </button>
          </div>
        </form>
      )}

      {/* Boutique filter pills */}
      <div className="flex flex-wrap gap-1.5">
        {(['all', ...BOUTIQUES] as const).map((b) => (
          <button
            key={b}
            type="button"
            onClick={() => setFilterBoutique(b)}
            className={`h-8 rounded-lg border px-3 text-xs font-semibold transition ${
              filterBoutique === b
                ? 'border-[#C89B2B] bg-[#C89B2B] text-white'
                : 'border-[#EAE7DF] bg-white text-stone-600 hover:border-[#D4AF37]'
            }`}
          >
            {b === 'all' ? 'Toutes les boutiques' : b}
          </button>
        ))}
      </div>

      {/* Boutique-separated compact white/gold product cards */}
      {groupedByBoutique.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-[#EAE7DF] bg-white px-6 py-10 text-center text-xs text-stone-500">
          Aucun produit enregistré pour cette sélection. Cliquez sur « Mouvement de stock » pour ajouter une entrée.
        </section>
      ) : (
        <div className="space-y-5">
          {groupedByBoutique.map((group) => (
            <section
              key={group.boutique}
              className="rounded-2xl border border-[#EAE7DF] bg-white/80 p-4 sm:p-5"
            >
              <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#F0EDE6] pb-3">
                <div className="flex items-center gap-2">
                  <span className="inline-flex size-8 items-center justify-center rounded-xl border border-[#E6D5A3] bg-[#FCF9F0] text-[#8F6518]">
                    <Store size={15} />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-[#1C1917]">{group.boutique}</h3>
                    <p className="text-[11px] text-stone-500">
                      {group.items.length} produit{group.items.length > 1 ? 's' : ''}
                    </p>
                  </div>
                </div>
                <span className="rounded-full border border-[#E6D5A3] bg-[#FCF9F0] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#8F6518]">
                  Cliquer pour détail
                </span>
              </div>

              {group.items.length === 0 ? (
                <p className="py-4 text-center text-xs text-stone-500">
                  Aucun produit dans cette boutique.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {group.items.map((item) => {
                    const isOut = item.available !== null && item.available <= 0
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setSelectedCard(item)}
                        className="group flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-[#EAE7DF] bg-white p-3.5 text-left transition hover:-translate-y-0.5 hover:border-[#D4AF37] hover:shadow-[0_10px_26px_-18px_rgba(200,155,43,0.55)] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/40"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <span className="truncate font-mono text-[10px] font-semibold tracking-wide text-[#8F6518]">
                              {item.sku}
                            </span>
                            <span
                              className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold ${
                                item.available === null
                                  ? 'border-stone-200 bg-stone-50 text-stone-500'
                                  : isOut
                                    ? 'border-rose-200 bg-rose-50 text-rose-700'
                                    : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              }`}
                            >
                              {item.available === null
                                ? 'N/D'
                                : isOut
                                  ? 'Rupture'
                                  : `${fmtQty(item.available)} dispo`}
                            </span>
                          </div>

                          <p className="mt-2 line-clamp-2 text-[13px] font-bold leading-snug text-[#1C1917] group-hover:text-[#8F6518]">
                            {item.productName}
                          </p>
                          {item.catalog?.brand && (
                            <p className="mt-0.5 truncate text-[11px] text-stone-500">
                              {item.catalog.brand}
                            </p>
                          )}
                        </div>

                        <div className="mt-3.5 grid grid-cols-2 gap-2 border-t border-[#F0EDE6] pt-2.5">
                          <div>
                            <p className="text-[10px] text-stone-500">Prix vente</p>
                            <p className="font-mono text-xs font-bold tabular-nums text-[#1C1917]">
                              {fmtFcfaShort(item.salePrice)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-[10px] text-stone-500">Bénéfice unit.</p>
                            <p
                              className={`font-mono text-xs font-bold tabular-nums ${
                                item.expectedProfit === null
                                  ? 'text-stone-400'
                                  : item.expectedProfit >= 0
                                    ? 'text-emerald-700'
                                    : 'text-rose-700'
                              }`}
                            >
                              {fmtFcfaShort(item.expectedProfit)}
                            </p>
                          </div>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </section>
          ))}
        </div>
      )}

      {/* History */}
      <section className="overflow-hidden rounded-2xl border border-[#EAE7DF] bg-white">
        <div className="border-b border-[#F0EDE6] px-5 py-3">
          <h3 className="text-xs font-bold text-[#1C1917]">
            Historique des mouvements ({movements.length})
          </h3>
        </div>
        {movements.length === 0 ? (
          <p className="px-6 py-8 text-center text-xs text-stone-500">
            Les mouvements validés apparaîtront ici en temps réel.
          </p>
        ) : (
          <ul className="divide-y divide-[#F0EDE6] text-xs">
            {movements.map((m) => {
              const meta =
                MOVEMENT_META[m.movement_type as StockMovementType] ?? MOVEMENT_META.in
              return (
                <li
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-5 py-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${meta.badge}`}
                      >
                        {meta.label}
                      </span>
                      <span className="font-semibold text-[#1C1917]">{m.product_name}</span>
                      <span className="font-mono text-[10.5px] text-stone-500">
                        [{m.sku}] · {m.boutique}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-stone-600">
                      Motif : {m.reason}
                      {m.reference ? ` · Réf: ${m.reference}` : ''} · par {m.created_by}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono font-bold tabular-nums text-[#1C1917]">
                      {fmtQty(m.quantity)}
                    </p>
                    <p className="font-mono text-[10px] text-stone-500">
                      {formatDateTime(m.created_at)}
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* Product Detail Modal */}
      {selectedCard && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#1C1917]/45 p-3 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="stock-detail-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedCard(null)
          }}
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#EAE7DF] bg-white shadow-2xl">
            <div className="h-[3px] w-full bg-gradient-to-r from-[#D4AF37] via-[#C89B2B] to-[#E6BE53]" />

            <div className="flex items-start justify-between gap-3 border-b border-[#F0EDE6] px-5 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md border border-[#E6D5A3] bg-[#FCF9F0] px-2 py-0.5 text-[10px] font-semibold text-[#8F6518]">
                    {selectedCard.boutique}
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-stone-500">
                    {selectedCard.sku}
                  </span>
                </div>
                <h2 id="stock-detail-title" className="mt-1.5 text-base font-bold text-[#1C1917]">
                  {selectedCard.productName}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCard(null)}
                aria-label="Fermer"
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#EAE7DF] text-stone-500 hover:bg-stone-50 hover:text-[#1C1917]"
              >
                <X size={15} />
              </button>
            </div>

            <div className="space-y-4 p-5 text-xs">
              {selectedCard.catalog?.image_url && (
                <div className="overflow-hidden rounded-xl border border-[#EAE7DF] bg-[#FCFCFB]">
                  <img
                    src={selectedCard.catalog.image_url}
                    alt={selectedCard.productName}
                    className="h-44 w-full object-contain p-2"
                  />
                </div>
              )}

              {/* Financial breakdown */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] p-3">
                  <p className="text-[10px] font-medium text-stone-500">Coût réel / achat</p>
                  <p className="mt-1 font-mono text-[12.5px] font-bold text-[#1C1917]">
                    {fmtFcfaOrDash(selectedCard.realCost)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] p-3">
                  <p className="text-[10px] font-medium text-stone-500">Prix de vente</p>
                  <p className="mt-1 font-mono text-[12.5px] font-bold text-[#1C1917]">
                    {fmtFcfaOrDash(selectedCard.salePrice)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E6D5A3] bg-[#FCF9F0] p-3">
                  <p className="text-[10px] font-medium text-[#8F6518]">Bénéfice unitaire</p>
                  <p
                    className={`mt-1 font-mono text-[12.5px] font-bold ${
                      selectedCard.expectedProfit === null
                        ? 'text-stone-400'
                        : selectedCard.expectedProfit >= 0
                          ? 'text-emerald-700'
                          : 'text-rose-700'
                    }`}
                  >
                    {fmtFcfaOrDash(selectedCard.expectedProfit)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] p-3">
                  <p className="text-[10px] font-medium text-stone-500">Stock disponible</p>
                  <p
                    className={`mt-1 font-mono text-[12.5px] font-bold ${
                      selectedCard.available === null
                        ? 'text-stone-400'
                        : selectedCard.available <= 0
                          ? 'text-rose-700'
                          : 'text-[#8F6518]'
                    }`}
                  >
                    {selectedCard.available !== null ? fmtQty(selectedCard.available) : '—'}
                  </p>
                </div>
              </div>

              {/* Stock movement totals when tracked */}
              {selectedCard.balance && (
                <div className="rounded-xl border border-[#EAE7DF] bg-white p-3">
                  <p className="mb-2 text-[10.5px] font-bold uppercase tracking-wide text-stone-500">
                    Mouvements cumulés
                  </p>
                  <div className="grid grid-cols-5 gap-2 text-center font-mono text-[11px]">
                    <div>
                      <p className="text-[10px] text-stone-400">Entrées</p>
                      <p className="font-bold text-emerald-700">{fmtQty(selectedCard.qtyIn)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-stone-400">Sorties</p>
                      <p className="font-bold text-sky-700">{fmtQty(selectedCard.qtyOut)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-stone-400">Réservés</p>
                      <p className="font-bold text-amber-700">{fmtQty(selectedCard.qtyReserved)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-stone-400">Retours</p>
                      <p className="font-bold text-stone-700">{fmtQty(selectedCard.qtyReturned)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-stone-400">Endom.</p>
                      <p className="font-bold text-rose-700">{fmtQty(selectedCard.qtyDamaged)}</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Full characteristics */}
              <div className="rounded-xl border border-[#EAE7DF] bg-[#FCFCFB] p-3.5">
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-[#1C1917]">
                  <Package size={13} className="text-[#C89B2B]" />
                  Caractéristiques complètes
                </p>
                {selectedCard.catalog ? (
                  <div className="space-y-2 text-[11.5px] text-stone-700">
                    {selectedCard.catalog.description && (
                      <p className="leading-relaxed text-stone-600">
                        {selectedCard.catalog.description}
                      </p>
                    )}
                    <dl className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {selectedCard.catalog.brand && (
                        <div className="flex justify-between gap-2 rounded-lg border border-[#EAE7DF] bg-white px-2.5 py-1.5">
                          <dt className="text-stone-500">Marque</dt>
                          <dd className="font-semibold text-[#1C1917]">{selectedCard.catalog.brand}</dd>
                        </div>
                      )}
                      {selectedCard.catalog.warranty && (
                        <div className="flex justify-between gap-2 rounded-lg border border-[#EAE7DF] bg-white px-2.5 py-1.5">
                          <dt className="text-stone-500">Garantie</dt>
                          <dd className="font-semibold text-[#1C1917]">{selectedCard.catalog.warranty}</dd>
                        </div>
                      )}
                      {selectedCard.catalog.unit && (
                        <div className="flex justify-between gap-2 rounded-lg border border-[#EAE7DF] bg-white px-2.5 py-1.5">
                          <dt className="text-stone-500">Unité</dt>
                          <dd className="font-semibold text-[#1C1917]">{selectedCard.catalog.unit}</dd>
                        </div>
                      )}
                      {selectedCard.catalog.specs &&
                        Object.entries(selectedCard.catalog.specs).map(([k, v]) => (
                          <div
                            key={k}
                            className="flex justify-between gap-2 rounded-lg border border-[#EAE7DF] bg-white px-2.5 py-1.5"
                          >
                            <dt className="text-stone-500">{k}</dt>
                            <dd className="font-semibold text-[#1C1917]">{v}</dd>
                          </div>
                        ))}
                    </dl>
                    {!selectedCard.catalog.description &&
                      !selectedCard.catalog.brand &&
                      !selectedCard.catalog.warranty &&
                      !selectedCard.catalog.unit &&
                      !selectedCard.catalog.specs && (
                        <p className="text-stone-500">
                          Aucune caractéristique détaillée renseignée dans le catalogue pour ce produit.
                        </p>
                      )}
                  </div>
                ) : (
                  <p className="text-[11.5px] text-stone-500">
                    Produit suivi uniquement en stock (non encore relié à une fiche catalogue détaillée).
                  </p>
                )}
              </div>

              {canManage && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openPrefilledSale(selectedCard)}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#C89B2B] px-3.5 text-xs font-semibold text-white hover:bg-[#B28722]"
                  >
                    <ShoppingCart size={13} />
                    Enregistrer une vente
                  </button>
                  <button
                    type="button"
                    onClick={() => openPrefilledMovement(selectedCard)}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#EAE7DF] bg-white px-3.5 text-xs font-semibold text-[#1C1917] hover:border-[#C89B2B]"
                  >
                    <Plus size={13} />
                    Mouvement stock
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}