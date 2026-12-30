-- Additive migration: global site settings for conditional Investor space button
-- and mobile deep-link / APK release fallback configuration.
-- Safe to run multiple times (idempotent).

CREATE TABLE IF NOT EXISTS public.site_settings (
  id text PRIMARY KEY DEFAULT 'global',
  investments_open boolean NOT NULL DEFAULT false,
  investor_deep_link text NOT NULL DEFAULT 'electromen://investor',
  latest_apk_url text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT site_settings_singleton CHECK (id = 'global')
);

-- Seed the singleton row without overwriting any existing admin configuration.
INSERT INTO public.site_settings (id, investments_open, investor_deep_link, latest_apk_url)
VALUES ('global', false, 'electromen://investor', NULL)
ON CONFLICT (id) DO NOTHING;

-- Trigger to keep updated_at fresh on updates.
CREATE OR REPLACE FUNCTION public.touch_site_settings_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_site_settings_updated_at ON public.site_settings;
CREATE TRIGGER trg_site_settings_updated_at
  BEFORE UPDATE ON public.site_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_site_settings_updated_at();

-- Enable Row Level Security.
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

-- Public storefront can read site settings in real time.
DROP POLICY IF EXISTS "Public can read site_settings" ON public.site_settings;
CREATE POLICY "Public can read site_settings"
  ON public.site_settings
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- Authenticated admin users can update site settings.
-- Adjust this check to match your admin role claim if present (e.g. app_metadata.role = 'admin').
DROP POLICY IF EXISTS "Authenticated can update site_settings" ON public.site_settings;
CREATE POLICY "Authenticated can update site_settings"
  ON public.site_settings
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Enable Supabase Realtime updates for public.site_settings when publication exists.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'site_settings'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.site_settings;
    END IF;
  END IF;
END;
$$;
