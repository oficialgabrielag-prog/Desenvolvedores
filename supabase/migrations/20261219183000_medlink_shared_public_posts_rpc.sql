create or replace function public.medlink_shared_posts(p_limit integer default 50)
returns table (
  id uuid,
  author_id uuid,
  body text,
  created_at timestamptz,
  author_name text,
  author_username text,
  avatar_url text,
  media jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    p.author_id,
    p.body,
    p.created_at,
    coalesce(nullif(trim(pr.display_name), ''), nullif(trim(pr.username), ''), 'Membro KONECTA') as author_name,
    pr.username as author_username,
    pr.avatar_url,
    coalesce((
      select jsonb_agg(jsonb_build_object('url', pm.media_url, 'mime_type', pm.mime_type, 'position', pm.position) order by pm.position)
      from public.post_media pm
      where pm.post_id = p.id
        and pm.media_url is not null
        and (lower(coalesce(pm.mime_type, '')) like 'image/%' or lower(coalesce(pm.media_type, '')) in ('image', 'photo'))
    ), '[]'::jsonb) as media
  from public.posts p
  join public.profiles pr on pr.user_id = p.author_id
  where p.status = 'published'
    and p.visibility = 'public'
    and p.share_to_medlink is true
    and pr.visibility = 'public'
  order by p.created_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 100));
$$;

revoke all on function public.medlink_shared_posts(integer) from public;
grant execute on function public.medlink_shared_posts(integer) to anon, authenticated;
