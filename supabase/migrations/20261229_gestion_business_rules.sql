-- Additive idempotent migration for ELECTRO-MEN /gestion business rules.
-- Preserves all existing storefront, auth, OTP, SMTP, and mobile app tables.

-- 1. Extend default permissions JSONB on gestion_managers:
--    - Adds view_investors, confirm_training_payments, confirm_client_payments,
--      confirm_investor_payments, manage_dividends (enabled by default).
--    - Strictly sets manage_products = false by default (only main admin can enable).
ALTER TABLE public.gestion_managers
  ALTER COLUMN permissions SET DEFAULT jsonb_build_object(
    'view_investments', true,
    'confirm_investments', true,
    'view_investors', true,
    'view_orders', true,
    'manage_orders', true,
    'view_payments', true,
    'confirm_training_payments', true,
    'confirm_client_payments', true,
    'confirm_investor_payments', true,
    'manage_dividends', true,
    'manage_products', false
  );

-- Safely merge missing keys into existing rows without overwriting explicit admin settings.
UPDATE public.gestion_managers
SET permissions = jsonb_build_object(
  'view_investments', true,
  'confirm_investments', true,
  'view_investors', true,
  'view_orders', true,
  'manage_orders', true,
  'view_payments', true,
  'confirm_training_payments', true,
  'confirm_client_payments', true,
  'confirm_investor_payments', true,
  'manage_dividends', true,
  'manage_products', false
) || COALESCE(permissions, '{}'::jsonb)
WHERE NOT (
  COALESCE(permissions, '{}'::jsonb) ? 'view_investors'
  AND COALESCE(permissions, '{}'::jsonb) ? 'confirm_training_payments'
  AND COALESCE(permissions, '{}'::jsonb) ? 'confirm_client_payments'
  AND COALESCE(permissions, '{}'::jsonb) ? 'confirm_investor_payments'
  AND COALESCE(permissions, '{}'::jsonb) ? 'manage_dividends'
  AND COALESCE(permissions, '{}'::jsonb) ? 'manage_products'
);

-- 2. Add audit/tracking columns on payment, training, dividend, and order tables when present.
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'orders',
    'payments',
    'client_payments',
    'training_payments',
    'formation_payments',
    'dividend_distributions',
    'dividends'
  ] LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format(
        'ALTER TABLE public.%I
           ADD COLUMN IF NOT EXISTS confirmed_by text,
           ADD COLUMN IF NOT EXISTS confirmed_at timestamptz,
           ADD COLUMN IF NOT EXISTS source text,
           ADD COLUMN IF NOT EXISTS decision_note text',
        tbl
      );
    END IF;
  END LOOP;
END $$;

-- 3. Add optional Realtime publication coverage for tables that exist in this database.
DO $$
DECLARE
  tbl text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY ARRAY[
      'investors',
      'payments',
      'client_payments',
      'training_payments',
      'formation_payments',
      'dividend_distributions',
      'dividends'
    ] LOOP
      IF to_regclass('public.' || tbl) IS NOT NULL AND NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = tbl
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
      END IF;
    END LOOP;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
