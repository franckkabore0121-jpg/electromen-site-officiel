-- Additive idempotent migration: align Website destination columns for
-- investment operations, academic resources, products, and dynamic stores.
-- Safe to run multiple times (zero DROP, zero TRUNCATE).

-- 1. Dynamic columns on public.stores (4+ boutiques managed from Admin)
ALTER TABLE IF EXISTS public.stores
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS subtitle text,
  ADD COLUMN IF NOT EXISTS location text,
  ADD COLUMN IF NOT EXISTS whatsapp text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS country_code text DEFAULT 'BF',
  ADD COLUMN IF NOT EXISTS dial_code text DEFAULT '+226',
  ADD COLUMN IF NOT EXISTS status text DEFAULT 'open',
  ADD COLUMN IF NOT EXISTS is_open boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS icon text,
  ADD COLUMN IF NOT EXISTS image_url text,
  ADD COLUMN IF NOT EXISTS is_deleted boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

-- 2. Website destination columns on public.products & public.academic_resources
ALTER TABLE IF EXISTS public.products
  ADD COLUMN IF NOT EXISTS published_on_website boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS destination text DEFAULT 'all',
  ADD COLUMN IF NOT EXISTS photo_url text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

ALTER TABLE IF EXISTS public.academic_resources
  ADD COLUMN IF NOT EXISTS published_on_website boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS destination text DEFAULT 'all',
  ADD COLUMN IF NOT EXISTS image_url text;

-- 3. Website destination + safe reference/id columns on investment tables (when present)
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['investment_offers', 'investment_operations', 'investments'] LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format(
        'ALTER TABLE public.%I
           ADD COLUMN IF NOT EXISTS reference text,
           ADD COLUMN IF NOT EXISTS published_on_website boolean NOT NULL DEFAULT false,
           ADD COLUMN IF NOT EXISTS destination text DEFAULT ''mobile'',
           ADD COLUMN IF NOT EXISTS is_deleted boolean NOT NULL DEFAULT false,
           ADD COLUMN IF NOT EXISTS deleted_at timestamptz',
        tbl
      );

      IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        BEGIN
          EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
        EXCEPTION WHEN duplicate_object THEN NULL;
        END;
      END IF;
    END IF;
  END LOOP;
END $$;

-- 4. Ensure PostgREST refreshes schema cache immediately
NOTIFY pgrst, 'reload schema';
