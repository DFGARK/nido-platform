-- NIDO — 0015 Staff administration: add an (already invited) auth user to the business.
-- The invitation itself is sent by the server with the Supabase Admin API; this function
-- only links the user, so the permission rules stay in the database.

create or replace function public.staff_add_member(p_business uuid, p_user uuid, p_display_name text, p_role_keys text[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  perform app.require_perm(p_business, 'staff.manage');
  if p_user = auth.uid() then raise exception 'cannot_change_own_roles' using errcode = '42501'; end if;
  if 'owner' = any(p_role_keys) and not app.is_owner(p_business) then raise exception 'forbidden' using errcode = '42501'; end if;
  if length(trim(coalesce(p_display_name, ''))) < 1 then raise exception 'invalid_name' using errcode = '22023'; end if;
  insert into public.staff_members(business_id, user_id, display_name, created_by)
    values (p_business, p_user, left(trim(p_display_name), 80), auth.uid())
    on conflict (business_id, user_id) do update set active = true, display_name = excluded.display_name
    returning id into sid;
  delete from public.staff_roles where staff_member_id = sid;
  insert into public.staff_roles(staff_member_id, role_id, assigned_by)
    select sid, r.id, auth.uid() from public.roles r where r.business_id = p_business and r.key = any(p_role_keys);
  perform app.audit(p_business, 'staff.added', 'staff_member', sid::text, jsonb_build_object('roles', p_role_keys, 'display_name', p_display_name), null);
  return sid;
end $$;
revoke execute on function public.staff_add_member(uuid, uuid, text, text[]) from public, anon;
grant execute on function public.staff_add_member(uuid, uuid, text, text[]) to authenticated;

-- Deactivating a member is audited (the update grant alone would not say who did it).
create or replace function app.audit_staff_member_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.active is distinct from old.active or new.display_name is distinct from old.display_name or new.mfa_required is distinct from old.mfa_required then
    perform app.audit(new.business_id, case when new.active is distinct from old.active then (case when new.active then 'staff.reactivated' else 'staff.deactivated' end) else 'staff.updated' end,
      'staff_member', new.id::text, jsonb_build_object('active', new.active, 'display_name', new.display_name, 'mfa_required', new.mfa_required), null);
  end if;
  return new;
end $$;
create trigger t_staff_members_audit after update on public.staff_members for each row execute function app.audit_staff_member_change();
