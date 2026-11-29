-- Lista de Presentes: schema seguro para Supabase
create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.gifts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 100),
  description text,
  category text not null default 'Outros' check (category in ('Tecnologia','Moda','Beleza','Livros','Decoração','Experiências','Outros')),
  price numeric(10,2) check (price is null or price >= 0),
  image_url text,
  purchase_url text,
  status text not null default 'available' check (status in ('available','reserved','purchased')),
  created_at timestamptz not null default now()
);

-- Dados pessoais dos convidados ficam isolados nesta tabela.
create table if not exists public.gift_reservations (
  id uuid primary key default gen_random_uuid(),
  gift_id uuid not null unique references public.gifts(id) on delete cascade,
  guest_name text not null check (char_length(guest_name) between 2 and 80),
  created_at timestamptz not null default now()
);

-- Privilégios explícitos: RLS continua sendo a camada de autorização.
grant usage on schema public to anon, authenticated;
revoke all on public.admin_users from anon, authenticated;
grant select on public.admin_users to authenticated;
revoke all on public.gifts from anon, authenticated;
grant select on public.gifts to anon, authenticated;
grant insert, update, delete on public.gifts to authenticated;
revoke all on public.gift_reservations from anon, authenticated;
grant select, delete on public.gift_reservations to authenticated;

create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid());
$$;

alter table public.admin_users enable row level security;
alter table public.gifts enable row level security;
alter table public.gift_reservations enable row level security;

drop policy if exists "Public can view gifts" on public.gifts;
create policy "Public can view gifts" on public.gifts for select to anon, authenticated using (true);

drop policy if exists "Admins manage gifts" on public.gifts;
create policy "Admins manage gifts" on public.gifts for all to authenticated
using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admins view own admin record" on public.admin_users;
create policy "Admins view own admin record" on public.admin_users for select to authenticated
using (user_id = auth.uid());

drop policy if exists "Admins read reservations" on public.gift_reservations;
create policy "Admins read reservations" on public.gift_reservations for select to authenticated
using (public.is_admin());

drop policy if exists "Admins delete reservations" on public.gift_reservations;
create policy "Admins delete reservations" on public.gift_reservations for delete to authenticated
using (public.is_admin());

-- Reserva atômica: somente uma chamada consegue alterar available -> reserved.
create or replace function public.reserve_gift(p_gift_id uuid, p_guest_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_guest_name is null or char_length(trim(p_guest_name)) < 2 or char_length(trim(p_guest_name)) > 80 then
    raise exception 'Informe um nome entre 2 e 80 caracteres.';
  end if;

  update public.gifts
    set status = 'reserved'
    where id = p_gift_id and status = 'available';

  if not found then
    raise exception 'Este presente não está mais disponível.';
  end if;

  insert into public.gift_reservations(gift_id, guest_name)
    values (p_gift_id, trim(p_guest_name));
end;
$$;

create or replace function public.admin_release_gift(p_gift_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Acesso não autorizado.'; end if;
  delete from public.gift_reservations where gift_id = p_gift_id;
  update public.gifts set status = 'available' where id = p_gift_id and status = 'reserved';
end;
$$;

create or replace function public.admin_mark_purchased(p_gift_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Acesso não autorizado.'; end if;
  update public.gifts set status = 'purchased' where id = p_gift_id and status = 'reserved';
  if not found then raise exception 'Somente presentes reservados podem ser marcados como comprados.'; end if;
end;
$$;

revoke all on function public.reserve_gift(uuid,text) from public;
grant execute on function public.reserve_gift(uuid,text) to anon, authenticated;
revoke all on function public.admin_release_gift(uuid) from public;
grant execute on function public.admin_release_gift(uuid) to authenticated;
revoke all on function public.admin_mark_purchased(uuid) from public;
grant execute on function public.admin_mark_purchased(uuid) to authenticated;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- Habilita atualizações em tempo real para os cards públicos.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'gifts'
  ) then
    alter publication supabase_realtime add table public.gifts;
  end if;
end $$;

-- CONFIGURAÇÃO DO ADMINISTRADOR:
-- 1) Crie o usuário em Supabase > Authentication > Users.
-- 2) Copie o UUID do usuário e execute:
-- insert into public.admin_users (user_id) values ('UUID-DO-USUARIO');
--
-- IMPORTANTE: não crie política pública de SELECT para gift_reservations.
-- O nome do convidado nunca deve ser enviado para visitantes anônimos.
