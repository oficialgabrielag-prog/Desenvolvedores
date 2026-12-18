create table if not exists public.emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  contact_name text not null check (char_length(btrim(contact_name)) between 2 and 100),
  phone text not null check (phone ~ '^[+]?[0-9][0-9 ()-]{5,24}$'),
  relationship text null check (relationship is null or char_length(relationship) <= 60),
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists emergency_contacts_user_idx on public.emergency_contacts(user_id);
create unique index if not exists emergency_contacts_one_primary_per_user_idx on public.emergency_contacts(user_id) where is_primary;
alter table public.emergency_contacts enable row level security;
revoke all on table public.emergency_contacts from public, anon, authenticated;
grant select, delete on public.emergency_contacts to authenticated;
grant insert (user_id, contact_name, phone, relationship, is_primary) on public.emergency_contacts to authenticated;
grant update (contact_name, phone, relationship, is_primary) on public.emergency_contacts to authenticated;
create policy emergency_contacts_read_own on public.emergency_contacts for select to authenticated using ((select auth.uid()) = user_id);
create policy emergency_contacts_insert_own on public.emergency_contacts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy emergency_contacts_update_own on public.emergency_contacts for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy emergency_contacts_delete_own on public.emergency_contacts for delete to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  appointment_updates boolean not null default true,
  health_reminders boolean not null default false,
  product_updates boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.notification_preferences enable row level security;
revoke all on table public.notification_preferences from public, anon, authenticated;
grant select on public.notification_preferences to authenticated;
grant insert (user_id, appointment_updates, health_reminders, product_updates) on public.notification_preferences to authenticated;
grant update (appointment_updates, health_reminders, product_updates) on public.notification_preferences to authenticated;
create policy notification_preferences_read_own on public.notification_preferences for select to authenticated using ((select auth.uid()) = user_id);
create policy notification_preferences_insert_own on public.notification_preferences for insert to authenticated with check ((select auth.uid()) = user_id);
create policy notification_preferences_update_own on public.notification_preferences for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create or replace function public.set_medlink_user_settings_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end;
$$;
revoke all on function public.set_medlink_user_settings_updated_at() from public, anon, authenticated;
create trigger emergency_contacts_updated_at before update on public.emergency_contacts for each row execute function public.set_medlink_user_settings_updated_at();
create trigger notification_preferences_updated_at before update on public.notification_preferences for each row execute function public.set_medlink_user_settings_updated_at();),
  relationship text null check (relationship is null or char_length(relationship) <= 60),
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists emergency_contacts_user_idx on public.emergency_contacts(user_id);
create unique index if not exists emergency_contacts_one_primary_per_user_idx on public.emergency_contacts(user_id) where is_primary;
alter table public.emergency_contacts enable row level security;
revoke all on table public.emergency_contacts from public, anon, authenticated;
grant select, delete on public.emergency_contacts to authenticated;
grant insert (user_id, contact_name, phone, relationship, is_primary) on public.emergency_contacts to authenticated;
grant update (contact_name, phone, relationship, is_primary) on public.emergency_contacts to authenticated;
create policy emergency_contacts_read_own on public.emergency_contacts for select to authenticated using ((select auth.uid()) = user_id);
create policy emergency_contacts_insert_own on public.emergency_contacts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy emergency_contacts_update_own on public.emergency_contacts for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy emergency_contacts_delete_own on public.emergency_contacts for delete to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  appointment_updates boolean not null default true,
  health_reminders boolean not null default false,
  product_updates boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.notification_preferences enable row level security;
revoke all on table public.notification_preferences from public, anon, authenticated;
grant select on public.notification_preferences to authenticated;
grant insert (user_id, appointment_updates, health_reminders, product_updates) on public.notification_preferences to authenticated;
grant update (appointment_updates, health_reminders, product_updates) on public.notification_preferences to authenticated;
create policy notification_preferences_read_own on public.notification_preferences for select to authenticated using ((select auth.uid()) = user_id);
create policy notification_preferences_insert_own on public.notification_preferences for insert to authenticated with check ((select auth.uid()) = user_id);
create policy notification_preferences_update_own on public.notification_preferences for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create or replace function public.set_medlink_user_settings_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end;
$$;
revoke all on function public.set_medlink_user_settings_updated_at() from public, anon, authenticated;
create trigger emergency_contacts_updated_at before update on public.emergency_contacts for each row execute function public.set_medlink_user_settings_updated_at();
create trigger notification_preferences_updated_at before update on public.notification_preferences for each row execute function public.set_medlink_user_settings_updated_at();