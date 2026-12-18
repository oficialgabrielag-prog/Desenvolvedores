create table if not exists public.device_push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  expo_push_token text not null unique,
  device_platform text not null check (device_platform in ('android','ios')),
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint device_push_tokens_token_format check (
    expo_push_token like 'ExponentPushToken[%'
    or expo_push_token like 'ExpoPushToken[%'
  )
);
create index if not exists device_push_tokens_user_id_idx on public.device_push_tokens(user_id);
alter table public.device_push_tokens enable row level security;
drop policy if exists device_push_tokens_select_own on public.device_push_tokens;
create policy device_push_tokens_select_own on public.device_push_tokens for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists device_push_tokens_insert_own on public.device_push_tokens;
create policy device_push_tokens_insert_own on public.device_push_tokens for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists device_push_tokens_update_own on public.device_push_tokens;
create policy device_push_tokens_update_own on public.device_push_tokens for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists device_push_tokens_delete_own on public.device_push_tokens;
create policy device_push_tokens_delete_own on public.device_push_tokens for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.device_push_tokens to authenticated;
revoke all on public.device_push_tokens from anon;
create or replace function public.set_medlink_push_token_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  new.last_seen_at = now();
  return new;
end;
$$;
drop trigger if exists set_medlink_push_token_updated_at on public.device_push_tokens;
create trigger set_medlink_push_token_updated_at before update on public.device_push_tokens for each row execute function public.set_medlink_push_token_updated_at();
