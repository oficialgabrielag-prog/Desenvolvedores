-- Server-side possible-SOS detector for public health-feed posts.
-- Flags are triage signals only; they are not diagnoses or confirmed emergencies.

create table if not exists private.health_feed_sos_alerts (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null unique references public.health_feed_posts(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  risk_level text not null check (risk_level in ('high', 'review')),
  category text not null check (category in ('emergency', 'pediatric', 'maternal', 'mental_health')),
  detection_reason text not null,
  status text not null default 'needs_review' check (status in ('needs_review', 'reviewed', 'dismissed')),
  detected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists private.health_feed_sos_recipients (
  post_id uuid not null references public.health_feed_posts(id) on delete cascade,
  professional_user_id uuid not null references auth.users(id) on delete cascade,
  notified_at timestamptz not null default now(),
  primary key (post_id, professional_user_id)
);

alter table private.health_feed_sos_alerts enable row level security;
alter table private.health_feed_sos_recipients enable row level security;
revoke all on table private.health_feed_sos_alerts from public, anon, authenticated;
revoke all on table private.health_feed_sos_recipients from public, anon, authenticated;
grant usage on schema private to service_role;
grant all on table private.health_feed_sos_alerts to service_role;
grant all on table private.health_feed_sos_recipients to service_role;

create index if not exists health_feed_sos_alerts_detected_idx
  on private.health_feed_sos_alerts (detected_at desc)
  where status = 'needs_review';

create or replace function private.classify_health_feed_sos(post_content text)
returns table (risk_level text, category text, detection_reason text)
language plpgsql immutable security definer set search_path to ''
as $function$
declare v_text text;
begin
  v_text := pg_catalog.lower(pg_catalog.translate(coalesce(post_content, ''), 'áàâãéêíóôõúüç', 'aaaaeeiooouuc'));
  if v_text ~ '(quero morrer|vou me matar|vou suicidar|tentativa de suicidio|pensando em suicidio|autoagressao|me cortar para morrer)' then
    return query select 'high'::text, 'mental_health'::text, 'Linguagem explícita de risco de autoagressão ou suicídio; requer avaliação humana imediata.'::text; return;
  end if;
  if v_text ~ '(gravida|gravidez|gestante|parto)' and v_text ~ '(sangramento intenso|hemorragia|convulsao|desmaiei|inconsciente|dor muito forte|nao consigo respirar)' then
    return query select 'high'::text, 'maternal'::text, 'Publicação menciona gravidez/parto e possível sinal de perigo; requer avaliação humana.'::text; return;
  end if;
  if v_text ~ '(bebe|recem nascido|crianca|filho|minha filha|minha crianca)' and v_text ~ '(nao respira|dificuldade para respirar|convulsao|inconsciente|nao acorda|engasgou|sangramento intenso)' then
    return query select 'high'::text, 'pediatric'::text, 'Publicação menciona criança/recém-nascido e possível sinal de perigo; requer avaliação humana.'::text; return;
  end if;
  if v_text ~ '(nao consigo respirar|falta de ar|dor forte no peito|dor no peito muito forte|hemorragia|sangramento intenso|convulsao|desmaiei|desmaiou|inconsciente|perdi a consciencia|nao acorda|sinais de avc|derrame|reacao alergica grave|choque)' then
    return query select 'high'::text, 'emergency'::text, 'Publicação contém linguagem compatível com possível emergência; não é diagnóstico.'::text; return;
  end if;
  if v_text ~ '(^|[^a-z])(sos|emergencia|urgente|ajuda urgente|preciso de ajuda agora)([^a-z]|$)' then
    return query select 'review'::text, 'emergency'::text, 'Publicação contém pedido SOS/urgência e precisa de confirmação humana.'::text; return;
  end if;
  return;
end;
$function$;

revoke all on function private.classify_health_feed_sos(text) from public, anon, authenticated;
grant execute on function private.classify_health_feed_sos(text) to service_role;

create or replace function private.detect_health_feed_sos_post()
returns trigger language plpgsql security definer set search_path to ''
as $function$
declare
  v_risk text; v_category text; v_reason text; v_alert_id uuid;
  v_province text; v_municipality text;
begin
  select c.risk_level, c.category, c.detection_reason into v_risk, v_category, v_reason
  from private.classify_health_feed_sos(new.content) c;
  if v_risk is null then return new; end if;

  insert into private.health_feed_sos_alerts (post_id, author_id, risk_level, category, detection_reason)
  values (new.id, new.author_id, v_risk, v_category, v_reason)
  on conflict (post_id) do nothing returning id into v_alert_id;
  if v_alert_id is null then return new; end if;

  select pp.province, pp.municipality into v_province, v_municipality
  from public.medlink_public_profiles pp where pp.user_id = new.author_id;
  if nullif(pg_catalog.btrim(v_province), '') is null or nullif(pg_catalog.btrim(v_municipality), '') is null then return new; end if;

  with inserted_recipients as (
    insert into private.health_feed_sos_recipients (post_id, professional_user_id)
    select new.id, hp.applicant_user_id
    from public.health_professionals hp
    where hp.applicant_user_id is not null and hp.applicant_user_id <> new.author_id
      and hp.status = 'active' and hp.verified_at is not null
      and pg_catalog.lower(pg_catalog.btrim(hp.province)) = pg_catalog.lower(pg_catalog.btrim(v_province))
      and pg_catalog.lower(pg_catalog.btrim(hp.municipality)) = pg_catalog.lower(pg_catalog.btrim(v_municipality))
    on conflict (post_id, professional_user_id) do nothing
    returning professional_user_id
  )
  insert into public.medlink_notifications (user_id, actor_id, title, body, notification_type, data)
  select r.professional_user_id, new.author_id,
    'Possível pedido SOS no seu município',
    'Uma publicação do Feed de Saúde foi sinalizada automaticamente. Verifique o conteúdo antes de qualquer intervenção.',
    'sos_possible',
    pg_catalog.jsonb_build_object('post_id', new.id::text, 'risk_level', v_risk, 'category', v_category, 'source', 'health_feed_sos_detector')
  from inserted_recipients r
  where coalesce((select np.feed_updates from public.notification_preferences np where np.user_id = r.professional_user_id), true);

  return new;
end;
$function$;

revoke all on function private.detect_health_feed_sos_post() from public, anon, authenticated;
drop trigger if exists health_feed_posts_sos_detector on public.health_feed_posts;
create trigger health_feed_posts_sos_detector
after insert or update of content on public.health_feed_posts
for each row execute function private.detect_health_feed_sos_post();

create or replace function public.medlink_brain_user_context(target_user_id uuid)
returns jsonb language sql stable security definer set search_path to ''
as $function$
with viewer as (
  select p.id, coalesce(nullif(pg_catalog.btrim(p.full_name), ''), 'Utilizador MEDLINK') as full_name,
    pp.role, pp.province, pp.municipality,
    exists(select 1 from public.health_professionals own where own.applicant_user_id = p.id and own.status = 'active' and own.verified_at is not null) as is_verified_professional
  from public.profiles p left join public.medlink_public_profiles pp on pp.user_id = p.id
  where p.id = target_user_id
)
select coalesce((
  select pg_catalog.jsonb_build_object(
    'user', pg_catalog.jsonb_build_object('name', v.full_name, 'role', v.role, 'province', v.province, 'municipality', v.municipality),
    'is_verified_professional', v.is_verified_professional,
    'nearby_professionals', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', c.id, 'name', c.full_name, 'professional_type', c.professional_type, 'specialty', c.specialty,
        'province', c.province, 'municipality', c.municipality, 'public_phone', c.public_phone,
        'public_whatsapp', c.public_whatsapp, 'consultation_mode', c.consultation_mode,
        'facility_name', c.facility_name, 'facility_address', c.facility_address,
        'facility_phone', c.facility_phone, 'facility_whatsapp', c.facility_whatsapp
      ) order by c.full_name)
      from (
        select hp.id, hp.full_name, hp.professional_type, hp.specialty, hp.province, hp.municipality,
          hp.public_phone, hp.public_whatsapp, hp.consultation_mode, hf.name as facility_name,
          hf.address as facility_address, hf.phone as facility_phone, hf.whatsapp as facility_whatsapp
        from public.health_professionals hp left join public.health_facilities hf on hf.id = hp.facility_id
        where hp.status = 'active' and hp.verified_at is not null and v.province is not null and v.municipality is not null
          and pg_catalog.lower(pg_catalog.btrim(hp.province)) = pg_catalog.lower(pg_catalog.btrim(v.province))
          and pg_catalog.lower(pg_catalog.btrim(hp.municipality)) = pg_catalog.lower(pg_catalog.btrim(v.municipality))
        order by hp.full_name limit 8
      ) c
    ), '[]'::jsonb),
    'sos_post_count', (
      select pg_catalog.count(*) from private.health_feed_sos_alerts a
      join public.health_feed_posts p on p.id = a.post_id
      join public.medlink_public_profiles ap on ap.user_id = a.author_id
      where a.status = 'needs_review' and p.moderation_status = 'visible' and a.author_id <> v.id
        and a.detected_at >= pg_catalog.now() - interval '24 hours'
        and v.province is not null and v.municipality is not null
        and pg_catalog.lower(pg_catalog.btrim(ap.province)) = pg_catalog.lower(pg_catalog.btrim(v.province))
        and pg_catalog.lower(pg_catalog.btrim(ap.municipality)) = pg_catalog.lower(pg_catalog.btrim(v.municipality))
    ),
    'sos_posts', case when v.is_verified_professional then coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'post_id', c.post_id, 'risk_level', c.risk_level, 'category', c.category,
        'detection_reason', c.detection_reason, 'content_excerpt', c.content_excerpt, 'detected_at', c.detected_at
      ) order by c.detected_at desc)
      from (
        select a.post_id, a.risk_level, a.category, a.detection_reason,
          pg_catalog.left(p.content, 360) as content_excerpt, a.detected_at
        from private.health_feed_sos_alerts a
        join public.health_feed_posts p on p.id = a.post_id
        join public.medlink_public_profiles ap on ap.user_id = a.author_id
        where a.status = 'needs_review' and p.moderation_status = 'visible' and a.author_id <> v.id
          and a.detected_at >= pg_catalog.now() - interval '24 hours'
          and v.province is not null and v.municipality is not null
          and pg_catalog.lower(pg_catalog.btrim(ap.province)) = pg_catalog.lower(pg_catalog.btrim(v.province))
          and pg_catalog.lower(pg_catalog.btrim(ap.municipality)) = pg_catalog.lower(pg_catalog.btrim(v.municipality))
        order by a.detected_at desc limit 5
      ) c
    ), '[]'::jsonb) else '[]'::jsonb end
  )
  from viewer v
), pg_catalog.jsonb_build_object('user', null, 'is_verified_professional', false, 'nearby_professionals', '[]'::jsonb, 'sos_post_count', 0, 'sos_posts', '[]'::jsonb));
$function$;

revoke all on function public.medlink_brain_user_context(uuid) from public, anon, authenticated;
grant execute on function public.medlink_brain_user_context(uuid) to service_role;
comment on function public.medlink_brain_user_context(uuid) is
'Returns public profile fields, active verified local professionals, and public-feed SOS posts only to verified professionals. Service-role only.';
