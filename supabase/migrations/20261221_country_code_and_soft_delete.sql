-- Migration additive et sécurisée (zéro DROP, zéro TRUNCATE)
-- Ajoute country_code, is_deleted et deleted_at, active la synchro Realtime
-- et garantit que les éléments supprimés ne réapparaissent jamais.

-- 1. Colonnes additives sur public.products
ALTER TABLE IF EXISTS public.products
  ADD COLUMN IF NOT EXISTS country_code text,
  ADD COLUMN IF NOT EXISTS is_deleted boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

-- Contrainte douce ISO-2 (uniquement si absente)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'products_country_code_iso2_check'
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_country_code_iso2_check
      CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$');
  END IF;
END $$;

-- 2. Colonnes de suppression propre sur public.academic_resources
ALTER TABLE IF EXISTS public.academic_resources
  ADD COLUMN IF NOT EXISTS is_deleted boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

-- Index légers pour accélérer le filtrage storefront & mobile
CREATE INDEX IF NOT EXISTS idx_products_active_published
  ON public.products (is_deleted, deleted_at)
  WHERE is_deleted = false AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_academic_resources_active_published
  ON public.academic_resources (is_published, is_deleted, deleted_at, sort_order)
  WHERE is_published = true AND is_deleted = false AND deleted_at IS NULL;

-- 3. Nettoyage strict des politiques de lecture publique (ne jamais exposer les lignes supprimées)
-- Vérifiez d'abord vos noms de politiques existantes dans Supabase Dashboard > Authentication > Policies
-- avant d'exécuter si des politiques équivalentes existent déjà.
ALTER TABLE IF EXISTS public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.academic_resources ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'products'
      AND policyname = 'public_read_active_products'
  ) THEN
    CREATE POLICY public_read_active_products
      ON public.products
      FOR SELECT
      TO anon, authenticated
      USING (
        is_deleted = false
        AND deleted_at IS NULL
        AND COALESCE(is_published, true) = true
        AND COALESCE(is_active, true) = true
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'academic_resources'
      AND policyname = 'public_read_active_academic_resources'
  ) THEN
    CREATE POLICY public_read_active_academic_resources
      ON public.academic_resources
      FOR SELECT
      TO anon, authenticated
      USING (
        is_deleted = false
        AND deleted_at IS NULL
        AND is_published = true
      );
  END IF;
END $$;

-- Politique admin : vérifiez que votre rôle admin / claim JWT est bien utilisé
-- (adaptez la condition `auth.role() = 'authenticated'` à votre table `admins` si présente).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'products'
      AND policyname = 'authenticated_delete_products'
  ) THEN
    CREATE POLICY authenticated_delete_products
      ON public.products
      FOR DELETE
      TO authenticated
      USING (auth.uid() IS NOT NULL);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'academic_resources'
      AND policyname = 'authenticated_delete_academic_resources'
  ) THEN
    CREATE POLICY authenticated_delete_academic_resources
      ON public.academic_resources
      FOR DELETE
      TO authenticated
      USING (auth.uid() IS NOT NULL);
  END IF;
END $$;

-- 4. Publication Supabase Realtime (synchro instantanée Admin -> Site & Mobile)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.products;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.academic_resources;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.stores;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.investment_axes;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
