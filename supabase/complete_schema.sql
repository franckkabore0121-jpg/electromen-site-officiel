create extension if not exists pgcrypto;

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  display_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id text primary key,
  ref text not null default '',
  name text not null default '',
  brand text,
  category text not null default 'electronique',
  "categoryLabel" text not null default '',
  domain text not null default 'electronique',
  "subGroup" text,
  "subGroupLabel" text,
  price numeric not null default 0 check (price >= 0),
  "oldPrice" numeric,
  image text not null default '',
  "hasRealPhoto" boolean not null default false,
  description text not null default '',
  details jsonb not null default '[]'::jsonb,
  specs jsonb not null default '[]'::jsonb,
  stock integer not null default 0 check (stock >= 0),
  "inStock" boolean not null default false,
  "stockStatus" text not null default 'out_of_stock',
  "videoUrl" text,
  "isPublished" boolean not null default true,
  "isDraft" boolean not null default false,
  "isFeaturedOnHome" boolean not null default false,
  "isPremium" boolean not null default false,
  "isPromo" boolean not null default false,
  "isNew" boolean not null default false,
  "isNewArrival" boolean not null default false,
  "isFlashSale" boolean not null default false,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  badge text,
  "badgeStyle" text,
  images jsonb not null default '[]'::jsonb,
  "youtubeUrl" text,
  "datasheetUrl" text,
  "pdfUrl" text,
  "homeOrder" integer,
  "flashSaleDiscountPercent" numeric,
  "publishedOnMobile" boolean not null default true,
  "publishedOnWebsite" boolean not null default false
);

alter table public.products
  add column if not exists id text,
  add column if not exists ref text not null default '',
  add column if not exists name text not null default '',
  add column if not exists brand text,
  add column if not exists category text not null default 'electronique',
  add column if not exists "categoryLabel" text not null default '',
  add column if not exists domain text not null default 'electronique',
  add column if not exists "subGroup" text,
  add column if not exists "subGroupLabel" text,
  add column if not exists price numeric not null default 0,
  add column if not exists "oldPrice" numeric,
  add column if not exists image text not null default '',
  add column if not exists "hasRealPhoto" boolean not null default false,
  add column if not exists description text not null default '',
  add column if not exists details jsonb not null default '[]'::jsonb,
  add column if not exists specs jsonb not null default '[]'::jsonb,
  add column if not exists stock integer not null default 0,
  add column if not exists "inStock" boolean not null default false,
  add column if not exists "stockStatus" text not null default 'out_of_stock',
  add column if not exists "videoUrl" text,
  add column if not exists "isPublished" boolean not null default true,
  add column if not exists "isDraft" boolean not null default false,
  add column if not exists "isFeaturedOnHome" boolean not null default false,
  add column if not exists "isPremium" boolean not null default false,
  add column if not exists "isPromo" boolean not null default false,
  add column if not exists "isNew" boolean not null default false,
  add column if not exists "isNewArrival" boolean not null default false,
  add column if not exists "isFlashSale" boolean not null default false,
  add column if not exists "createdAt" timestamptz not null default now(),
  add column if not exists "updatedAt" timestamptz not null default now(),
  add column if not exists badge text,
  add column if not exists "badgeStyle" text,
  add column if not exists images jsonb not null default '[]'::jsonb,
  add column if not exists "youtubeUrl" text,
  add column if not exists "datasheetUrl" text,
  add column if not exists "pdfUrl" text,
  add column if not exists "homeOrder" integer,
  add column if not exists "flashSaleDiscountPercent" numeric,
  add column if not exists "publishedOnMobile" boolean not null default true,
  add column if not exists "publishedOnWebsite" boolean not null default false;

alter table public.products alter column id drop default;
alter table public.products alter column id type text using id::text;
update public.products set id = gen_random_uuid()::text where id is null;
alter table public.products
  alter column brand drop not null,
  alter column "subGroup" drop not null,
  alter column "subGroupLabel" drop not null,
  alter column "oldPrice" drop not null,
  alter column "videoUrl" drop not null,
  alter column badge drop not null,
  alter column "badgeStyle" drop not null,
  alter column "youtubeUrl" drop not null,
  alter column "datasheetUrl" drop not null,
  alter column "pdfUrl" drop not null,
  alter column "homeOrder" drop not null,
  alter column "flashSaleDiscountPercent" drop not null;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique,
  customer_name text not null,
  customer_phone text not null,
  city text not null,
  delivery_mode text not null check (delivery_mode in ('pickup', 'delivery')),
  items jsonb not null,
  total_fcfa numeric not null check (total_fcfa > 0),
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'completed', 'cancelled')),
  created_at timestamptz not null default now()
);

create table if not exists public.admin_users (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique,
  email text not null unique,
  role text not null default 'super_admin' check (role = 'super_admin'),
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_email text not null,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.categories
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists name text,
  add column if not exists slug text,
  add column if not exists display_order integer default 0,
  add column if not exists created_at timestamptz default now();

alter table public.orders
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists order_code text,
  add column if not exists customer_name text,
  add column if not exists customer_phone text,
  add column if not exists city text,
  add column if not exists delivery_mode text,
  add column if not exists items jsonb default '[]'::jsonb,
  add column if not exists total_fcfa numeric,
  add column if not exists status text default 'pending',
  add column if not exists created_at timestamptz default now();

alter table public.admin_users
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists user_id uuid,
  add column if not exists email text,
  add column if not exists role text default 'super_admin',
  add column if not exists is_active boolean default false,
  add column if not exists created_at timestamptz default now();

alter table public.admin_users drop constraint if exists admin_users_role_check;

alter table public.audit_logs
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists admin_email text,
  add column if not exists action text,
  add column if not exists entity text,
  add column if not exists entity_id text,
  add column if not exists details jsonb default '{}'::jsonb,
  add column if not exists created_at timestamptz default now();

update public.categories set id = gen_random_uuid() where id is null;
update public.categories set display_order = 0 where display_order is null;
update public.categories set created_at = now() where created_at is null;
update public.orders set id = gen_random_uuid() where id is null;
update public.orders set items = '[]'::jsonb where items is null;
update public.orders set status = 'pending' where status is null;
update public.orders set created_at = now() where created_at is null;
update public.admin_users set id = gen_random_uuid() where id is null;
update public.admin_users set role = 'super_admin' where role is distinct from 'super_admin';
update public.admin_users set is_active = false where is_active is null;
update public.admin_users set created_at = now() where created_at is null;
update public.audit_logs set id = gen_random_uuid() where id is null;
update public.audit_logs set details = '{}'::jsonb where details is null;
update public.audit_logs set created_at = now() where created_at is null;

alter table public.categories
  alter column id set default gen_random_uuid(),
  alter column id set not null,
  alter column name set not null,
  alter column slug set not null,
  alter column display_order set default 0,
  alter column display_order set not null,
  alter column created_at set default now(),
  alter column created_at set not null;

alter table public.orders
  alter column id set default gen_random_uuid(),
  alter column id set not null,
  alter column order_code set not null,
  alter column customer_name set not null,
  alter column customer_phone set not null,
  alter column city set not null,
  alter column delivery_mode set not null,
  alter column items set default '[]'::jsonb,
  alter column items set not null,
  alter column total_fcfa set not null,
  alter column status set default 'pending',
  alter column status set not null,
  alter column created_at set default now(),
  alter column created_at set not null;

alter table public.admin_users
  alter column id set default gen_random_uuid(),
  alter column id set not null,
  alter column email set not null,
  alter column role set default 'super_admin',
  alter column role set not null,
  alter column is_active set default false,
  alter column is_active set not null,
  alter column created_at set default now(),
  alter column created_at set not null;

alter table public.audit_logs
  alter column id set default gen_random_uuid(),
  alter column id set not null,
  alter column admin_email set not null,
  alter column action set not null,
  alter column entity set not null,
  alter column details set default '{}'::jsonb,
  alter column details set not null,
  alter column created_at set default now(),
  alter column created_at set not null;

do $$
declare
  table_name text;
begin
  foreach table_name in array array['categories', 'products', 'orders', 'admin_users', 'audit_logs']
  loop
    if not exists (
      select 1
      from pg_constraint
      where conrelid = format('public.%I', table_name)::regclass
        and contype = 'p'
    ) then
      execute format('alter table public.%I add primary key (id)', table_name);
    end if;
  end loop;
end;
$$;

create unique index if not exists categories_name_unique_idx on public.categories (name);
create unique index if not exists categories_slug_unique_idx on public.categories (slug);
create unique index if not exists orders_order_code_unique_idx on public.orders (order_code);
create unique index if not exists admin_users_user_id_unique_idx on public.admin_users (user_id);
create unique index if not exists admin_users_email_unique_idx on public.admin_users (email);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.products'::regclass
      and conname = 'products_price_check'
  ) then
    alter table public.products
      add constraint products_price_check check (price >= 0);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.products'::regclass
      and conname = 'products_stock_check'
  ) then
    alter table public.products
      add constraint products_stock_check check (stock >= 0);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.orders'::regclass
      and conname = 'orders_total_fcfa_check'
  ) then
    alter table public.orders
      add constraint orders_total_fcfa_check check (total_fcfa > 0);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.orders'::regclass
      and conname = 'orders_delivery_mode_check'
  ) then
    alter table public.orders
      add constraint orders_delivery_mode_check check (delivery_mode in ('pickup', 'delivery'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.orders'::regclass
      and conname = 'orders_status_check'
  ) then
    alter table public.orders
      add constraint orders_status_check
      check (status in ('pending', 'confirmed', 'completed', 'cancelled'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.admin_users'::regclass
      and conname = 'admin_users_role_check'
  ) then
    alter table public.admin_users
      add constraint admin_users_role_check check (role = 'super_admin');
  end if;
end;
$$;

create index if not exists products_category_idx on public.products (category);
create index if not exists orders_created_at_idx on public.orders (created_at desc);
create index if not exists audit_logs_created_at_idx on public.audit_logs (created_at desc);

insert into public.categories (name, slug, display_order)
values
  ('Informatique', 'informatique', 1),
  ('Électronique', 'electronique', 2),
  ('Électrotechnique', 'electrotechnique', 3)
on conflict do nothing;

insert into public.admin_users (email, role, is_active)
values ('franckkabore0121@gmail.com', 'super_admin', true)
on conflict (email) do update
set role = 'super_admin',
    is_active = true;

create or replace function public.is_electromen_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.admin_users admin
    where lower(admin.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and admin.role = 'super_admin'
      and admin.is_active = true
      and (admin.user_id is null or admin.user_id = auth.uid())
  );
$$;

create or replace function public.is_electromen_owner()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.admin_users admin
    where lower(admin.email) = 'franckkabore0121@gmail.com'
      and lower(admin.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and admin.role = 'super_admin'
      and admin.is_active = true
      and (admin.user_id is null or admin.user_id = auth.uid())
  );
$$;

create or replace function public.log_admin_access_denied()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  caller_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
begin
  if auth.uid() is null or caller_email = '' then
    raise exception 'Une session authentifiée est requise pour journaliser cette tentative.';
  end if;
  if public.is_electromen_admin() then
    raise exception 'Un compte administrateur autorisé ne peut pas journaliser un refus d’accès.';
  end if;

  insert into public.audit_logs (admin_email, action, entity, entity_id, details)
  values (
    caller_email,
    'access_denied',
    'admin',
    auth.uid()::text,
    jsonb_build_object('reason', 'inactive_or_unauthorized_account')
  );
end;
$$;

revoke all on function public.log_admin_access_denied() from public, anon;
grant execute on function public.log_admin_access_denied() to authenticated;

create or replace function public.protect_electromen_owner_access()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    if lower(old.email) = 'franckkabore0121@gmail.com' then
      raise exception 'Le compte propriétaire ne peut pas être supprimé.';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' and lower(old.email) = 'franckkabore0121@gmail.com'
     and (
       lower(new.email) <> 'franckkabore0121@gmail.com'
       or new.role <> 'super_admin'
       or new.is_active is distinct from true
     ) then
    raise exception 'Les droits du compte propriétaire ne peuvent pas être révoqués.';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_electromen_owner_access on public.admin_users;
create trigger protect_electromen_owner_access
before update or delete on public.admin_users
for each row execute function public.protect_electromen_owner_access();

create or replace function public.validate_public_order()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  line_item jsonb;
  item_sku text;
  item_quantity integer;
  item_price numeric;
  expected_total numeric := 0;
  product_row record;
begin
  if jsonb_typeof(new.items) <> 'array' then
    raise exception 'La commande doit contenir une liste d’articles.';
  end if;
  if jsonb_array_length(new.items) = 0 then
    raise exception 'La commande doit contenir au moins un article.';
  end if;
  if new.total_fcfa is null or new.total_fcfa <= 0 then
    raise exception 'Le total de la commande doit être supérieur à zéro.';
  end if;
  if length(trim(new.customer_name)) not between 2 and 120
     or length(trim(new.customer_phone)) not between 6 and 32
     or length(trim(new.city)) not between 2 and 120
     or new.delivery_mode not in ('pickup', 'delivery') then
    raise exception 'Les informations du client sont invalides.';
  end if;

  if (
    select count(*) from jsonb_array_elements(new.items) as item
  ) <> (
    select count(distinct item ->> 'sku') from jsonb_array_elements(new.items) as item
  ) then
    raise exception 'Les références de la commande doivent être uniques.';
  end if;

  for line_item in select value from jsonb_array_elements(new.items)
  loop
    if jsonb_typeof(line_item) <> 'object'
       or coalesce(line_item ->> 'sku', '') = ''
       or coalesce(line_item ->> 'quantity', '') !~ '^[1-9][0-9]*$'
       or coalesce(line_item ->> 'price_fcfa', '') !~ '^[0-9]+(\.[0-9]+)?$' then
      raise exception 'Un article de la commande est invalide.';
    end if;
    item_sku := line_item ->> 'sku';
    item_quantity := (line_item ->> 'quantity')::integer;
    item_price := (line_item ->> 'price_fcfa')::numeric;

    select price, stock, "isPublished", "isDraft", "publishedOnWebsite"
      into product_row
      from public.products
      where ref = item_sku or id = item_sku;

    if not found
       or not product_row."isPublished"
       or product_row."isDraft"
       or not product_row."publishedOnWebsite"
       or item_quantity > product_row.stock then
      raise exception 'Produit indisponible ou stock insuffisant : %', item_sku;
    end if;
    if item_price is distinct from product_row.price then
      raise exception 'Le prix a changé pour le produit : %', item_sku;
    end if;
    expected_total := expected_total + item_price * item_quantity;
  end loop;

  if expected_total <> new.total_fcfa then
    raise exception 'Le total de la commande est invalide.';
  end if;
  if new.order_code is null or length(trim(new.order_code)) = 0 then
    new.order_code := 'EM-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  end if;
  new.status := 'pending';
  return new;
end;
$$;

drop trigger if exists validate_public_order_before_insert on public.orders;
create trigger validate_public_order_before_insert
before insert on public.orders
for each row execute function public.validate_public_order();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'products'
     ) then
    alter publication supabase_realtime add table public.products;
  end if;
end;
$$;

alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.admin_users enable row level security;
alter table public.audit_logs enable row level security;

revoke all on public.categories, public.products, public.orders, public.admin_users, public.audit_logs
  from anon, authenticated;
grant select on public.categories, public.products to anon, authenticated;
grant insert, update, delete on public.categories, public.products to authenticated;
grant insert (order_code, customer_name, customer_phone, city, delivery_mode, items, total_fcfa, status)
  on public.orders to anon, authenticated;
grant select, update on public.orders to authenticated;
grant select, insert, update, delete on public.admin_users, public.audit_logs to authenticated;

do $$
declare
  existing_policy record;
begin
  for existing_policy in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('categories', 'products', 'orders', 'admin_users', 'audit_logs')
  loop
    execute format(
      'drop policy %I on %I.%I',
      existing_policy.policyname,
      existing_policy.schemaname,
      existing_policy.tablename
    );
  end loop;
end;
$$;

drop policy if exists "Public can read categories" on public.categories;
create policy "Public can read categories"
  on public.categories for select to anon, authenticated using (true);
drop policy if exists "Admins can manage categories" on public.categories;
create policy "Admins can manage categories"
  on public.categories for all to authenticated
  using (public.is_electromen_admin())
  with check (public.is_electromen_admin());

drop policy if exists "Public can read active products" on public.products;
drop policy if exists "Public can read published website products" on public.products;
create policy "Public can read published website products"
  on public.products for select to anon, authenticated
  using ("isPublished" = true and "isDraft" = false and "publishedOnWebsite" = true);
drop policy if exists "Admins can manage products" on public.products;
create policy "Admins can manage products"
  on public.products for all to authenticated
  using (public.is_electromen_admin())
  with check (public.is_electromen_admin());

drop policy if exists "Public can submit validated orders" on public.orders;
create policy "Public can submit validated orders"
  on public.orders for insert to anon, authenticated
  with check (
    total_fcfa > 0
    and jsonb_typeof(items) = 'array'
    and jsonb_array_length(items) > 0
    and length(trim(customer_name)) between 2 and 120
    and length(trim(customer_phone)) between 6 and 32
    and length(trim(city)) between 2 and 120
    and delivery_mode in ('pickup', 'delivery')
    and status = 'pending'
  );
drop policy if exists "Admins can read orders" on public.orders;
create policy "Admins can read orders"
  on public.orders for select to authenticated
  using (public.is_electromen_admin());
drop policy if exists "Admins can update orders" on public.orders;
create policy "Admins can update orders"
  on public.orders for update to authenticated
  using (public.is_electromen_admin())
  with check (public.is_electromen_admin());

drop policy if exists "Admins can manage admin users" on public.admin_users;
drop policy if exists "Owner can manage admin users" on public.admin_users;
drop policy if exists "Admins can read own access" on public.admin_users;
create policy "Owner can manage admin users"
  on public.admin_users for all to authenticated
  using (public.is_electromen_owner())
  with check (public.is_electromen_owner());
create policy "Admins can read own access"
  on public.admin_users for select to authenticated
  using (
    lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    and role = 'super_admin'
    and is_active = true
    and (user_id is null or user_id = auth.uid())
  );

drop policy if exists "Admins can manage audit logs" on public.audit_logs;
create policy "Admins can manage audit logs"
  on public.audit_logs for all to authenticated
  using (public.is_electromen_admin())
  with check (
    public.is_electromen_admin()
    and lower(admin_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
