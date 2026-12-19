-- Secure LiveKit context RPC: derives the target identity from auth.uid().
create or replace function public.medlink_user_sos_context()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $function$
  select public.medlink_brain_user_context(auth.uid());
$function$;

revoke all on function public.medlink_user_sos_context() from public, anon;
grant execute on function public.medlink_user_sos_context() to authenticated;
comment on function public.medlink_user_sos_context() is
'Returns the authenticated user public profile, local verified health professionals and public-feed SOS context. Uses auth.uid(); never accepts another user ID.';
