-- ============================================================================
-- ELECTRO-MEN · Migration additive : Stocks & Trésorerie (append-only, NUMERIC exact)
-- Périmètre boutiques réel : uniquement 'Électronique', 'Informatique', 'Électrotechnique'.
-- Aucune donnée fictive, aucun seed, aucune suppression autorisée sur l'historique.
-- ============================================================================

-- 1) Mouvements de stocks (entrées, sorties, réservations, retours, endommagés)
CREATE TABLE IF NOT EXISTS public.gestion_stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  boutique text NOT NULL CHECK (boutique IN ('Électronique', 'Informatique', 'Électrotechnique')),
  sku text NOT NULL,
  product_name text NOT NULL,
  movement_type text NOT NULL CHECK (movement_type IN ('in', 'out', 'reservation', 'return', 'damaged')),
  quantity numeric(20, 4) NOT NULL CHECK (quantity > 0),
  lot_id uuid,
  reference text,
  reason text NOT NULL CHECK (length(trim(reason)) >= 3),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_boutique ON public.gestion_stock_movements (boutique, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_sku ON public.gestion_stock_movements (sku);

-- 2) Trésorerie & Dépenses (caisse, Mobile Money, banque + transferts internes exclus du CA/dépenses)
CREATE TABLE IF NOT EXISTS public.gestion_treasury_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account text NOT NULL CHECK (account IN ('cash', 'mobile_money', 'bank')),
  direction text NOT NULL CHECK (direction IN ('inflow', 'outflow')),
  entry_category text NOT NULL CHECK (
    entry_category IN (
      'sale_revenue',
      'expense',
      'capital_in',
      'dividend_payout',
      'refund',
      'internal_transfer',
      'other'
    )
  ),
  is_internal_transfer boolean NOT NULL DEFAULT false,
  transfer_pair_id uuid,
  destination_account text CHECK (destination_account IS NULL OR destination_account IN ('cash', 'mobile_money', 'bank')),
  boutique text CHECK (boutique IS NULL OR boutique IN ('Électronique', 'Informatique', 'Électrotechnique')),
  operation_id uuid,
  amount_fcfa numeric(20, 4) NOT NULL CHECK (amount_fcfa > 0),
  label text NOT NULL,
  receipt_url text,
  receipt_reference text,
  idempotency_key text UNIQUE,
  reason text NOT NULL CHECK (length(trim(reason)) >= 3),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_internal_transfer_flag CHECK (
    (entry_category = 'internal_transfer' AND is_internal_transfer = true) OR
    (entry_category <> 'internal_transfer' AND is_internal_transfer = false)
  )
);

CREATE INDEX IF NOT EXISTS idx_treasury_entries_account ON public.gestion_treasury_entries (account, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_treasury_entries_category ON public.gestion_treasury_entries (entry_category);

-- Protection anti-suppression / anti-altération (historique justifié immuable)
DROP TRIGGER IF EXISTS trg_no_delete_stock_movements ON public.gestion_stock_movements;
CREATE TRIGGER trg_no_delete_stock_movements
  BEFORE DELETE OR UPDATE ON public.gestion_stock_movements
  FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_record_mutation();

DROP TRIGGER IF EXISTS trg_no_delete_treasury_entries ON public.gestion_treasury_entries;
CREATE TRIGGER trg_no_delete_treasury_entries
  BEFORE DELETE OR UPDATE ON public.gestion_treasury_entries
  FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_record_mutation();

-- Sécurité RLS
ALTER TABLE public.gestion_stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gestion_treasury_entries ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'gestion_stock_movements',
    'gestion_treasury_entries'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS service_role_all_%I ON public.%I', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY service_role_all_%I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)',
      tbl, tbl
    );
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
