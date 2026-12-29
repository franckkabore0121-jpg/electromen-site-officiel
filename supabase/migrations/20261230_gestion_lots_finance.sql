-- ============================================================================
-- ELECTRO-MEN · Migration additive : Lots & Finance + Audit unique (public.audit_logs)
-- Idempotente, aucune donnée fictive, aucun seed, aucune suppression sur le ledger.
-- Périmètre boutiques réel : uniquement 'Électronique', 'Informatique', 'Électrotechnique'.
-- ============================================================================

-- 1) Table d'audit unique (même schéma que l'espace Administrateur)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_email text NOT NULL,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs (entity);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON public.audit_logs (action);

-- 2) Opérations financières (investissement ≠ prêt, suivi strict par opération)
CREATE TABLE IF NOT EXISTS public.finance_operations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  title text NOT NULL,
  boutique text NOT NULL CHECK (boutique IN ('Électronique', 'Informatique', 'Électrotechnique')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'withdrawn')),
  is_loan boolean NOT NULL DEFAULT false CHECK (is_loan = false),
  capital_invested_fcfa numeric(20, 4) NOT NULL DEFAULT 0 CHECK (capital_invested_fcfa >= 0),
  remaining_capital_fcfa numeric(20, 4) NOT NULL DEFAULT 0 CHECK (remaining_capital_fcfa >= 0),
  cash_collected_fcfa numeric(20, 4) NOT NULL DEFAULT 0 CHECK (cash_collected_fcfa >= 0),
  cogs_fcfa numeric(20, 4) NOT NULL DEFAULT 0 CHECK (cogs_fcfa >= 0),
  expenses_fcfa numeric(20, 4) NOT NULL DEFAULT 0 CHECK (expenses_fcfa >= 0),
  -- Part investisseurs par défaut : 12 % à 18 % du bénéfice net positif uniquement
  investor_share_pct numeric(7, 4) NOT NULL DEFAULT 15.0000 CHECK (investor_share_pct >= 12 AND investor_share_pct <= 18),
  override_enabled boolean NOT NULL DEFAULT false,
  override_pct numeric(7, 4) CHECK (override_pct IS NULL OR (override_pct >= 0 AND override_pct <= 100)),
  override_reason text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_override_reason_required CHECK (
    override_enabled = false OR (override_pct IS NOT NULL AND length(trim(COALESCE(override_reason, ''))) >= 5)
  )
);

CREATE INDEX IF NOT EXISTS idx_finance_operations_boutique ON public.finance_operations (boutique);
CREATE INDEX IF NOT EXISTS idx_finance_operations_created_at ON public.finance_operations (created_at DESC);

-- 3) Approvisionnements & lots en NUMERIC exact (sans arrondi prématuré)
CREATE TABLE IF NOT EXISTS public.finance_lots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_id uuid NOT NULL REFERENCES public.finance_operations(id) ON DELETE RESTRICT,
  boutique text NOT NULL CHECK (boutique IN ('Électronique', 'Informatique', 'Électrotechnique')),
  label text NOT NULL,
  quantity numeric(20, 4) NOT NULL CHECK (quantity > 0),
  unit_purchase_fcfa numeric(20, 4) NOT NULL DEFAULT 0 CHECK (unit_purchase_fcfa >= 0),
  transport_fcfa numeric(20, 4) NOT NULL DEFAULT 0 CHECK (transport_fcfa >= 0),
  customs_fcfa numeric(20, 4) NOT NULL DEFAULT 0 CHECK (customs_fcfa >= 0),
  other_fees_fcfa numeric(20, 4) NOT NULL DEFAULT 0 CHECK (other_fees_fcfa >= 0),
  pricing_coefficient numeric(12, 6) NOT NULL DEFAULT 1.250000 CHECK (pricing_coefficient > 0),
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_finance_lots_operation_id ON public.finance_lots (operation_id);

-- 4) Historique immuable des snapshots de coefficients
CREATE TABLE IF NOT EXISTS public.finance_coefficient_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lot_id uuid NOT NULL REFERENCES public.finance_lots(id) ON DELETE RESTRICT,
  old_coefficient numeric(12, 6),
  new_coefficient numeric(12, 6) NOT NULL CHECK (new_coefficient > 0),
  unit_landed_cost_fcfa numeric(20, 4) NOT NULL CHECK (unit_landed_cost_fcfa >= 0),
  selling_price_snapshot_fcfa numeric(20, 4) NOT NULL CHECK (selling_price_snapshot_fcfa >= 0),
  changed_by text NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_finance_snapshots_lot_id ON public.finance_coefficient_snapshots (lot_id, created_at DESC);

-- 5) Paiements manuels idempotents
CREATE TABLE IF NOT EXISTS public.finance_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_id uuid NOT NULL REFERENCES public.finance_operations(id) ON DELETE RESTRICT,
  investor_id text,
  amount_fcfa numeric(20, 4) NOT NULL CHECK (amount_fcfa > 0),
  payment_type text NOT NULL CHECK (payment_type IN ('capital_in', 'dividend_payout', 'early_withdrawal', 'refund', 'expense_settlement')),
  idempotency_key text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'validated' CHECK (status IN ('pending', 'validated', 'reversed')),
  validated_by text NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_finance_payments_operation_id ON public.finance_payments (operation_id, created_at DESC);

-- 6) Grand livre append-only (aucune suppression autorisée : écritures correctives compensatoires uniquement)
CREATE TABLE IF NOT EXISTS public.finance_ledger_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_id uuid NOT NULL REFERENCES public.finance_operations(id) ON DELETE RESTRICT,
  entry_type text NOT NULL CHECK (
    entry_type IN (
      'revenue',
      'cogs',
      'expense',
      'loss_imputation',
      'dividend_accrual',
      'early_withdrawal',
      'correction',
      'payment'
    )
  ),
  amount_fcfa numeric(20, 4) NOT NULL,
  related_entry_id uuid REFERENCES public.finance_ledger_entries(id) ON DELETE RESTRICT,
  reason text NOT NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_finance_ledger_operation_id ON public.finance_ledger_entries (operation_id, created_at DESC);

-- Trigger anti-suppression / anti-altération sur les tables immuables
CREATE OR REPLACE FUNCTION public.prevent_financial_record_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Suppression ou altération interdite sur %. Utilisez une écriture corrective compensatoire.', TG_TABLE_NAME;
END;
$$;

DROP TRIGGER IF EXISTS trg_no_delete_finance_ledger ON public.finance_ledger_entries;
CREATE TRIGGER trg_no_delete_finance_ledger
  BEFORE DELETE OR UPDATE ON public.finance_ledger_entries
  FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_record_mutation();

DROP TRIGGER IF EXISTS trg_no_delete_finance_snapshots ON public.finance_coefficient_snapshots;
CREATE TRIGGER trg_no_delete_finance_snapshots
  BEFORE DELETE OR UPDATE ON public.finance_coefficient_snapshots
  FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_record_mutation();

DROP TRIGGER IF EXISTS trg_no_delete_finance_payments ON public.finance_payments;
CREATE TRIGGER trg_no_delete_finance_payments
  BEFORE DELETE ON public.finance_payments
  FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_record_mutation();

-- Sécurité RLS (service_role complet, lecture contrôlée côté serveur)
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_lots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_coefficient_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_ledger_entries ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'audit_logs',
    'finance_operations',
    'finance_lots',
    'finance_coefficient_snapshots',
    'finance_payments',
    'finance_ledger_entries'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS service_role_all_%I ON public.%I', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY service_role_all_%I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)',
      tbl, tbl
    );
  END LOOP;
END $$;

-- Rechargement immédiat du cache PostgREST
NOTIFY pgrst, 'reload schema';
