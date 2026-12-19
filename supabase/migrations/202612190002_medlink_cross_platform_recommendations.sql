-- Cross-platform recommendations: only posts explicitly authorised by their authors.
ALTER TABLE public.health_feed_posts
  ADD COLUMN IF NOT EXISTS share_to_konecta boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_health_feed_posts_share_to_konecta_created
  ON public.health_feed_posts (created_at DESC)
  WHERE share_to_konecta = true AND moderation_status = 'visible';

CREATE OR REPLACE FUNCTION public.medlink_cross_recommendations(p_limit integer DEFAULT 8)
RETURNS TABLE (
  post_id uuid,
  content text,
  created_at timestamptz,
  author_name text,
  author_avatar_url text,
  origin_url text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.id,
    p.content,
    p.created_at,
    COALESCE(NULLIF(BTRIM(pr.full_name), ''), 'Membro MEDLINK'),
    mp.avatar_url,
    'medlink://feed'
  FROM public.health_feed_posts AS p
  JOIN public.profiles AS pr ON pr.id = p.author_id
  LEFT JOIN public.medlink_public_profiles AS mp ON mp.user_id = p.author_id
  WHERE p.share_to_konecta = true
    AND p.moderation_status = 'visible'
    AND NULLIF(BTRIM(p.content), '') IS NOT NULL
  ORDER BY p.created_at DESC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 8), 12));
$$;

REVOKE ALL ON FUNCTION public.medlink_cross_recommendations(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.medlink_cross_recommendations(integer) TO anon, authenticated;
