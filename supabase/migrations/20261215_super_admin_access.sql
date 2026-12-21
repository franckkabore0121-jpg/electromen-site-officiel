begin;

alter table public.admin_users
  add column if not exists is_active boolean not null default false;

alter table public.admin_users
  drop constraint if exists admin_users_role_check;

update public.admin_users
set role = 'super_admin'
where role is distinct from 'super_admin';

update public.admin_users
set is_active = false
where is_active is null;

alter table public.admin_users
  alter column role set default 'super_admin',
  alter column role set not null,
  alter column is_active set default false,
  alter column is_active set not null,
  add constraint admin_users_role_check check (role = 'super_admin');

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

alter table public.admin_users enable row level security;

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

commit;
