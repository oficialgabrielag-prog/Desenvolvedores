create or replace function public.medlink_admin_role_for_user(p_user_id uuid)
returns text language sql stable security definer set search_path=''
as $$ select a.role from private.medlink_admins a where a.user_id=p_user_id and a.is_active=true limit 1; $$;
revoke all on function public.medlink_admin_role_for_user(uuid) from public,anon,authenticated;
grant execute on function public.medlink_admin_role_for_user(uuid) to service_role;