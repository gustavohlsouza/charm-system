-- Charm database bootstrap for Supabase (Postgres).
-- Run once in Supabase Dashboard > SQL Editor.
-- This schema intentionally denies unauthenticated access. The application login
-- and remote repository adapter must be enabled before salon data can be synced.

begin;

create table if not exists public.salons (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  phone text not null default '',
  address text not null default '',
  tagline text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.salon_members (
  salon_id uuid not null references public.salons(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'reception', 'receptionist', 'professional', 'finance')),
  created_at timestamptz not null default now(),
  primary key (salon_id, user_id)
);

create index if not exists salon_members_user_id_idx on public.salon_members(user_id);

-- The current Charm domain is kept as one versioned JSON document so the
-- completeAppointment + linked finance/stock changes remain atomic. The JSON
-- shape mirrors CharmData and is validated by the application before saving.
create table if not exists public.salon_workspace (
  salon_id uuid primary key references public.salons(id) on delete cascade,
  version bigint not null default 1 check (version > 0),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

create or replace function public.is_salon_member(p_salon_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.salon_members as member
    where member.salon_id = p_salon_id
      and member.user_id = (select auth.uid())
  );
$$;

alter table public.salons enable row level security;
alter table public.salon_members enable row level security;
alter table public.salon_workspace enable row level security;

drop policy if exists salons_select_member on public.salons;
create policy salons_select_member
  on public.salons for select to authenticated
  using (public.is_salon_member(id));

drop policy if exists salon_members_select_member on public.salon_members;
create policy salon_members_select_member
  on public.salon_members for select to authenticated
  using (public.is_salon_member(salon_id));

drop policy if exists salon_workspace_select_member on public.salon_workspace;
create policy salon_workspace_select_member
  on public.salon_workspace for select to authenticated
  using (public.is_salon_member(salon_id));

-- No direct table writes. Writes go through the version-checked RPC below.
revoke all on table public.salons, public.salon_members, public.salon_workspace from anon, authenticated;
grant select on table public.salons, public.salon_members, public.salon_workspace to authenticated;
revoke all on function public.is_salon_member(uuid) from public, anon;
grant execute on function public.is_salon_member(uuid) to authenticated;

create or replace function public.create_salon_workspace(p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_salon_id uuid;
  v_salon jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if jsonb_typeof(p_payload) is distinct from 'object' then
    raise exception 'Charm workspace must be a JSON object' using errcode = '22023';
  end if;
  if jsonb_typeof(p_payload -> 'salon') is distinct from 'object' then
    raise exception 'Charm workspace requires a salon object' using errcode = '22023';
  end if;
  if jsonb_typeof(p_payload -> 'clients') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'professionals') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'services') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'appointments') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'transactions') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'products') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'stockMovements') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'cashSessions') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'suppliers') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'purchases') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'commissionPayments') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'auditLog') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'waitingList') is distinct from 'array' then
    raise exception 'Charm workspace is missing required collections' using errcode = '22023';
  end if;

  v_salon := p_payload -> 'salon';
  insert into public.salons (name, phone, address, tagline)
  values (
    coalesce(nullif(btrim(v_salon ->> 'name'), ''), 'Meu salão'),
    coalesce(v_salon ->> 'phone', ''),
    coalesce(v_salon ->> 'address', ''),
    coalesce(v_salon ->> 'tagline', '')
  )
  returning id into v_salon_id;

  insert into public.salon_members (salon_id, user_id, role)
  values (v_salon_id, v_user_id, 'owner');

  insert into public.salon_workspace (salon_id, payload, updated_by)
  values (v_salon_id, p_payload, v_user_id);

  return v_salon_id;
end;
$$;

create or replace function public.save_salon_workspace(
  p_salon_id uuid,
  p_expected_version bigint,
  p_payload jsonb
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_new_version bigint;
  v_salon jsonb;
begin
  if v_user_id is null or not public.is_salon_member(p_salon_id) then
    raise exception 'Salon access denied' using errcode = '42501';
  end if;
  if jsonb_typeof(p_payload) is distinct from 'object'
     or jsonb_typeof(p_payload -> 'salon') is distinct from 'object' then
    raise exception 'Invalid Charm workspace payload' using errcode = '22023';
  end if;
  if jsonb_typeof(p_payload -> 'clients') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'professionals') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'services') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'appointments') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'transactions') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'products') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'stockMovements') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'cashSessions') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'suppliers') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'purchases') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'commissionPayments') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'auditLog') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'waitingList') is distinct from 'array' then
    raise exception 'Charm workspace is missing required collections' using errcode = '22023';
  end if;

  update public.salon_workspace
  set payload = p_payload,
      version = version + 1,
      updated_at = now(),
      updated_by = v_user_id
  where salon_id = p_salon_id
    and version = p_expected_version
  returning version into v_new_version;

  if v_new_version is null then
    if exists (select 1 from public.salon_workspace where salon_id = p_salon_id) then
      raise exception 'Workspace version conflict; reload before saving' using errcode = '40001';
    end if;
    raise exception 'Salon workspace not found' using errcode = 'P0002';
  end if;

  v_salon := p_payload -> 'salon';
  update public.salons
  set name = coalesce(nullif(btrim(v_salon ->> 'name'), ''), 'Meu salão'),
      phone = coalesce(v_salon ->> 'phone', ''),
      address = coalesce(v_salon ->> 'address', ''),
      tagline = coalesce(v_salon ->> 'tagline', ''),
      updated_at = now()
  where id = p_salon_id;

  return v_new_version;
end;
$$;

revoke all on function public.create_salon_workspace(jsonb) from public, anon;
revoke all on function public.save_salon_workspace(uuid, bigint, jsonb) from public, anon;
grant execute on function public.create_salon_workspace(jsonb) to authenticated;
grant execute on function public.save_salon_workspace(uuid, bigint, jsonb) to authenticated;

commit;
