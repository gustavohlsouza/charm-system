-- Add the default salon catalog without replacing or duplicating existing services.
-- Starting prices are stored as the base price; edit individual services or appointments as needed.
begin;

do $$
declare
  workspace record;
  v_catalog jsonb := jsonb_build_array(
    jsonb_build_object('id', 'service-default-manicure', 'name', 'Manicure', 'category', 'unhas', 'duration', 45, 'price', 45, 'color', 'sage', 'active', true),
    jsonb_build_object('id', 'service-default-pedicure', 'name', 'Pedicure', 'category', 'unhas', 'duration', 50, 'price', 50, 'color', 'sage', 'active', true),
    jsonb_build_object('id', 'service-default-manicure-pedicure', 'name', 'Combo manicure e pedicure', 'category', 'unhas', 'duration', 90, 'price', 75, 'color', 'sage', 'active', true),
    jsonb_build_object('id', 'service-default-gel-hands', 'name', 'Esmaltação em gel — mãos', 'category', 'unhas', 'duration', 90, 'price', 85, 'color', 'sage', 'active', true),
    jsonb_build_object('id', 'service-default-gel-feet', 'name', 'Esmaltação em gel — pés', 'category', 'unhas', 'duration', 90, 'price', 90, 'color', 'sage', 'active', true),
    jsonb_build_object('id', 'service-default-gel-combo', 'name', 'Combo esmaltação em gel', 'category', 'unhas', 'duration', 150, 'price', 160, 'color', 'sage', 'active', true),
    jsonb_build_object('id', 'service-default-foot-spa', 'name', 'Spa dos pés', 'category', 'unhas', 'duration', 60, 'price', 85, 'color', 'sage', 'active', true),
    jsonb_build_object('id', 'service-default-polish-hands', 'name', 'Pintura simples — mãos', 'category', 'unhas', 'duration', 20, 'price', 22.5, 'color', 'sage', 'active', true),
    jsonb_build_object('id', 'service-default-polish-feet', 'name', 'Pintura simples — pés', 'category', 'unhas', 'duration', 25, 'price', 25, 'color', 'sage', 'active', true),
    jsonb_build_object('id', 'service-default-gel-extension-simple', 'name', 'Aplicação de alongamento em gel com esmaltação simples', 'category', 'unhas', 'duration', 150, 'price', 160, 'color', 'sage', 'active', true),
    jsonb_build_object('id', 'service-default-gel-extension-decorated', 'name', 'Aplicação de alongamento em gel com esmaltação decorada', 'category', 'unhas', 'duration', 180, 'price', 180, 'color', 'sage', 'active', true),
    jsonb_build_object('id', 'service-default-gel-bath', 'name', 'Banho de gel', 'category', 'unhas', 'duration', 120, 'price', 120, 'color', 'sage', 'active', true),
    jsonb_build_object('id', 'service-default-gel-bath-maintenance', 'name', 'Manutenção de banho de gel', 'category', 'unhas', 'duration', 90, 'price', 100, 'color', 'sage', 'active', true),
    jsonb_build_object('id', 'service-default-haircut', 'name', 'Corte', 'category', 'cabelo', 'duration', 60, 'price', 140, 'color', 'terracotta', 'active', true),
    jsonb_build_object('id', 'service-default-color-roots', 'name', 'Coloração de raiz', 'category', 'cabelo', 'duration', 120, 'price', 160, 'color', 'terracotta', 'active', true),
    jsonb_build_object('id', 'service-default-color-full', 'name', 'Coloração total (a partir de R$ 200)', 'category', 'cabelo', 'duration', 150, 'price', 200, 'color', 'terracotta', 'active', true),
    jsonb_build_object('id', 'service-default-progressiva-extra-curto', 'name', 'Progressiva — extra curto', 'category', 'cabelo', 'duration', 150, 'price', 220, 'color', 'terracotta', 'active', true),
    jsonb_build_object('id', 'service-default-progressiva-curto', 'name', 'Progressiva — curto', 'category', 'cabelo', 'duration', 180, 'price', 240, 'color', 'terracotta', 'active', true),
    jsonb_build_object('id', 'service-default-progressiva-medio', 'name', 'Progressiva — médio', 'category', 'cabelo', 'duration', 210, 'price', 260, 'color', 'terracotta', 'active', true),
    jsonb_build_object('id', 'service-default-progressiva-longo', 'name', 'Progressiva — longo', 'category', 'cabelo', 'duration', 240, 'price', 290, 'color', 'terracotta', 'active', true),
    jsonb_build_object('id', 'service-default-botox', 'name', 'Botox capilar (de R$ 200 a R$ 300)', 'category', 'cabelo', 'duration', 150, 'price', 200, 'color', 'terracotta', 'active', true),
    jsonb_build_object('id', 'service-default-blowout', 'name', 'Escova lisa ou modelada (a partir de R$ 100)', 'category', 'cabelo', 'duration', 60, 'price', 100, 'color', 'terracotta', 'active', true),
    jsonb_build_object('id', 'service-default-updo-makeup', 'name', 'Penteado + maquiagem', 'category', 'maquiagem', 'duration', 180, 'price', 400, 'color', 'gold', 'active', true),
    jsonb_build_object('id', 'service-default-updo', 'name', 'Penteado', 'category', 'cabelo', 'duration', 90, 'price', 250, 'color', 'terracotta', 'active', true),
    jsonb_build_object('id', 'service-default-makeup', 'name', 'Maquiagem', 'category', 'maquiagem', 'duration', 60, 'price', 250, 'color', 'gold', 'active', true),
    jsonb_build_object('id', 'service-default-facial-cleansing', 'name', 'Limpeza de pele', 'category', 'estética', 'duration', 90, 'price', 280, 'color', 'rose', 'active', true),
    jsonb_build_object('id', 'service-default-highlights', 'name', 'Mechas (a partir de R$ 650)', 'category', 'cabelo', 'duration', 240, 'price', 650, 'color', 'terracotta', 'active', true),
    jsonb_build_object('id', 'service-default-upper-lip', 'name', 'Depilação de buço', 'category', 'estética', 'duration', 15, 'price', 55, 'color', 'rose', 'active', true),
    jsonb_build_object('id', 'service-default-urso', 'name', 'Limpeza de pelos do nariz', 'category', 'estética', 'duration', 20, 'price', 55, 'color', 'rose', 'active', true),
    jsonb_build_object('id', 'service-default-face-region', 'name', 'Depilação facial — por região', 'category', 'estética', 'duration', 20, 'price', 30, 'color', 'rose', 'active', true),
    jsonb_build_object('id', 'service-default-full-face', 'name', 'Combo depilação facial completo (a partir de R$ 180)', 'category', 'estética', 'duration', 60, 'price', 180, 'color', 'rose', 'active', true),
    jsonb_build_object('id', 'service-default-hydration', 'name', 'Hidratação (a partir de R$ 130)', 'category', 'cabelo', 'duration', 60, 'price', 130, 'color', 'blue', 'active', true),
    jsonb_build_object('id', 'service-default-nutrition', 'name', 'Nutrição (a partir de R$ 150)', 'category', 'cabelo', 'duration', 60, 'price', 150, 'color', 'blue', 'active', true),
    jsonb_build_object('id', 'service-default-reconstruction', 'name', 'Reconstrução (a partir de R$ 180)', 'category', 'cabelo', 'duration', 75, 'price', 180, 'color', 'blue', 'active', true),
    jsonb_build_object('id', 'service-default-erik-kennedy-robson-peluquero', 'name', 'Tratamento Erik Kennedy / Robson Peluquero', 'category', 'cabelo', 'duration', 90, 'price', 220, 'color', 'blue', 'active', true),
    jsonb_build_object('id', 'service-default-split-end-cut-hydration', 'name', 'Corte bordado com hidratação', 'category', 'cabelo', 'duration', 90, 'price', 180, 'color', 'terracotta', 'active', true),
    jsonb_build_object('id', 'service-default-brow-design', 'name', 'Design de sobrancelha', 'category', 'estética', 'duration', 30, 'price', 70, 'color', 'rose', 'active', true),
    jsonb_build_object('id', 'service-default-brow-design-tint', 'name', 'Design de sobrancelha com henna ou coloração', 'category', 'estética', 'duration', 45, 'price', 85, 'color', 'rose', 'active', true),
    jsonb_build_object('id', 'service-default-brow-lamination', 'name', 'Brow lamination', 'category', 'estética', 'duration', 60, 'price', 140, 'color', 'rose', 'active', true),
    jsonb_build_object('id', 'service-default-lash-lifting', 'name', 'Lash lifting', 'category', 'estética', 'duration', 60, 'price', 140, 'color', 'rose', 'active', true),
    jsonb_build_object('id', 'service-default-lash-brow-combo', 'name', 'Combo lash e brow', 'category', 'estética', 'duration', 100, 'price', 265, 'color', 'rose', 'active', true),
    jsonb_build_object('id', 'service-default-lash-brazilian', 'name', 'Extensão de cílios — volume brasileiro', 'category', 'estética', 'duration', 150, 'price', 120, 'color', 'rose', 'active', true),
    jsonb_build_object('id', 'service-default-lash-egyptian', 'name', 'Extensão de cílios — volume egípcio', 'category', 'estética', 'duration', 150, 'price', 130, 'color', 'rose', 'active', true),
    jsonb_build_object('id', 'service-default-lash-luxury', 'name', 'Extensão de cílios — volume luxo', 'category', 'estética', 'duration', 160, 'price', 140, 'color', 'rose', 'active', true),
    jsonb_build_object('id', 'service-default-lash-power', 'name', 'Extensão de cílios — volume power (capping)', 'category', 'estética', 'duration', 180, 'price', 150, 'color', 'rose', 'active', true),
    jsonb_build_object('id', 'service-default-lash-maintenance', 'name', 'Manutenção de extensão de cílios (a partir de R$ 100)', 'category', 'estética', 'duration', 90, 'price', 100, 'color', 'rose', 'active', true)
  );
  v_current_services jsonb;
  v_missing_services jsonb;
begin
  for workspace in
    select salon_id, payload
    from public.salon_workspace
    for update
  loop
    v_current_services := coalesce(workspace.payload -> 'services', '[]'::jsonb);
    select coalesce(jsonb_agg(candidate.value order by candidate.ordinality), '[]'::jsonb)
      into v_missing_services
    from jsonb_array_elements(v_catalog) with ordinality as candidate(value, ordinality)
    where not exists (
      select 1
      from jsonb_array_elements(v_current_services) as existing(value)
      where existing.value ->> 'id' = candidate.value ->> 'id'
        or lower(btrim(existing.value ->> 'name')) = lower(btrim(candidate.value ->> 'name'))
    );

    if jsonb_array_length(v_missing_services) > 0 then
      update public.salon_workspace
      set payload = jsonb_set(
            workspace.payload,
            '{services}',
            v_current_services || v_missing_services,
            true
          ),
          version = version + 1,
          updated_at = now()
      where salon_id = workspace.salon_id;
    end if;
  end loop;
end;
$$;

commit;
