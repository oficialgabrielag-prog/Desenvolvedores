-- MEDLINK manual subscriptions and payment administration.
create table if not exists public.medlink_subscription_plans (
 id uuid primary key default gen_random_uuid(), code text not null unique, name text not null,
 audience text not null check (audience in ('professional','clinic','hospital')),
 description text not null default '', price_aoa integer not null check (price_aoa >= 0),
 duration_days integer not null default 30 check (duration_days between 1 and 366),
 features jsonb not null default '[]'::jsonb, is_active boolean not null default true,
 sort_order integer not null default 0, updated_at timestamptz not null default now(), created_at timestamptz not null default now()
);
create table if not exists public.medlink_payment_requests (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 plan_id uuid not null references public.medlink_subscription_plans(id), plan_code text not null, plan_name text not null,
 amount_aoa integer not null check (amount_aoa > 0),
 payment_method text not null check (payment_method in ('multicaixa_express','unitel_money')),
 payer_phone text not null, transaction_reference text not null,
 status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
 whatsapp_sent_at timestamptz, admin_note text, reviewed_by uuid references auth.users(id),
 reviewed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists medlink_payment_requests_user_created_idx on public.medlink_payment_requests(user_id,created_at desc);
create index if not exists medlink_payment_requests_status_created_idx on public.medlink_payment_requests(status,created_at asc);
create unique index if not exists medlink_payment_unique_reference_idx on public.medlink_payment_requests(payment_method, lower(trim(transaction_reference)));
create table if not exists public.medlink_user_subscriptions (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 plan_id uuid not null references public.medlink_subscription_plans(id),
 payment_request_id uuid not null unique references public.medlink_payment_requests(id),
 status text not null default 'active' check (status in ('active','expired','suspended','cancelled')),
 starts_at timestamptz not null default now(), ends_at timestamptz not null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists medlink_user_subscriptions_user_status_idx on public.medlink_user_subscriptions(user_id,status,ends_at desc);
create table if not exists public.medlink_payment_audit (
 id uuid primary key default gen_random_uuid(), payment_request_id uuid not null references public.medlink_payment_requests(id),
 admin_id uuid not null references auth.users(id), action text not null check (action in ('approved','rejected','plan_updated','subscription_suspended')),
 note text, created_at timestamptz not null default now()
);
alter table public.medlink_subscription_plans enable row level security;
alter table public.medlink_payment_requests enable row level security;
alter table public.medlink_user_subscriptions enable row level security;
alter table public.medlink_payment_audit enable row level security;
drop policy if exists "medlink plans public read active" on public.medlink_subscription_plans;
create policy "medlink plans public read active" on public.medlink_subscription_plans for select to authenticated using (is_active = true);
drop policy if exists "medlink users read own payment requests" on public.medlink_payment_requests;
create policy "medlink users read own payment requests" on public.medlink_payment_requests for select to authenticated using (user_id = auth.uid());
drop policy if exists "medlink users read own subscriptions" on public.medlink_user_subscriptions;
create policy "medlink users read own subscriptions" on public.medlink_user_subscriptions for select to authenticated using (user_id = auth.uid());
drop policy if exists "medlink users read own payment audit" on public.medlink_payment_audit;
create policy "medlink users read own payment audit" on public.medlink_payment_audit for select to authenticated using (exists(select 1 from public.medlink_payment_requests r where r.id=payment_request_id and r.user_id=auth.uid()));
revoke all on public.medlink_subscription_plans, public.medlink_payment_requests, public.medlink_user_subscriptions, public.medlink_payment_audit from anon, authenticated;
grant select on public.medlink_subscription_plans, public.medlink_payment_requests, public.medlink_user_subscriptions to authenticated;
insert into public.medlink_subscription_plans(code,name,audience,description,price_aoa,duration_days,features,sort_order)
values
 ('professional_basic','Profissional Basic','professional','Ferramentas essenciais para profissionais de saúde.',3000,30,'["Perfil profissional no directório","Receber pedidos de consulta","Agenda de consultas","Mensagens privadas com pacientes","Painel básico de actividade"]'::jsonb,10),
 ('professional_premium','Profissional Premium','professional','Mais ferramentas para gerir e expandir o atendimento.',6000,30,'["Tudo do plano Basic","Destaque do perfil profissional","Consultas por vídeo e voz","Estatísticas de actividade","Gestão avançada da agenda","Prioridade no suporte"]'::jsonb,20),
 ('clinic','Clínica','clinic','Ferramentas de gestão e presença para clínicas.',15000,30,'["Perfil institucional verificado","Directório de serviços","Gestão de pedidos de consulta","Gestão de equipa clínica","Painel de actividade da unidade","Relatórios administrativos"]'::jsonb,30),
 ('hospital','Hospital','hospital','Ferramentas institucionais para operações hospitalares.',30000,30,'["Tudo do plano Clínica","Gestão multi-serviço e departamentos","Gestão alargada de profissionais","Painel institucional avançado","Relatórios consolidados","Suporte prioritário"]'::jsonb,40)
on conflict(code) do nothing;
create table if not exists public.medlink_billing_settings(setting_key text primary key,setting_value jsonb not null,updated_by uuid references auth.users(id),updated_at timestamptz not null default now());
alter table public.medlink_billing_settings enable row level security;
revoke all on public.medlink_billing_settings from anon,authenticated;
insert into public.medlink_billing_settings(setting_key,setting_value) values('consultation_commission_percent','10'::jsonb) on conflict(setting_key) do nothing;
create or replace function public.medlink_admin_review_payment(p_payment_request_id uuid,p_decision text,p_admin_id uuid,p_admin_note text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare req public.medlink_payment_requests%rowtype; existing_end timestamptz; new_end timestamptz;
begin
 if p_decision not in ('approved','rejected') then raise exception 'invalid_decision'; end if;
 if not exists(select 1 from private.medlink_admins a where a.user_id=p_admin_id and a.is_active) then raise exception 'forbidden'; end if;
 select * into req from public.medlink_payment_requests where id=p_payment_request_id for update;
 if not found then raise exception 'payment_not_found'; end if;
 if req.status <> 'pending' then raise exception 'payment_already_reviewed'; end if;
 update public.medlink_payment_requests set status=p_decision,admin_note=nullif(trim(coalesce(p_admin_note,'')),''),reviewed_by=p_admin_id,reviewed_at=now(),updated_at=now() where id=req.id;
 if p_decision='approved' then
  select max(s.ends_at) into existing_end from public.medlink_user_subscriptions s where s.user_id=req.user_id and s.status='active' and s.ends_at>now();
  new_end:=greatest(coalesce(existing_end,now()),now())+make_interval(days=>(select duration_days from public.medlink_subscription_plans where id=req.plan_id));
  update public.medlink_user_subscriptions set status='expired',updated_at=now() where user_id=req.user_id and status='active' and ends_at<=now();
  insert into public.medlink_user_subscriptions(user_id,plan_id,payment_request_id,status,starts_at,ends_at) values(req.user_id,req.plan_id,req.id,'active',greatest(coalesce(existing_end,now()),now()),new_end);
 end if;
 insert into public.medlink_payment_audit(payment_request_id,admin_id,action,note) values(req.id,p_admin_id,p_decision,nullif(trim(coalesce(p_admin_note,'')),''));
 return jsonb_build_object('success',true,'status',p_decision,'user_id',req.user_id,'plan_name',req.plan_name);
end; $$;
revoke all on function public.medlink_admin_review_payment(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.medlink_admin_review_payment(uuid,text,uuid,text) to service_role;
