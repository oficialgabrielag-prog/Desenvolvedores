create table if not exists public.medlink_friend_requests (
 id uuid primary key default gen_random_uuid(),
 requester_id uuid not null references auth.users(id) on delete cascade,
 addressee_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'pending' check (status in ('pending','accepted','rejected')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint medlink_friend_requests_not_self check (requester_id <> addressee_id)
);
create unique index if not exists medlink_friend_requests_active_pair
 on public.medlink_friend_requests (least(requester_id,addressee_id), greatest(requester_id,addressee_id))
 where status in ('pending','accepted');
create index if not exists medlink_friend_requests_addressee_status on public.medlink_friend_requests(addressee_id,status,created_at desc);
create index if not exists medlink_friend_requests_requester_status on public.medlink_friend_requests(requester_id,status,created_at desc);
alter table public.medlink_friend_requests enable row level security;

create table if not exists public.medlink_notifications (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 actor_id uuid references auth.users(id) on delete set null,
 title text not null check (char_length(title) between 1 and 160),
 body text not null default '' check (char_length(body) <= 500),
 notification_type text not null check (char_length(notification_type) between 1 and 80),
 data jsonb not null default '{}'::jsonb,
 read_at timestamptz,
 created_at timestamptz not null default now()
);
create index if not exists medlink_notifications_user_created on public.medlink_notifications(user_id,created_at desc);
create index if not exists medlink_notifications_unread on public.medlink_notifications(user_id) where read_at is null;
alter table public.medlink_notifications enable row level security;

create table if not exists public.health_feed_reports (
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references public.health_feed_posts(id) on delete cascade,
 reporter_id uuid not null references auth.users(id) on delete cascade,
 reason text not null default 'Conteúdo inadequado' check (char_length(reason) between 3 and 300),
 status text not null default 'pending' check (status in ('pending','reviewed','dismissed')),
 created_at timestamptz not null default now(),
 unique(post_id,reporter_id)
);
alter table public.health_feed_reports enable row level security;

grant usage on schema public to authenticated;
