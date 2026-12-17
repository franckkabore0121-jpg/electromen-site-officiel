ALTER TABLE public.products ADD COLUMN IF NOT EXISTS id text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS ref text NOT NULL DEFAULT '';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS name text NOT NULL DEFAULT '';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS brand text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'electronique';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "categoryLabel" text NOT NULL DEFAULT '';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS domain text NOT NULL DEFAULT 'electronique';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "subGroup" text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "subGroupLabel" text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS price numeric NOT NULL DEFAULT 0;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "oldPrice" numeric;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS image text NOT NULL DEFAULT '';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "hasRealPhoto" boolean NOT NULL DEFAULT false;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS details jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS specs jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS stock integer NOT NULL DEFAULT 0;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "inStock" boolean NOT NULL DEFAULT false;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "stockStatus" text NOT NULL DEFAULT 'out_of_stock';
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "videoUrl" text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "isPublished" boolean NOT NULL DEFAULT true;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "isDraft" boolean NOT NULL DEFAULT false;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "isFeaturedOnHome" boolean NOT NULL DEFAULT false;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "isPremium" boolean NOT NULL DEFAULT false;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "isPromo" boolean NOT NULL DEFAULT false;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "isNew" boolean NOT NULL DEFAULT false;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "isNewArrival" boolean NOT NULL DEFAULT false;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "isFlashSale" boolean NOT NULL DEFAULT false;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "createdAt" timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "updatedAt" timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS badge text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "badgeStyle" text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS images jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "youtubeUrl" text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "datasheetUrl" text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "pdfUrl" text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "homeOrder" integer;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "flashSaleDiscountPercent" numeric;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "publishedOnMobile" boolean NOT NULL DEFAULT true;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS "publishedOnWebsite" boolean NOT NULL DEFAULT false;

ALTER TABLE public.products ALTER COLUMN id DROP DEFAULT;
ALTER TABLE public.products ALTER COLUMN id TYPE text USING id::text;
UPDATE public.products SET id = gen_random_uuid()::text WHERE id IS NULL;
ALTER TABLE public.products ALTER COLUMN id SET NOT NULL;
ALTER TABLE public.products
  ALTER COLUMN brand DROP NOT NULL,
  ALTER COLUMN "subGroup" DROP NOT NULL,
  ALTER COLUMN "subGroupLabel" DROP NOT NULL,
  ALTER COLUMN "oldPrice" DROP NOT NULL,
  ALTER COLUMN "videoUrl" DROP NOT NULL,
  ALTER COLUMN badge DROP NOT NULL,
  ALTER COLUMN "badgeStyle" DROP NOT NULL,
  ALTER COLUMN "youtubeUrl" DROP NOT NULL,
  ALTER COLUMN "datasheetUrl" DROP NOT NULL,
  ALTER COLUMN "pdfUrl" DROP NOT NULL,
  ALTER COLUMN "homeOrder" DROP NOT NULL,
  ALTER COLUMN "flashSaleDiscountPercent" DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.products'::regclass
      AND contype = 'p'
  ) THEN
    ALTER TABLE public.products ADD PRIMARY KEY (id);
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
