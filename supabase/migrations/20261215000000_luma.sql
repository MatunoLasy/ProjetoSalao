-- =========================================================
-- LUMA · banco de dados no Supabase
-- Cole tudo no SQL Editor do Supabase e clique em "Run".
-- Pode rodar de novo sem problema (não apaga dados).
-- =========================================================

-- ---------- Tabelas ----------

-- Um salão = um cliente do LUMA. Os dados do sistema (agenda, comandas, clientes…)
-- ficam no campo "data". "version" aumenta a cada gravação para evitar que um
-- aparelho apague, sem querer, o que outro acabou de salvar.
create table if not exists public.salons (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references auth.users (id) on delete cascade,
  name        text not null default 'Meu Salão',
  data        jsonb not null default '{}'::jsonb,
  version     bigint not null default 0,
  updated_at  timestamptz not null default now(),
  updated_by  uuid,
  created_at  timestamptz not null default now()
);

-- Quem pode entrar em cada salão, e com qual função.
create table if not exists public.salon_members (
  salon_id    uuid not null references public.salons (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        text not null check (role in ('admin', 'recepcao', 'profissional')),
  pro_id      text not null default '',
  name        text not null default '',
  email       text not null default '',
  photo       text not null default '',
  created_at  timestamptz not null default now(),
  primary key (salon_id, user_id)
);
create index if not exists salon_members_user_idx on public.salon_members (user_id);

-- Assinatura do salão no Mercado Pago. Só o servidor (funções) escreve aqui.
create table if not exists public.subscriptions (
  salon_id           uuid primary key references public.salons (id) on delete cascade,
  plan               text not null check (plan in ('mensal', 'anual')),
  status             text not null default 'pending',
  mp_preapproval_id  text unique,
  payer_email        text,
  next_payment_date  timestamptz,
  paid_until         timestamptz,
  updated_at         timestamptz not null default now()
);

-- ---------- Funções auxiliares ----------

create or replace function public.is_member(p_salon uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.salon_members where salon_id = p_salon and user_id = auth.uid());
$$;

create or replace function public.is_admin(p_salon uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.salon_members where salon_id = p_salon and user_id = auth.uid() and role = 'admin');
$$;

-- ---------- Regras de acesso (RLS) ----------
-- Cada pessoa só enxerga o salão do qual faz parte.

alter table public.salons enable row level security;
alter table public.salon_members enable row level security;
alter table public.subscriptions enable row level security;

drop policy if exists "membros leem o salão" on public.salons;
create policy "membros leem o salão" on public.salons for select to authenticated using (public.is_member(id));

drop policy if exists "membros veem a equipe" on public.salon_members;
create policy "membros veem a equipe" on public.salon_members for select to authenticated using (public.is_member(salon_id));

drop policy if exists "membros veem a assinatura" on public.subscriptions;
create policy "membros veem a assinatura" on public.subscriptions for select to authenticated using (public.is_member(salon_id));

-- Ninguém grava direto nas tabelas: só pelas funções abaixo (ou pelo servidor).
revoke insert, update, delete on public.salons, public.salon_members, public.subscriptions from anon, authenticated;
revoke all on public.salons, public.salon_members, public.subscriptions from anon;

-- ---------- Funções chamadas pelo app ----------

-- Cria o salão da pessoa que acabou de se cadastrar (ou devolve o que ela já tem).
create or replace function public.create_salon(p_salon_name text default '', p_user_name text default '')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_email text;
begin
  if v_uid is null then raise exception 'não autenticado'; end if;
  select salon_id into v_id from public.salon_members where user_id = v_uid order by created_at limit 1;
  if v_id is not null then return v_id; end if;
  select email into v_email from auth.users where id = v_uid;
  insert into public.salons (owner_id, name) values (v_uid, coalesce(nullif(trim(p_salon_name), ''), 'Meu Salão')) returning id into v_id;
  insert into public.salon_members (salon_id, user_id, role, name, email)
    values (v_id, v_uid, 'admin', coalesce(nullif(trim(p_user_name), ''), split_part(v_email, '@', 1)), coalesce(v_email, ''));
  return v_id;
end $$;

-- Salão, função e assinatura de quem está logado.
create or replace function public.my_salon()
returns table (salon_id uuid, salon_name text, role text, pro_id text, member_name text, photo text, version bigint,
               plan text, sub_status text, next_payment_date timestamptz, paid_until timestamptz)
language sql stable security definer set search_path = public as $$
  select m.salon_id, s.name, m.role, m.pro_id, m.name, m.photo, s.version,
         sub.plan, sub.status, sub.next_payment_date, sub.paid_until
  from public.salon_members m
  join public.salons s on s.id = m.salon_id
  left join public.subscriptions sub on sub.salon_id = m.salon_id
  where m.user_id = auth.uid()
  order by m.created_at
  limit 1;
$$;

-- Grava os dados do salão. Devolve a nova versão, ou -1 se outro aparelho salvou antes
-- (o app então junta as duas versões e tenta de novo).
create or replace function public.save_salon(p_id uuid, p_data jsonb, p_version bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_new bigint;
begin
  if not public.is_member(p_id) then raise exception 'sem acesso a este salão'; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then raise exception 'dados inválidos'; end if;
  update public.salons
     set data = p_data, version = version + 1, updated_at = now(), updated_by = auth.uid(),
         name = coalesce(nullif(p_data #>> '{settings,salonName}', ''), name)
   where id = p_id and version = p_version
  returning version into v_new;
  return coalesce(v_new, -1);
end $$;

-- A própria pessoa muda o nome e a foto que aparecem no sistema.
create or replace function public.update_my_profile(p_name text, p_photo text default null)
returns void language sql security definer set search_path = public as $$
  update public.salon_members
     set name = coalesce(nullif(trim(p_name), ''), name),
         photo = case when p_photo is null then photo
                      when p_photo = '' or p_photo ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' then p_photo
                      else photo end
   where user_id = auth.uid();
$$;

revoke execute on function public.create_salon(text, text), public.my_salon(), public.save_salon(uuid, jsonb, bigint),
  public.update_my_profile(text, text), public.is_member(uuid), public.is_admin(uuid) from public, anon;
grant execute on function public.create_salon(text, text), public.my_salon(), public.save_salon(uuid, jsonb, bigint),
  public.update_my_profile(text, text), public.is_member(uuid), public.is_admin(uuid) to authenticated;

-- ---------- Tempo real ----------
-- Avisa os outros aparelhos quando o salão muda (agenda atualiza sozinha).
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'salons') then
    alter publication supabase_realtime add table public.salons;
  end if;
end $$;
