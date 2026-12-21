create table if not exists public.stores (
  id text primary key,
  title text not null,
  description text not null,
  product_category text not null,
  sort_order integer not null default 0,
  is_published boolean not null default false
);

create table if not exists public.academic_resources (
  id text primary key,
  title text not null,
  summary text not null,
  subject text not null,
  format text not null,
  level text not null,
  duration text not null,
  sort_order integer not null default 0,
  is_published boolean not null default false
);

create table if not exists public.investment_axes (
  id text primary key,
  title text not null,
  description text not null,
  signal text not null,
  sort_order integer not null default 0,
  is_published boolean not null default false
);

alter table public.stores enable row level security;
alter table public.academic_resources enable row level security;
alter table public.investment_axes enable row level security;

grant select on public.stores, public.academic_resources, public.investment_axes to anon, authenticated;

drop policy if exists "Public can read published stores" on public.stores;
create policy "Public can read published stores"
  on public.stores for select to anon, authenticated
  using (is_published = true);

drop policy if exists "Public can read published academic resources" on public.academic_resources;
create policy "Public can read published academic resources"
  on public.academic_resources for select to anon, authenticated
  using (is_published = true);

drop policy if exists "Public can read published investment axes" on public.investment_axes;
create policy "Public can read published investment axes"
  on public.investment_axes for select to anon, authenticated
  using (is_published = true);
