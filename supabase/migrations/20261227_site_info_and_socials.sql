-- Additive idempotent migration: optional social links and business info
-- managed from the Admin space and displayed on the public storefront.
-- Safe to run multiple times (zero DROP, zero TRUNCATE).

ALTER TABLE IF EXISTS public.site_settings
  ADD COLUMN IF NOT EXISTS youtube_url text,
  ADD COLUMN IF NOT EXISTS facebook_url text,
  ADD COLUMN IF NOT EXISTS tiktok_url text,
  ADD COLUMN IF NOT EXISTS contact_whatsapp text,
  ADD COLUMN IF NOT EXISTS contact_location text,
  ADD COLUMN IF NOT EXISTS contact_hours text;

-- Refresh PostgREST schema cache so newly added columns are readable immediately.
NOTIFY pgrst, 'reload schema';
