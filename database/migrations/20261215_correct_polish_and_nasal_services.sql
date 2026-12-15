-- Correct the simple nail-painting prices and clarify the nasal hair-removal service.
-- Existing appointment references keep their service IDs.
begin;

do $$
declare
  workspace record;
  v_current_services jsonb;
  v_services jsonb;
  v_missing_services jsonb;
  v_catalog jsonb := jsonb_build_array(
    jsonb_build_object('id', 'service-default-polish-hands', 'name', 'Pintura simples — mãos', 'category', 'unhas', 'duration', 20, 'price', 22.5, 'color', 'sage', 'active', true),
    jsonb_build_object('id', 'service-default-polish-feet', 'name', 'Pintura simples — pés', 'category', 'unhas', 'duration', 25, 'price', 25, 'color', 'sage', 'active', true),
    jsonb_build_object('id', 'service-default-urso', 'name', 'Limpeza de pelos do nariz', 'category', 'estética', 'duration', 20, 'price', 55, 'color', 'rose', 'active', true)
  );
begin
  for workspace in
    select salon_id, payload
    from public.salon_workspace
    for update
  loop
    v_current_services := coalesce(workspace.payload -> 'services', '[]'::jsonb);

    select coalesce(jsonb_agg(
      case
        when item.value ->> 'id' = 'service-default-polish'
          or lower(btrim(item.value ->> 'name')) = lower(btrim('Pintura de unhas (metade do valor da manicure)'))
          then item.value || jsonb_build_object(
            'name', 'Pintura simples — mãos',
            'duration', 20,
            'price', 22.5
          )
        when item.value ->> 'id' = 'service-default-urso'
          or lower(btrim(item.value ->> 'name')) = lower(btrim('Urso'))
          then item.value || jsonb_build_object('name', 'Limpeza de pelos do nariz')
        else item.value
      end
      order by item.ordinality
    ), '[]'::jsonb)
    into v_services
    from jsonb_array_elements(v_current_services) with ordinality as item(value, ordinality);

    select coalesce(jsonb_agg(candidate.value order by candidate.ordinality), '[]'::jsonb)
      into v_missing_services
    from jsonb_array_elements(v_catalog) with ordinality as candidate(value, ordinality)
    where not exists (
      select 1
      from jsonb_array_elements(v_services) as existing(value)
      where existing.value ->> 'id' = candidate.value ->> 'id'
        or lower(btrim(existing.value ->> 'name')) = lower(btrim(candidate.value ->> 'name'))
    );

    v_services := v_services || v_missing_services;
    if v_services is distinct from v_current_services then
      update public.salon_workspace
      set payload = jsonb_set(workspace.payload, '{services}', v_services, true),
          version = version + 1,
          updated_at = now()
      where salon_id = workspace.salon_id;
    end if;
  end loop;
end;
$$;

commit;
