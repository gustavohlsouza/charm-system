-- Execute no Supabase SQL Editor.
begin;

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

commit;
