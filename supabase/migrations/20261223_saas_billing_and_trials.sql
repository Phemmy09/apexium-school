-- SaaS Billing, 90-Day Free Trials & Dynamic Usage-Based Subscriptions Migration

alter table public.school_settings
  add column if not exists campus_count integer not null default 1 check (campus_count >= 1),
  add column if not exists ai_credit_pack text not null default 'standard' check (ai_credit_pack in ('standard','growth','enterprise'));

create table if not exists public.platform_subscriptions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  reference text not null unique,
  amount_kobo bigint not null check (amount_kobo >= 500000),
  student_count integer not null default 0,
  teacher_count integer not null default 0,
  campus_count integer not null default 1,
  ai_credit_pack text not null default 'standard' check (ai_credit_pack in ('standard','growth','enterprise')),
  paystack_customer_code text not null default '',
  paystack_authorization_code text not null default '',
  status text not null default 'pending' check (status in ('pending','paid','failed')),
  billing_period_start timestamptz,
  billing_period_end timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists platform_subscriptions_school_idx
  on public.platform_subscriptions (school_id, created_at desc);

alter table public.platform_subscriptions enable row level security;

drop policy if exists platform_subscriptions_owner_read on public.platform_subscriptions;
create policy platform_subscriptions_owner_read on public.platform_subscriptions
  for select using (public.has_school_role(school_id, array['owner']));

drop policy if exists platform_subscriptions_super_admin_all on public.platform_subscriptions;
create policy platform_subscriptions_super_admin_all on public.platform_subscriptions
  for all using (exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid()))
  with check (exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid()));
