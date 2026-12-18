create schema if not exists private;
create table if not exists private.medlink_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  admin_email text not null,
  role text not null default 'super_admin' check (role in ('super_admin','reviewer')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table private.medlink_admins enable row level security;
revoke all on private.medlink_admins from anon, authenticated, public;
grant usage on schema private to authenticated;
insert into private.medlink_admins (user_id,admin_email,role,is_active)
select id,lower(email),'super_admin',true from auth.users
where lower(email)=lower('oficialgabrielag@gmail.com') and email_confirmed_at is not null
on conflict(user_id) do update set admin_email=excluded.admin_email,role='super_admin',is_active=true,updated_at=now();
create or replace function private.is_medlink_admin()
returns boolean language sql stable security definer set search_path=''
as $$ select exists(select 1 from private.medlink_admins a where a.user_id=(select auth.uid()) and a.is_active=true); $$;
revoke all on function private.is_medlink_admin() from public,anon;
grant execute on function private.is_medlink_admin() to authenticated;
revoke all on function public.is_medlink_admin() from public,anon,authenticated;
drop function if exists public.is_medlink_admin();
drop policy if exists health_professionals_admin_read on public.health_professionals;
create policy health_professionals_admin_read on public.health_professionals for select to authenticated using ((select private.is_medlink_admin()));
drop policy if exists health_facilities_admin_read on public.health_facilities;
create policy health_facilities_admin_read on public.health_facilities for select to authenticated using ((select private.is_medlink_admin()));
drop policy if exists appointment_requests_admin_read on public.appointment_requests;
create policy appointment_requests_admin_read on public.appointment_requests for select to authenticated using ((select private.is_medlink_admin()));