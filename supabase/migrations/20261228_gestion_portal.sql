-- Additive idempotent migration for ELECTRO-MEN Gestion (/gestion)
-- Uses the existing single Supabase database (zero separate DB, zero DROP/TRUNCATE).

-- 1. Managers & dynamic permissions table
CREATE TABLE IF NOT EXISTS public.gestion_managers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  full_name text,
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'gestion',
  extra_roles text[] NOT NULL DEFAULT ARRAY[]::text[],
  permissions jsonb NOT NULL DEFAULT jsonb_build_object(
    'view_investments', true,
    'confirm_investments', true,
    'view_orders', true,
    'manage_orders', true,
    'view_payments', true
  ),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gestion_managers_email
  ON public.gestion_managers (lower(email));

CREATE INDEX IF NOT EXISTS idx_gestion_managers_active
  ON public.gestion_managers (is_active);

-- 2. Audit logs table (shared between /gestion and mobile Admin)
CREATE TABLE IF NOT EXISTS public.gestion_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id text,
  actor_email text,
  actor_role text DEFAULT 'gestion',
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  source text NOT NULL DEFAULT 'gestion_web',
  summary text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gestion_audit_logs_created_at
  ON public.gestion_audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_gestion_audit_logs_entity
  ON public.gestion_audit_logs (entity_type, entity_id);

-- 3. Auto-update updated_at trigger on gestion_managers
CREATE OR REPLACE FUNCTION public.touch_gestion_managers_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_gestion_managers_updated_at ON public.gestion_managers;
CREATE TRIGGER trg_gestion_managers_updated_at
  BEFORE UPDATE ON public.gestion_managers
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_gestion_managers_updated_at();

-- 4. Add tracking columns to existing investment / payment tables when present
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'investments',
    'investment_operations',
    'investment_offers',
    'share_subscriptions',
    'fund_requests'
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

-- 5. Enable Row Level Security
ALTER TABLE public.gestion_managers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gestion_audit_logs ENABLE ROW LEVEL SECURITY;

-- Protect password hashes strictly: anon cannot read or write gestion_managers directly.
-- Server-side /api/gestion/* endpoints use SUPABASE_SERVICE_ROLE_KEY.
DROP POLICY IF EXISTS "No direct anon access to gestion_managers" ON public.gestion_managers;
DROP POLICY IF EXISTS "Service role manages gestion_managers" ON public.gestion_managers;
CREATE POLICY "Service role manages gestion_managers"
  ON public.gestion_managers
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Audit logs: public/anon read & insert restricted to non-destructive append for /gestion test phase
-- Tighten to service_role / authenticated once GESTION_AUTH_REQUIRED is enabled in production.
DROP POLICY IF EXISTS "Read gestion_audit_logs" ON public.gestion_audit_logs;
CREATE POLICY "Read gestion_audit_logs"
  ON public.gestion_audit_logs
  FOR SELECT
  TO anon, authenticated, service_role
  USING (true);

DROP POLICY IF EXISTS "Insert gestion_audit_logs" ON public.gestion_audit_logs;
CREATE POLICY "Insert gestion_audit_logs"
  ON public.gestion_audit_logs
  FOR INSERT
  TO anon, authenticated, service_role
  WITH CHECK (source IN ('gestion_web', 'admin_mobile', 'system'));

-- 6. Enable Realtime on audit logs and managers
DO $$
DECLARE
  tbl text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY ARRAY['gestion_audit_logs', 'gestion_managers'] LOOP
      IF NOT EXISTS (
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
