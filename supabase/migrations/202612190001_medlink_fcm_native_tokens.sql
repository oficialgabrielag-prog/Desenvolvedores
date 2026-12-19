alter table public.device_push_tokens
  alter column expo_push_token drop not null;

alter table public.device_push_tokens
  add column if not exists fcm_token text;

create unique index if not exists device_push_tokens_fcm_token_key
  on public.device_push_tokens (fcm_token);

alter table public.device_push_tokens
  drop constraint if exists device_push_tokens_token_format;

alter table public.device_push_tokens
  add constraint device_push_tokens_has_provider_token
  check (expo_push_token is not null or fcm_token is not null);
