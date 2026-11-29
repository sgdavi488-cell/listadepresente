-- Hardening migration for Lista de Presentes
-- Apply after the original supabase/schema.sql. Safe to run more than once.

create extension if not exists pgcrypto;

-- Consistent timestamps for mutable records.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

alter table public.gifts
  add column if not exists updated_at timestamptz not null default now();

drop trigger if exists gifts_set_updated_at on public.gifts;
create trigger gifts_set_updated_at
before update on public.gifts
for each row execute function public.set_updated_at();

alter table public.gift_reservations
  add column if not exists updated_at timestamptz not null default now();

drop trigger if exists gift_reservations_set_updated_at on public.gift_reservations;
create trigger gift_reservations_set_updated_at
before update on public.gift_reservations
for each row execute function public.set_updated_at();

-- One configurable birthday record. No invented/default personal data.
create table if not exists public.birthday_settings (
  id boolean primary key default true check (id = true),
  birthday_person text,
  birthday_date date,
  title text not null default 'Minha Lista de Presentes',
  subtitle text not null default 'Escolha com carinho, presenteie com alegria!',
  message text,
  image_url text,
  updated_at timestamptz not null default now()
);

drop trigger if exists birthday_settings_set_updated_at on public.birthday_settings;
create trigger birthday_settings_set_updated_at
before update on public.birthday_settings
for each row execute function public.set_updated_at();

alter table public.birthday_settings enable row level security;
revoke all on public.birthday_settings from anon, authenticated;
grant select on public.birthday_settings to anon, authenticated;
grant insert, update on public.birthday_settings to authenticated;

drop policy if exists "Public can view birthday settings" on public.birthday_settings;
create policy "Public can view birthday settings"
on public.birthday_settings for select to anon, authenticated using (true);

drop policy if exists "Admins manage birthday settings" on public.birthday_settings;
create policy "Admins manage birthday settings"
on public.birthday_settings for all to authenticated
using (public.is_admin()) with check (public.is_admin());

-- Private audit trail: it deliberately does not copy guest names into history.
create table if not exists public.gift_activity (
  id bigint generated always as identity primary key,
  gift_id uuid,
  reservation_id uuid,
  action text not null check (action in (
    'reserved', 'reservation_cancelled', 'marked_purchased',
    'gift_created', 'gift_updated', 'gift_deleted'
  )),
  actor_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists gift_activity_gift_id_created_at_idx
  on public.gift_activity(gift_id, created_at desc);

alter table public.gift_activity enable row level security;
revoke all on public.gift_activity from anon, authenticated;
grant select on public.gift_activity to authenticated;

drop policy if exists "Admins read gift activity" on public.gift_activity;
create policy "Admins read gift activity"
on public.gift_activity for select to authenticated
using (public.is_admin());

create or replace function public.audit_gift_reservation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.gift_activity(gift_id, reservation_id, action, actor_user_id)
    values (new.gift_id, new.id, 'reserved', auth.uid());
    return new;
  elsif tg_op = 'DELETE' then
    insert into public.gift_activity(gift_id, reservation_id, action, actor_user_id)
    values (old.gift_id, old.id, 'reservation_cancelled', auth.uid());
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists gift_reservation_audit on public.gift_reservations;
create trigger gift_reservation_audit
after insert or delete on public.gift_reservations
for each row execute function public.audit_gift_reservation();

create or replace function public.audit_gift_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status is distinct from new.status and new.status = 'purchased' then
    insert into public.gift_activity(gift_id, action, actor_user_id)
    values (new.id, 'marked_purchased', auth.uid());
  end if;
  return new;
end;
$$;

drop trigger if exists gift_status_audit on public.gifts;
create trigger gift_status_audit
after update of status on public.gifts
for each row execute function public.audit_gift_status();

-- Keep reservation creation atomic. The conditional UPDATE obtains the row lock;
-- a concurrent caller rechecks status after waiting and cannot reserve twice.
create or replace function public.reserve_gift(p_gift_id uuid, p_guest_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  clean_name text := trim(coalesce(p_guest_name, ''));
begin
  if char_length(clean_name) < 2 or char_length(clean_name) > 80 then
    raise exception 'Informe um nome entre 2 e 80 caracteres.';
  end if;

  update public.gifts
     set status = 'reserved'
   where id = p_gift_id
     and status = 'available';

  if not found then
    raise exception 'Este presente não está mais disponível.';
  end if;

  insert into public.gift_reservations(gift_id, guest_name)
  values (p_gift_id, clean_name);
end;
$$;

-- Privileged procedures always verify the authenticated admin server-side.
create or replace function public.admin_release_gift(p_gift_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Acesso não autorizado.';
  end if;

  update public.gifts
     set status = 'available'
   where id = p_gift_id
     and status = 'reserved';

  if not found then
    raise exception 'Este presente não possui uma reserva ativa.';
  end if;

  delete from public.gift_reservations where gift_id = p_gift_id;
end;
$$;

create or replace function public.admin_mark_purchased(p_gift_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Acesso não autorizado.';
  end if;

  update public.gifts
     set status = 'purchased'
   where id = p_gift_id
     and status = 'reserved';

  if not found then
    raise exception 'Somente presentes reservados podem ser marcados como comprados.';
  end if;
end;
$$;

revoke all on function public.reserve_gift(uuid, text) from public;
grant execute on function public.reserve_gift(uuid, text) to anon, authenticated;
revoke all on function public.admin_release_gift(uuid) from public, anon;
grant execute on function public.admin_release_gift(uuid) to authenticated;
revoke all on function public.admin_mark_purchased(uuid) from public, anon;
grant execute on function public.admin_mark_purchased(uuid) to authenticated;
revoke all on function public.audit_gift_reservation() from public, anon, authenticated;
revoke all on function public.audit_gift_status() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;

-- Realtime only exposes the public gift status table and public birthday settings.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'gifts'
  ) then
    alter publication supabase_realtime add table public.gifts;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'birthday_settings'
  ) then
    alter publication supabase_realtime add table public.birthday_settings;
  end if;
end;
$$;

-- Intentionally no SELECT policy for gift_reservations for anonymous users.
-- Guest names remain accessible only through the admin-only reservation policy.
