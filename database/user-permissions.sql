-- Charm role based access and user-specific permission overrides.
-- Run after supabase-schema.sql in Supabase SQL Editor.

begin;

alter table public.salon_members
  add column if not exists email text not null default '',
  add column if not exists display_name text not null default '',
  add column if not exists permissions jsonb not null default '{}'::jsonb,
  add column if not exists status text not null default 'active',
  add column if not exists professional_id text;

alter table public.salon_members drop constraint if exists salon_members_role_check;
update public.salon_members
set role = case role
  when 'owner' then 'manager'
  when 'admin' then 'manager'
  when 'reception' then 'supervisor'
  when 'finance' then 'supervisor'
  else role
end;
alter table public.salon_members
  add constraint salon_members_role_check
    check (role in ('manager', 'supervisor', 'receptionist', 'professional')),
  add constraint salon_members_status_check
    check (status in ('active', 'invited', 'disabled')),
  add constraint salon_members_permissions_object_check
    check (jsonb_typeof(permissions) = 'object');

create table if not exists public.salon_invites (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons(id) on delete cascade,
  email text not null,
  display_name text not null default '',
  role text not null check (role in ('manager', 'supervisor', 'receptionist', 'professional')),
  permissions jsonb not null default '{}'::jsonb check (jsonb_typeof(permissions) = 'object'),
  professional_id text,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'cancelled')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique (salon_id, email)
);

alter table public.salon_invites drop constraint if exists salon_invites_role_check;
alter table public.salon_invites
  add constraint salon_invites_role_check
  check (role in ('manager', 'supervisor', 'receptionist', 'professional'));

create or replace function public.valid_charm_permissions(p_permissions jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p_permissions) is distinct from 'object' then false
    else (p_permissions - array[
        'dashboard', 'agenda', 'clients', 'team', 'services', 'inventory',
        'finance', 'charge', 'reports', 'settings', 'access'
      ]) = '{}'::jsonb
      and not exists (
        select 1 from jsonb_each(p_permissions) as item
        where jsonb_typeof(item.value) <> 'boolean'
      )
    end;
$$;

alter table public.salon_members
  add constraint salon_members_permissions_valid_check
    check (public.valid_charm_permissions(permissions));
alter table public.salon_invites
  add constraint salon_invites_permissions_valid_check
    check (public.valid_charm_permissions(permissions));

create or replace function public.effective_salon_permissions(p_salon_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select
    (case member.role
      when 'manager' then '{"dashboard":true,"agenda":true,"clients":true,"team":true,"services":true,"inventory":true,"finance":true,"reports":true,"settings":true,"access":true}'::jsonb
      when 'supervisor' then '{"dashboard":true,"agenda":true,"clients":true,"team":true,"services":true,"inventory":true,"finance":true,"reports":true,"settings":false,"access":false}'::jsonb
      when 'receptionist' then '{"dashboard":true,"agenda":true,"clients":true,"team":false,"services":false,"inventory":false,"finance":false,"charge":true,"reports":false,"settings":false,"access":false}'::jsonb
      else '{"dashboard":true,"agenda":true,"clients":false,"team":false,"services":true,"inventory":false,"finance":false,"reports":false,"settings":false,"access":false}'::jsonb
    end) || member.permissions
  from public.salon_members as member
  where member.salon_id = p_salon_id
    and member.user_id = (select auth.uid())
    and member.status = 'active'
  limit 1;
$$;

create or replace function public.has_salon_permission(p_salon_id uuid, p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((public.effective_salon_permissions(p_salon_id) ->> p_permission)::boolean, false);
$$;

create or replace function public.is_salon_member(p_salon_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.salon_members as member
    where member.salon_id = p_salon_id
      and member.user_id = (select auth.uid())
      and member.status = 'active'
  );
$$;

drop function if exists public.my_salon_memberships();
create function public.my_salon_memberships()
returns table (
  salon_id uuid,
  salon_name text,
  role text,
  permissions jsonb,
  professional_id text
)
language sql
stable
security definer
set search_path = ''
as $$
  select member.salon_id, salon.name, member.role,
    public.effective_salon_permissions(member.salon_id), member.professional_id
  from public.salon_members as member
  join public.salons as salon on salon.id = member.salon_id
  where member.user_id = (select auth.uid())
    and member.status = 'active'
  order by salon.created_at;
$$;

create or replace function public.can_manage_salon_access(p_salon_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.salon_members as member
    where member.salon_id = p_salon_id
      and member.user_id = (select auth.uid())
      and member.role = 'manager'
      and member.status = 'active'
      and coalesce((public.effective_salon_permissions(p_salon_id) ->> 'access')::boolean, false)
  );
$$;

drop policy if exists salon_workspace_select_member on public.salon_workspace;
revoke all on table public.salon_workspace from anon, authenticated;
drop policy if exists salon_members_select_member on public.salon_members;
revoke all on table public.salon_members from anon, authenticated;
grant select on table public.salons to authenticated;
revoke all on table public.salon_invites from anon, authenticated;
alter table public.salon_invites enable row level security;

create or replace function public.get_salon_workspace(p_salon_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_data jsonb;
  v_version bigint;
  v_permissions jsonb := public.effective_salon_permissions(p_salon_id);
  v_result jsonb;
  v_role text;
  v_professional_id text;
begin
  if v_permissions is null then
    raise exception 'Salon access denied' using errcode = '42501';
  end if;
  select member.role, member.professional_id into v_role, v_professional_id
  from public.salon_members as member
  where member.salon_id = p_salon_id
    and member.user_id = (select auth.uid())
    and member.status = 'active';

  select workspace.payload, workspace.version into v_data, v_version
  from public.salon_workspace as workspace
  where workspace.salon_id = p_salon_id;
  if v_data is null then
    raise exception 'Salon workspace not found' using errcode = 'P0002';
  end if;

  v_result := jsonb_build_object(
    'salon', case when coalesce((v_permissions ->> 'settings')::boolean, false)
      then v_data -> 'salon'
      else jsonb_build_object('name', v_data #>> '{salon,name}', 'phone', '', 'address', '', 'tagline', '') end,
    'clients', case
      when coalesce((v_permissions ->> 'clients')::boolean, false) then v_data -> 'clients'
      when v_role = 'professional' and v_professional_id is not null
        and coalesce((v_permissions ->> 'agenda')::boolean, false) then (
          select coalesce(jsonb_agg(
            entry.value || jsonb_build_object('phone', '', 'email', '', 'birthday', '', 'notes', '')
              - array['allergies','preferences','colorFormula']
          ), '[]'::jsonb)
          from jsonb_array_elements(v_data -> 'clients') as entry(value)
          where exists (
            select 1 from jsonb_array_elements(v_data -> 'appointments') as appointment(value)
            where appointment.value ->> 'professionalId' = v_professional_id
              and appointment.value ->> 'clientId' = entry.value ->> 'id'
          )
        )
      when coalesce((v_permissions ->> 'agenda')::boolean, false)
        or coalesce((v_permissions ->> 'reports')::boolean, false) then (
          select coalesce(jsonb_agg(
            entry.value || jsonb_build_object('phone', '', 'email', '', 'birthday', '', 'notes', '')
              - array['allergies','preferences','colorFormula']
          ), '[]'::jsonb)
          from jsonb_array_elements(v_data -> 'clients') as entry(value)
        )
      else '[]'::jsonb end,
    'professionals', case
      when coalesce((v_permissions ->> 'team')::boolean, false) then v_data -> 'professionals'
      when v_role = 'professional' and v_professional_id is not null then (
        select coalesce(jsonb_agg(
          entry.value || jsonb_build_object('phone', '')
        ), '[]'::jsonb)
        from jsonb_array_elements(v_data -> 'professionals') as entry(value)
        where entry.value ->> 'id' = v_professional_id
      )
      when coalesce((v_permissions ->> 'agenda')::boolean, false)
        or coalesce((v_permissions ->> 'reports')::boolean, false) then (
          select coalesce(jsonb_agg(
            entry.value || jsonb_build_object('phone', '', 'commission', 0)
              - 'commissionByService'
          ), '[]'::jsonb)
          from jsonb_array_elements(v_data -> 'professionals') as entry(value)
        )
      else '[]'::jsonb end,
    'services', case
      when coalesce((v_permissions ->> 'services')::boolean, false) then v_data -> 'services'
      when coalesce((v_permissions ->> 'charge')::boolean, false) then v_data -> 'services'
      when coalesce((v_permissions ->> 'agenda')::boolean, false)
        or coalesce((v_permissions ->> 'reports')::boolean, false) then (
          select coalesce(jsonb_agg(entry.value - 'productUsage'), '[]'::jsonb)
          from jsonb_array_elements(v_data -> 'services') as entry(value)
        )
      else '[]'::jsonb end,
    'appointments', case
      when v_role = 'professional' and v_professional_id is not null
        and coalesce((v_permissions ->> 'agenda')::boolean, false) then (
          select coalesce(jsonb_agg(entry.value), '[]'::jsonb)
          from jsonb_array_elements(v_data -> 'appointments') as entry(value)
          where entry.value ->> 'professionalId' = v_professional_id
        )
      when coalesce((v_permissions ->> 'agenda')::boolean, false)
        or coalesce((v_permissions ->> 'reports')::boolean, false) then v_data -> 'appointments'
      else '[]'::jsonb end,
    'transactions', case
      when v_role = 'professional' and v_professional_id is not null
        and (coalesce((v_permissions ->> 'finance')::boolean, false)
          or coalesce((v_permissions ->> 'reports')::boolean, false)) then (
          select coalesce(jsonb_agg(entry.value), '[]'::jsonb)
          from jsonb_array_elements(v_data -> 'transactions') as entry(value)
          where entry.value ->> 'professionalId' = v_professional_id
        )
      when coalesce((v_permissions ->> 'finance')::boolean, false)
        or coalesce((v_permissions ->> 'reports')::boolean, false) then v_data -> 'transactions'
      else '[]'::jsonb end,
    'products', case
      when coalesce((v_permissions ->> 'inventory')::boolean, false)
        or coalesce((v_permissions ->> 'reports')::boolean, false) then v_data -> 'products'
      when v_role = 'receptionist' and coalesce((v_permissions ->> 'charge')::boolean, false) then (
        select coalesce(jsonb_agg(entry.value || jsonb_build_object('price', 0)), '[]'::jsonb)
        from jsonb_array_elements(v_data -> 'products') as entry(value)
      )
      else '[]'::jsonb end,
    'stockMovements', case
      when coalesce((v_permissions ->> 'inventory')::boolean, false) then v_data -> 'stockMovements'
      when v_role = 'receptionist' and coalesce((v_permissions ->> 'charge')::boolean, false) then (
        select coalesce(jsonb_agg(entry.value), '[]'::jsonb)
        from jsonb_array_elements(v_data -> 'stockMovements') as entry(value)
        where entry.value ->> 'type' = 'saida'
          and (entry.value ->> 'reason') like '%comanda%'
      )
      else '[]'::jsonb end,
    'cashSessions', case
      when v_role <> 'professional' and coalesce((v_permissions ->> 'finance')::boolean, false)
        then v_data -> 'cashSessions'
      when v_role = 'receptionist' and coalesce((v_permissions ->> 'charge')::boolean, false) then (
        select coalesce(jsonb_agg(entry.value), '[]'::jsonb)
        from jsonb_array_elements(v_data -> 'cashSessions') as entry(value)
        where entry.value ->> 'status' = 'aberto'
      )
      else '[]'::jsonb end,
    'suppliers', case when coalesce((v_permissions ->> 'inventory')::boolean, false)
      then v_data -> 'suppliers' else '[]'::jsonb end,
    'purchases', case when coalesce((v_permissions ->> 'inventory')::boolean, false)
      then v_data -> 'purchases' else '[]'::jsonb end,
    'commissionPayments', case
      when v_role = 'professional' and v_professional_id is not null
        and coalesce((v_permissions ->> 'finance')::boolean, false) then (
          select coalesce(jsonb_agg(entry.value), '[]'::jsonb)
          from jsonb_array_elements(v_data -> 'commissionPayments') as entry(value)
          where entry.value ->> 'professionalId' = v_professional_id
        )
      when v_role <> 'professional'
        and coalesce((v_permissions ->> 'finance')::boolean, false)
        then v_data -> 'commissionPayments'
      else '[]'::jsonb end,
    'management', case when coalesce((v_permissions ->> 'settings')::boolean, false)
      then coalesce(v_data -> 'management', '{"monthlyGoal":0,"professionalGoals":{},"plans":[],"closings":[]}'::jsonb)
      else '{"monthlyGoal":0,"professionalGoals":{},"plans":[],"closings":[]}'::jsonb end,
    'professionalBonuses', case
      when v_role = 'professional' and v_professional_id is not null then (
        select coalesce(jsonb_agg(entry.value), '[]'::jsonb)
        from jsonb_array_elements(coalesce(v_data -> 'professionalBonuses', '[]'::jsonb)) as entry(value)
        where entry.value ->> 'professionalId' = v_professional_id
      )
      when v_role <> 'professional' and coalesce((v_permissions ->> 'finance')::boolean, false)
        then coalesce(v_data -> 'professionalBonuses', '[]'::jsonb)
      else '[]'::jsonb end,
    'auditLog', case when coalesce((v_permissions ->> 'settings')::boolean, false)
      or coalesce((v_permissions ->> 'access')::boolean, false) then v_data -> 'auditLog' else '[]'::jsonb end,
    'waitingList', case when v_role <> 'professional'
      and coalesce((v_permissions ->> 'agenda')::boolean, false)
      then v_data -> 'waitingList' else '[]'::jsonb end
  );
  return jsonb_build_object('version', v_version, 'data', v_result);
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
  v_permissions jsonb := public.effective_salon_permissions(p_salon_id);
  v_role text;
  v_professional_id text;
  v_current jsonb;
  v_merged jsonb;
  v_new_version bigint;
begin
  if v_user_id is null or v_permissions is null then
    raise exception 'Salon access denied' using errcode = '42501';
  end if;
  select member.role, member.professional_id into v_role, v_professional_id
  from public.salon_members as member
  where member.salon_id = p_salon_id and member.user_id = v_user_id and member.status = 'active';
  if jsonb_typeof(p_payload) is distinct from 'object'
     or jsonb_typeof(p_payload -> 'salon') is distinct from 'object'
     or jsonb_typeof(p_payload -> 'clients') is distinct from 'array'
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
     or (p_payload ? 'professionalBonuses' and jsonb_typeof(p_payload -> 'professionalBonuses') is distinct from 'array')
     or jsonb_typeof(p_payload -> 'auditLog') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'waitingList') is distinct from 'array' then
    raise exception 'Invalid Charm workspace payload' using errcode = '22023';
  end if;
  select workspace.payload into v_current
  from public.salon_workspace as workspace
  where workspace.salon_id = p_salon_id and workspace.version = p_expected_version
  for update;
  if v_current is null then
    raise exception 'Workspace version conflict; reload before saving' using errcode = '40001';
  end if;

  v_merged := v_current
    || jsonb_build_object(
      'clients', case when coalesce((v_permissions ->> 'clients')::boolean, false) then p_payload -> 'clients' else v_current -> 'clients' end,
      'professionals', case when coalesce((v_permissions ->> 'team')::boolean, false) then p_payload -> 'professionals' else v_current -> 'professionals' end,
      'services', case when coalesce((v_permissions ->> 'services')::boolean, false) then p_payload -> 'services' else v_current -> 'services' end,
      'appointments', case
        when not coalesce((v_permissions ->> 'agenda')::boolean, false) then v_current -> 'appointments'
        when v_role <> 'professional' then p_payload -> 'appointments'
        when v_professional_id is null then v_current -> 'appointments'
        else (
          select coalesce(jsonb_agg(item.value), '[]'::jsonb)
          from (
            select entry.value
            from jsonb_array_elements(v_current -> 'appointments') as entry(value)
            where entry.value ->> 'professionalId' is distinct from v_professional_id
            union all
            select entry.value
            from jsonb_array_elements(p_payload -> 'appointments') as entry(value)
            where entry.value ->> 'professionalId' = v_professional_id
          ) as item
        )
      end,
      'transactions', case
        when coalesce((v_permissions ->> 'finance')::boolean, false) and v_role <> 'professional'
          then p_payload -> 'transactions'
        when coalesce((v_permissions ->> 'finance')::boolean, false)
          and v_role = 'professional' and v_professional_id is not null then (
          select coalesce(jsonb_agg(item.value), '[]'::jsonb)
          from (
            select entry.value from jsonb_array_elements(v_current -> 'transactions') as entry(value)
            where entry.value ->> 'professionalId' is distinct from v_professional_id
            union all
            select entry.value from jsonb_array_elements(p_payload -> 'transactions') as entry(value)
            where entry.value ->> 'professionalId' = v_professional_id
          ) as item
        )
        when v_role = 'receptionist' and coalesce((v_permissions ->> 'charge')::boolean, false) then (
          select coalesce(jsonb_agg(item.value), '[]'::jsonb)
          from (
            select entry.value from jsonb_array_elements(v_current -> 'transactions') as entry(value)
            union all
            select entry.value from jsonb_array_elements(p_payload -> 'transactions') as entry(value)
            where entry.value ->> 'type' = 'entrada'
              and nullif(entry.value ->> 'appointmentId', '') is not null
              and not exists (
                select 1 from jsonb_array_elements(v_current -> 'transactions') as existing(value)
                where existing.value ->> 'id' = entry.value ->> 'id'
              )
          ) as item
        )
        else v_current -> 'transactions'
      end,
      'products', case
        when coalesce((v_permissions ->> 'inventory')::boolean, false) then p_payload -> 'products'
        when v_role = 'receptionist' and coalesce((v_permissions ->> 'charge')::boolean, false) then (
          select coalesce(jsonb_agg(
            case when coalesce(usage.quantity, 0) > 0
              then product.value || jsonb_build_object(
                'quantity', greatest(0, (product.value ->> 'quantity')::numeric - usage.quantity)
              )
              else product.value
            end
          ), '[]'::jsonb)
          from jsonb_array_elements(v_current -> 'products') as product(value)
          left join lateral (
            select coalesce(sum((movement.value ->> 'quantity')::numeric), 0) as quantity
            from jsonb_array_elements(p_payload -> 'stockMovements') as movement(value)
            where movement.value ->> 'productId' = product.value ->> 'id'
              and movement.value ->> 'type' = 'saida'
              and ((movement.value ->> 'reason') like 'Venda na comanda%'
                or (movement.value ->> 'reason') like 'Consumo do serviço na comanda%')
              and not exists (
                select 1 from jsonb_array_elements(v_current -> 'stockMovements') as old(value)
                where old.value ->> 'id' = movement.value ->> 'id'
              )
          ) as usage on true
        )
        else v_current -> 'products'
      end,
      'stockMovements', case
        when coalesce((v_permissions ->> 'inventory')::boolean, false) then p_payload -> 'stockMovements'
        when v_role = 'receptionist' and coalesce((v_permissions ->> 'charge')::boolean, false) then (
          select coalesce(jsonb_agg(item.value), '[]'::jsonb)
          from (
            select entry.value from jsonb_array_elements(v_current -> 'stockMovements') as entry(value)
            union all
            select entry.value from jsonb_array_elements(p_payload -> 'stockMovements') as entry(value)
            where entry.value ->> 'type' = 'saida'
              and ((entry.value ->> 'reason') like 'Venda na comanda%'
                or (entry.value ->> 'reason') like 'Consumo do serviço na comanda%')
              and not exists (
                select 1 from jsonb_array_elements(v_current -> 'stockMovements') as existing(value)
                where existing.value ->> 'id' = entry.value ->> 'id'
              )
          ) as item
        )
        else v_current -> 'stockMovements'
      end,
      'cashSessions', case
        when v_role <> 'professional' and coalesce((v_permissions ->> 'finance')::boolean, false)
          then p_payload -> 'cashSessions'
        when v_role = 'receptionist' and coalesce((v_permissions ->> 'charge')::boolean, false) then (
          select coalesce(jsonb_agg(
            session.value || jsonb_build_object('movements', coalesce((
              select jsonb_agg(movement.item)
              from (
                select existing.value as item from jsonb_array_elements(session.value -> 'movements') as existing(value)
                union all
                select incoming.value as item
                from jsonb_array_elements(p_payload -> 'cashSessions') as incomingSession(value)
                cross join lateral jsonb_array_elements(incomingSession.value -> 'movements') as incoming(value)
                where incomingSession.value ->> 'id' = session.value ->> 'id'
                  and incomingSession.value ->> 'status' = 'aberto'
                  and incoming.value ->> 'type' = 'entrada'
                  and nullif(incoming.value ->> 'appointmentId', '') is not null
                  and not exists (
                    select 1 from jsonb_array_elements(session.value -> 'movements') as old(value)
                    where old.value ->> 'id' = incoming.value ->> 'id'
                  )
              ) as movement
            ), '[]'::jsonb))
          ), '[]'::jsonb)
          from jsonb_array_elements(v_current -> 'cashSessions') as session(value)
        )
        else v_current -> 'cashSessions'
      end,
      'suppliers', case when coalesce((v_permissions ->> 'inventory')::boolean, false) then p_payload -> 'suppliers' else v_current -> 'suppliers' end,
      'purchases', case when coalesce((v_permissions ->> 'inventory')::boolean, false) then p_payload -> 'purchases' else v_current -> 'purchases' end,
      'commissionPayments', case
        when not coalesce((v_permissions ->> 'finance')::boolean, false) then v_current -> 'commissionPayments'
        when v_role <> 'professional' then p_payload -> 'commissionPayments'
        when v_professional_id is null then v_current -> 'commissionPayments'
        else (
          select coalesce(jsonb_agg(item.value), '[]'::jsonb)
          from (
            select entry.value from jsonb_array_elements(v_current -> 'commissionPayments') as entry(value)
            where entry.value ->> 'professionalId' is distinct from v_professional_id
            union all
            select entry.value from jsonb_array_elements(p_payload -> 'commissionPayments') as entry(value)
            where entry.value ->> 'professionalId' = v_professional_id
          ) as item
        )
      end,
      'management', case when coalesce((v_permissions ->> 'settings')::boolean, false)
        then coalesce(p_payload -> 'management', v_current -> 'management', '{"monthlyGoal":0,"professionalGoals":{},"plans":[],"closings":[]}'::jsonb)
        else coalesce(v_current -> 'management', '{"monthlyGoal":0,"professionalGoals":{},"plans":[],"closings":[]}'::jsonb) end,
      'professionalBonuses', case
        when v_role = 'manager' and coalesce((v_permissions ->> 'settings')::boolean, false) then coalesce(p_payload -> 'professionalBonuses', '[]'::jsonb)
        when v_role <> 'professional' then coalesce(v_current -> 'professionalBonuses', '[]'::jsonb)
        when v_professional_id is null then coalesce(v_current -> 'professionalBonuses', '[]'::jsonb)
        else (
          select coalesce(jsonb_agg(item.value), '[]'::jsonb)
          from (
            select entry.value from jsonb_array_elements(coalesce(v_current -> 'professionalBonuses', '[]'::jsonb)) as entry(value)
            where entry.value ->> 'professionalId' is distinct from v_professional_id
            union all
            select entry.value from jsonb_array_elements(coalesce(p_payload -> 'professionalBonuses', '[]'::jsonb)) as entry(value)
            where entry.value ->> 'professionalId' = v_professional_id
          ) as item
        )
      end,
      'auditLog', case when v_role = 'professional' then v_current -> 'auditLog'
        when coalesce((v_permissions ->> 'agenda')::boolean, false)
          or coalesce((v_permissions ->> 'clients')::boolean, false)
          or coalesce((v_permissions ->> 'team')::boolean, false)
          or coalesce((v_permissions ->> 'services')::boolean, false)
          or coalesce((v_permissions ->> 'inventory')::boolean, false)
          or coalesce((v_permissions ->> 'finance')::boolean, false)
          or coalesce((v_permissions ->> 'settings')::boolean, false) then p_payload -> 'auditLog'
        else v_current -> 'auditLog' end,
      'waitingList', case when v_role = 'professional' or not coalesce((v_permissions ->> 'agenda')::boolean, false) then v_current -> 'waitingList' else p_payload -> 'waitingList' end,
      'salon', case when coalesce((v_permissions ->> 'settings')::boolean, false) then p_payload -> 'salon' else v_current -> 'salon' end
    );

  update public.salon_workspace
  set payload = v_merged, version = version + 1, updated_at = now(), updated_by = v_user_id
  where salon_id = p_salon_id and version = p_expected_version
  returning version into v_new_version;
  if v_new_version is null then
    raise exception 'Workspace version conflict; reload before saving' using errcode = '40001';
  end if;
  if coalesce((v_permissions ->> 'settings')::boolean, false) then
    update public.salons
    set name = coalesce(nullif(btrim(v_merged #>> '{salon,name}'), ''), 'Meu salão'),
        phone = coalesce(v_merged #>> '{salon,phone}', ''),
        address = coalesce(v_merged #>> '{salon,address}', ''),
        tagline = coalesce(v_merged #>> '{salon,tagline}', ''),
        updated_at = now()
    where id = p_salon_id;
  end if;
  return v_new_version;
end;
$$;

create or replace function public.create_salon_workspace(p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_salon_id uuid;
  v_salon jsonb := p_payload -> 'salon';
  v_email text;
begin
  if v_user_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if exists (select 1 from public.salon_members where user_id = v_user_id and status = 'active') then
    raise exception 'User already belongs to a salon' using errcode = '23505';
  end if;
  if jsonb_typeof(p_payload) is distinct from 'object'
     or jsonb_typeof(v_salon) is distinct from 'object'
     or jsonb_typeof(p_payload -> 'clients') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'professionals') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'services') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'appointments') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'transactions') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'products') is distinct from 'array' then
    raise exception 'Invalid Charm workspace payload' using errcode = '22023';
  end if;
  select email into v_email from auth.users where id = v_user_id;
  insert into public.salons (name, phone, address, tagline)
  values (
    coalesce(nullif(btrim(v_salon ->> 'name'), ''), 'Meu salão'),
    coalesce(v_salon ->> 'phone', ''), coalesce(v_salon ->> 'address', ''), coalesce(v_salon ->> 'tagline', '')
  ) returning id into v_salon_id;
  insert into public.salon_members (salon_id, user_id, email, display_name, role, status)
  values (v_salon_id, v_user_id, coalesce(v_email, ''), coalesce(v_salon ->> 'managerName', ''), 'manager', 'active');
  insert into public.salon_workspace (salon_id, payload, updated_by)
  values (v_salon_id, p_payload, v_user_id);
  return v_salon_id;
end;
$$;

create or replace function public.list_salon_members(p_salon_id uuid)
returns table (
  member_id uuid, email text, display_name text, role text, permissions jsonb,
  status text, professional_id text, created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_manage_salon_access(p_salon_id) then
    raise exception 'Only managers with access permission can manage users' using errcode = '42501';
  end if;
  return query
    select member.user_id, coalesce(nullif(member.email, ''), account.email, ''), member.display_name,
      member.role, member.permissions, member.status, member.professional_id, member.created_at
    from public.salon_members as member
    left join auth.users as account on account.id = member.user_id
    where member.salon_id = p_salon_id
    union all
    select invite.id, invite.email, invite.display_name, invite.role, invite.permissions,
      'invited'::text, invite.professional_id, invite.created_at
    from public.salon_invites as invite
    where invite.salon_id = p_salon_id and invite.status = 'pending';
end;
$$;

create or replace function public.prepare_salon_invitation(
  p_salon_id uuid, p_email text, p_display_name text, p_role text,
  p_permissions jsonb, p_professional_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(p_email));
  v_user_id uuid;
  v_invite_id uuid;
begin
  if not public.can_manage_salon_access(p_salon_id) then
    raise exception 'Only managers with access permission can invite users' using errcode = '42501';
  end if;
  if p_role not in ('manager', 'supervisor', 'receptionist', 'professional')
     or not public.valid_charm_permissions(coalesce(p_permissions, '{}'::jsonb))
     or v_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' then
    raise exception 'Invalid member details or permissions' using errcode = '22023';
  end if;
  select id into v_user_id from auth.users where lower(email) = v_email limit 1;
  if v_user_id is not null then
    insert into public.salon_members (salon_id, user_id, email, display_name, role, permissions, status, professional_id)
    values (p_salon_id, v_user_id, v_email, coalesce(p_display_name, ''), p_role, p_permissions, 'active', p_professional_id)
    on conflict (salon_id, user_id) do update
      set email = excluded.email, display_name = excluded.display_name, role = excluded.role,
          permissions = excluded.permissions, status = 'active', professional_id = excluded.professional_id;
    return jsonb_build_object('needs_invite', false, 'user_id', v_user_id);
  end if;
  insert into public.salon_invites (salon_id, email, display_name, role, permissions, professional_id, created_by)
  values (p_salon_id, v_email, coalesce(p_display_name, ''), p_role, p_permissions, p_professional_id, (select auth.uid()))
  on conflict (salon_id, email) do update
    set display_name = excluded.display_name, role = excluded.role, permissions = excluded.permissions,
        professional_id = excluded.professional_id, status = 'pending', created_by = excluded.created_by,
        created_at = now()
  returning id into v_invite_id;
  return jsonb_build_object('needs_invite', true, 'invite_id', v_invite_id);
end;
$$;

create or replace function public.cancel_salon_invitation(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_salon_id uuid;
begin
  select salon_id into v_salon_id from public.salon_invites where id = p_invite_id and status = 'pending';
  if v_salon_id is null or not public.can_manage_salon_access(v_salon_id) then
    raise exception 'Invitation access denied' using errcode = '42501';
  end if;
  update public.salon_invites set status = 'cancelled' where id = p_invite_id;
end;
$$;

create or replace function public.update_salon_member(
  p_salon_id uuid, p_user_id uuid, p_role text, p_permissions jsonb,
  p_status text, p_professional_id text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_role text;
begin
  if not public.can_manage_salon_access(p_salon_id) then
    raise exception 'Only managers with access permission can update users' using errcode = '42501';
  end if;
  if p_role not in ('manager', 'supervisor', 'receptionist', 'professional')
     or p_status not in ('active', 'disabled')
     or not public.valid_charm_permissions(coalesce(p_permissions, '{}'::jsonb)) then
    raise exception 'Invalid member role, status, or permissions' using errcode = '22023';
  end if;
  select role into v_role from public.salon_members where salon_id = p_salon_id and user_id = p_user_id;
  if v_role is null then raise exception 'Member not found' using errcode = 'P0002'; end if;
  if v_role = 'manager'
     and (p_role <> 'manager' or p_status <> 'active' or p_permissions ->> 'access' = 'false')
     and (select count(*) from public.salon_members
          where salon_id = p_salon_id and user_id <> p_user_id
            and role = 'manager' and status = 'active'
            and coalesce(permissions ->> 'access', 'true') <> 'false') = 0 then
    raise exception 'At least one active manager must remain' using errcode = '23514';
  end if;
  update public.salon_members
  set role = p_role, permissions = p_permissions, status = p_status, professional_id = p_professional_id
  where salon_id = p_salon_id and user_id = p_user_id;
end;
$$;

create or replace function public.accept_salon_invite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.salon_members (salon_id, user_id, email, display_name, role, permissions, status, professional_id)
  select invite.salon_id, new.id, invite.email, invite.display_name, invite.role, invite.permissions, 'active', invite.professional_id
  from public.salon_invites as invite
  where invite.status = 'pending' and lower(invite.email) = lower(new.email)
  on conflict (salon_id, user_id) do update
    set email = excluded.email, display_name = excluded.display_name, role = excluded.role,
        permissions = excluded.permissions, status = 'active', professional_id = excluded.professional_id;
  update public.salon_invites set status = 'accepted'
  where status = 'pending' and lower(email) = lower(new.email);
  return new;
end;
$$;

drop trigger if exists charm_accept_salon_invite on auth.users;
create trigger charm_accept_salon_invite
  after insert on auth.users
  for each row execute function public.accept_salon_invite();

revoke all on function public.valid_charm_permissions(jsonb) from public, anon, authenticated;
revoke all on function public.effective_salon_permissions(uuid) from public, anon;
revoke all on function public.has_salon_permission(uuid, text) from public, anon;
revoke all on function public.can_manage_salon_access(uuid) from public, anon, authenticated;
revoke all on function public.is_salon_member(uuid) from public, anon;
revoke all on function public.my_salon_memberships() from public, anon;
revoke all on function public.get_salon_workspace(uuid) from public, anon;
revoke all on function public.create_salon_workspace(jsonb) from public, anon;
revoke all on function public.save_salon_workspace(uuid, bigint, jsonb) from public, anon;
revoke all on function public.list_salon_members(uuid) from public, anon;
revoke all on function public.prepare_salon_invitation(uuid, text, text, text, jsonb, text) from public, anon;
revoke all on function public.cancel_salon_invitation(uuid) from public, anon;
revoke all on function public.update_salon_member(uuid, uuid, text, jsonb, text, text) from public, anon;
grant execute on function public.my_salon_memberships() to authenticated;
grant execute on function public.get_salon_workspace(uuid) to authenticated;
grant execute on function public.create_salon_workspace(jsonb) to authenticated;
grant execute on function public.save_salon_workspace(uuid, bigint, jsonb) to authenticated;
grant execute on function public.list_salon_members(uuid) to authenticated;
grant execute on function public.prepare_salon_invitation(uuid, text, text, text, jsonb, text) to authenticated;
grant execute on function public.cancel_salon_invitation(uuid) to authenticated;
grant execute on function public.update_salon_member(uuid, uuid, text, jsonb, text, text) to authenticated;
grant execute on function public.is_salon_member(uuid) to authenticated;
grant execute on function public.has_salon_permission(uuid, text) to authenticated;

commit;
