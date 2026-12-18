alter table public.health_feed_posts add column if not exists moderation_status text not null default 'visible' check (moderation_status in ('visible','hidden'));
drop policy if exists "Authenticated users can read health feed posts" on public.health_feed_posts;
create policy "Authenticated users can read visible health feed posts" on public.health_feed_posts for select to authenticated using (moderation_status='visible');
drop policy if exists "Authors can update own health feed posts" on public.health_feed_posts;
create policy "Authors can update own visible health feed posts" on public.health_feed_posts for update to authenticated using (author_id=auth.uid() and moderation_status='visible') with check (author_id=auth.uid() and moderation_status='visible');

create table if not exists public.health_feed_moderation_audit (
 id uuid primary key default gen_random_uuid(),
 report_id uuid,
 post_id uuid not null,
 admin_id uuid not null references auth.users(id),
 action text not null check (action in ('hidden','reviewed','dismissed')),
 note text,
 created_at timestamptz not null default now()
);
alter table public.health_feed_moderation_audit enable row level security;
create index if not exists health_feed_moderation_audit_post on public.health_feed_moderation_audit(post_id,created_at desc);
