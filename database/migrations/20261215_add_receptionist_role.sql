-- Add receptionist access profile for existing Charm Supabase projects.
-- Receptionists can use the whole salon agenda and client records, but no
-- finance, inventory, reports, settings, or user management by default.
begin;

alter table public.salon_members drop constraint if exists salon_members_role_check;
alter table public.salon_members
  add constraint salon_members_role_check
  check (role in ('manager', 'supervisor', 'receptionist', 'professional'));

alter table public.salon_invites drop constraint if exists salon_invites_role_check;
alter table public.salon_invites
  add constraint salon_invites_role_check
  check (role in ('manager', 'supervisor', 'receptionist', 'professional'));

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
      when 'receptionist' then '{"dashboard":true,"agenda":true,"clients":true,"team":false,"services":false,"inventory":false,"finance":false,"reports":false,"settings":false,"access":false}'::jsonb
      else '{"dashboard":true,"agenda":true,"clients":false,"team":false,"services":true,"inventory":false,"finance":false,"reports":false,"settings":false,"access":false}'::jsonb
    end) || member.permissions
  from public.salon_members as member
  where member.salon_id = p_salon_id
    and member.user_id = (select auth.uid())
    and member.status = 'active'
  limit 1;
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

commit;
