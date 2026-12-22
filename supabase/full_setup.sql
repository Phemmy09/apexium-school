-- Combined Full Setup SQL for Supabase SQL Editor (run top-to-bottom once on a fresh project)
-- Equivalent to running supabase/migrations/ in order via supabase db push.

-- >>> supabase/migrations/20261217000001_initial_schema.sql
-- Migration: 20261217000001_initial_schema.sql
-- Rollback note: Drop all tenant tables, then platform tables, then helper functions in reverse dependency order.

create extension if not exists pgcrypto;

-- Shared updated_at trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- PLATFORM-LEVEL TABLES (No school_id)
-- ============================================================================

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(code) between 2 and 40),
  name text not null check (char_length(name) between 2 and 80),
  monthly_price_kobo bigint not null default 0 check (monthly_price_kobo >= 0),
  max_students integer not null default 5000 check (max_students > 0),
  sms_monthly_cap integer not null default 1000 check (sms_monthly_cap >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger plans_set_updated_at
  before update on public.plans
  for each row execute function public.set_updated_at();

create table public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 160),
  secondary_name text,
  slug text not null unique check (
    slug ~ '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$'
    and slug not in (
      'www','app','admin','api','super-admin','static','cdn',
      'mail','staging','dev','test','support','status'
    )
  ),
  status text not null default 'trial'
    check (status in ('trial','active','suspended','cancelled')),
  plan_id uuid references public.plans(id),
  trial_ends_at timestamptz,
  renews_on timestamptz,
  timezone text not null default 'Africa/Lagos',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger schools_set_updated_at
  before update on public.schools
  for each row execute function public.set_updated_at();

create table public.school_domains (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  domain text not null unique check (char_length(domain) between 4 and 253),
  is_primary boolean not null default false,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index school_domains_school_idx on public.school_domains (school_id);

create trigger school_domains_set_updated_at
  before update on public.school_domains
  for each row execute function public.set_updated_at();

create table public.platform_admins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger platform_admins_set_updated_at
  before update on public.platform_admins
  for each row execute function public.set_updated_at();

create table public.school_subscriptions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  plan_id uuid not null references public.plans(id),
  status text not null default 'active'
    check (status in ('trialing','active','past_due','cancelled')),
  current_period_start timestamptz not null default now(),
  current_period_end timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index school_subscriptions_school_idx on public.school_subscriptions (school_id);

create trigger school_subscriptions_set_updated_at
  before update on public.school_subscriptions
  for each row execute function public.set_updated_at();

create table public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('paystack','termii','resend')),
  provider_event_id text not null unique,
  school_id uuid references public.schools(id) on delete set null,
  event_type text not null,
  payload jsonb not null,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index webhook_events_school_idx on public.webhook_events (school_id, created_at desc);

create trigger webhook_events_set_updated_at
  before update on public.webhook_events
  for each row execute function public.set_updated_at();

-- ============================================================================
-- TENANT TABLES (All carry school_id uuid not null)
-- ============================================================================

create table public.school_settings (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null unique references public.schools(id) on delete cascade,
  logo_path text,
  colors jsonb not null default '{"primary":"#C89B3C","primaryLight":"#E7C873","surfaceDark":"#0D1017","surfaceLight":"#FAF7F0","accent":"#194D3D"}'::jsonb,
  tagline text not null default '',
  motto text not null default '',
  vision text not null default '',
  mission text not null default '',
  campus_address text not null default '',
  same_campus_note text not null default '',
  contact_email text not null default '',
  leadership_email text not null default '',
  phone_primary text not null default '',
  whatsapp_number text not null default '',
  social_links jsonb not null default '{}'::jsonb,
  school_code text not null default '',
  paystack_subaccount_code text not null default '',
  bank_payment_instructions text not null default '',
  privacy_notice text not null default 'We process applicant and parent data solely for school admissions and communication in compliance with the Nigeria Data Protection Act (NDPA).',
  feature_flags jsonb not null default '{"paystack_enabled":true,"monnify_enabled":true,"admissions_open":true,"portal_enabled":true}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index school_settings_school_idx on public.school_settings (school_id);

create trigger school_settings_set_updated_at
  before update on public.school_settings
  for each row execute function public.set_updated_at();

create table public.school_members (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','editor','viewer')),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, user_id)
);

create index school_members_school_user_idx
  on public.school_members (school_id, user_id)
  where deleted_at is null;

create trigger school_members_set_updated_at
  before update on public.school_members
  for each row execute function public.set_updated_at();

-- Prevent removing or demoting the last active owner of a school
create or replace function public.prevent_removing_last_owner()
returns trigger
language plpgsql
as $$
declare
  remaining_owners integer;
begin
  if (tg_op = 'DELETE' and old.role = 'owner' and old.deleted_at is null)
     or (tg_op = 'UPDATE' and old.role = 'owner' and old.deleted_at is null
         and (new.role <> 'owner' or new.deleted_at is not null)) then
    select count(*) into remaining_owners
    from public.school_members
    where school_id = old.school_id
      and role = 'owner'
      and deleted_at is null
      and id <> old.id;

    if remaining_owners = 0 then
      raise exception 'Cannot remove or demote the last active owner of a school';
    end if;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger school_members_last_owner_guard
  before update or delete on public.school_members
  for each row execute function public.prevent_removing_last_owner();

create table public.leadership_profiles (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 120),
  title text not null check (char_length(title) between 2 and 120),
  bio text not null default '',
  photo_path text,
  email text not null default '',
  sort_order integer not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index leadership_profiles_school_sort_idx
  on public.leadership_profiles (school_id, sort_order)
  where deleted_at is null;

create trigger leadership_profiles_set_updated_at
  before update on public.leadership_profiles
  for each row execute function public.set_updated_at();

create table public.programs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9-]+$'),
  title text not null check (char_length(title) between 2 and 120),
  age_or_grade_range text not null default '',
  summary text not null default '',
  curriculum_highlights jsonb not null default '[]'::jsonb,
  class_levels jsonb not null default '[]'::jsonb,
  sort_order integer not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, slug)
);

create index programs_school_sort_idx
  on public.programs (school_id, sort_order)
  where deleted_at is null;

create trigger programs_set_updated_at
  before update on public.programs
  for each row execute function public.set_updated_at();

create table public.pages (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9-]+$'),
  title text not null check (char_length(title) between 2 and 160),
  body text not null default '',
  status text not null default 'published'
    check (status in ('draft','published','archived')),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, slug)
);

create index pages_school_slug_idx
  on public.pages (school_id, slug, status)
  where deleted_at is null;

create trigger pages_set_updated_at
  before update on public.pages
  for each row execute function public.set_updated_at();

create table public.notices (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 200),
  body text not null,
  category text not null default 'general',
  status text not null default 'draft'
    check (status in ('draft','published','archived')),
  pinned boolean not null default false,
  event_date date,
  published_at timestamptz,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index notices_school_status_published_idx
  on public.notices (school_id, status, pinned desc, published_at desc)
  where deleted_at is null;

create trigger notices_set_updated_at
  before update on public.notices
  for each row execute function public.set_updated_at();

create table public.gallery_albums (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 140),
  slug text not null check (slug ~ '^[a-z0-9-]+$'),
  description text not null default '',
  status text not null default 'published'
    check (status in ('draft','published','archived')),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, slug)
);

create index gallery_albums_school_status_idx
  on public.gallery_albums (school_id, status, created_at desc)
  where deleted_at is null;

create trigger gallery_albums_set_updated_at
  before update on public.gallery_albums
  for each row execute function public.set_updated_at();

create table public.gallery_images (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  album_id uuid references public.gallery_albums(id) on delete set null,
  title text not null check (char_length(title) between 2 and 160),
  caption text not null default '',
  category text not null default 'Events',
  media_type text not null default 'image' check (media_type in ('image','video')),
  storage_path text,
  external_url text,
  is_featured boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index gallery_images_school_featured_idx
  on public.gallery_images (school_id, is_featured desc, created_at desc)
  where deleted_at is null;

create trigger gallery_images_set_updated_at
  before update on public.gallery_images
  for each row execute function public.set_updated_at();

create table public.admission_sessions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null check (char_length(name) between 3 and 140),
  starts_on date,
  is_open boolean not null default false,
  application_fee_kobo bigint not null default 0 check (application_fee_kobo >= 0),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index admission_sessions_school_open_idx
  on public.admission_sessions (school_id, is_open, created_at desc)
  where deleted_at is null;

create trigger admission_sessions_set_updated_at
  before update on public.admission_sessions
  for each row execute function public.set_updated_at();

create table public.admission_applications (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  session_id uuid not null references public.admission_sessions(id) on delete restrict,
  application_number text not null check (char_length(application_number) between 6 and 40),
  student_first_name text not null check (char_length(student_first_name) between 1 and 100),
  student_last_name text not null check (char_length(student_last_name) between 1 and 100),
  student_other_name text not null default '',
  date_of_birth date not null,
  gender text not null check (gender in ('Female','Male')),
  section text not null check (char_length(section) between 2 and 100),
  class_applying text not null check (char_length(class_applying) between 2 and 80),
  previous_school text not null default '',
  parent_name text not null check (char_length(parent_name) between 2 and 120),
  parent_relationship text not null default 'Parent / Guardian',
  parent_phone text not null check (parent_phone ~ '^\+[1-9][0-9]{7,14}$'),
  parent_email text not null check (char_length(parent_email) between 5 and 160),
  home_address text not null check (char_length(home_address) between 4 and 300),
  medical_notes text not null default '',
  consent_accepted boolean not null default false check (consent_accepted = true),
  consent_at timestamptz not null default now(),
  status text not null default 'pending'
    check (status in ('pending','under_review','interview_scheduled','admitted','waitlisted','declined')),
  staff_notes text not null default '',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, application_number)
);

create index admission_applications_school_status_idx
  on public.admission_applications (school_id, status, created_at desc)
  where deleted_at is null;

create trigger admission_applications_set_updated_at
  before update on public.admission_applications
  for each row execute function public.set_updated_at();

create table public.application_documents (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  application_id uuid not null references public.admission_applications(id) on delete cascade,
  file_name text not null check (char_length(file_name) between 1 and 200),
  mime_type text not null check (mime_type in ('application/pdf','image/jpeg','image/png')),
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 5242880),
  storage_path text not null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index application_documents_school_app_idx
  on public.application_documents (school_id, application_id)
  where deleted_at is null;

create trigger application_documents_set_updated_at
  before update on public.application_documents
  for each row execute function public.set_updated_at();

create table public.fee_items (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  section text not null check (char_length(section) between 2 and 100),
  class_group text not null check (char_length(class_group) between 2 and 120),
  title text not null check (char_length(title) between 2 and 140),
  amount_kobo bigint not null check (amount_kobo > 0),
  levy_kobo bigint not null default 0 check (levy_kobo >= 0),
  notes text not null default '',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index fee_items_school_active_idx
  on public.fee_items (school_id, is_active, sort_order)
  where deleted_at is null;

create trigger fee_items_set_updated_at
  before update on public.fee_items
  for each row execute function public.set_updated_at();

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  fee_item_id uuid not null references public.fee_items(id) on delete restrict,
  reference text not null unique check (char_length(reference) between 8 and 100),
  payer_name text not null check (char_length(payer_name) between 2 and 120),
  payer_email text not null check (char_length(payer_email) between 5 and 160),
  payer_phone text not null check (payer_phone ~ '^\+[1-9][0-9]{7,14}$'),
  student_name text not null check (char_length(student_name) between 2 and 140),
  student_class text not null check (char_length(student_class) between 2 and 80),
  expected_amount_kobo bigint not null check (expected_amount_kobo > 0),
  paid_amount_kobo bigint check (paid_amount_kobo is null or paid_amount_kobo >= 0),
  channel text,
  status text not null default 'pending'
    check (status in ('pending','paid','failed','needs_review')),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index payments_school_status_created_idx
  on public.payments (school_id, status, created_at desc);

create trigger payments_set_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();

create table public.payment_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  payment_id uuid not null references public.payments(id) on delete cascade,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index payment_events_school_payment_idx
  on public.payment_events (school_id, payment_id, created_at desc);

create trigger payment_events_set_updated_at
  before update on public.payment_events
  for each row execute function public.set_updated_at();

create table public.notifications_outbox (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  channel text not null check (channel in ('email','sms')),
  recipient text not null check (char_length(recipient) between 3 and 180),
  template text not null check (char_length(template) between 2 and 80),
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending'
    check (status in ('pending','sent','failed','dead_letter')),
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  idempotency_key text not null unique,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index notifications_outbox_school_status_next_idx
  on public.notifications_outbox (school_id, status, next_attempt_at);

create trigger notifications_outbox_set_updated_at
  before update on public.notifications_outbox
  for each row execute function public.set_updated_at();

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null check (char_length(action) between 2 and 100),
  target_table text not null default '',
  target_id text not null default '',
  ip_address text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index audit_logs_school_created_idx
  on public.audit_logs (school_id, created_at desc);

create trigger audit_logs_set_updated_at
  before update on public.audit_logs
  for each row execute function public.set_updated_at();

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 120),
  email text not null check (char_length(email) between 5 and 160),
  phone text not null default '',
  subject text not null check (char_length(subject) between 2 and 160),
  message text not null check (char_length(message) between 3 and 2500),
  status text not null default 'unread' check (status in ('unread','resolved')),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index contact_messages_school_status_idx
  on public.contact_messages (school_id, status, created_at desc)
  where deleted_at is null;

create trigger contact_messages_set_updated_at
  before update on public.contact_messages
  for each row execute function public.set_updated_at();


-- >>> supabase/migrations/20261217000002_rls_and_storage.sql
-- Migration: 20261217000002_rls_and_storage.sql
-- Rollback note: Drop storage buckets/policies, drop RLS policies, disable RLS, and drop helper functions.

-- ============================================================================
-- HELPER FUNCTIONS
-- ============================================================================

create or replace function public.is_super_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.platform_admins p
    where p.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_school_role(target_school uuid, allowed text[])
returns boolean
language sql stable security definer
set search_path = public
as $$
  select public.is_super_admin() or exists (
    select 1
    from public.school_members m
    join public.schools s on s.id = m.school_id
    where m.school_id = target_school
      and m.user_id = (select auth.uid())
      and m.role = any (allowed)
      and m.deleted_at is null
      and s.status in ('trial', 'active')
  );
$$;

-- ============================================================================
-- ENABLE RLS ON ALL TABLES
-- ============================================================================

alter table public.plans enable row level security;
alter table public.schools enable row level security;
alter table public.school_domains enable row level security;
alter table public.platform_admins enable row level security;
alter table public.school_subscriptions enable row level security;
alter table public.webhook_events enable row level security;

alter table public.school_settings enable row level security;
alter table public.school_members enable row level security;
alter table public.leadership_profiles enable row level security;
alter table public.programs enable row level security;
alter table public.pages enable row level security;
alter table public.notices enable row level security;
alter table public.gallery_albums enable row level security;
alter table public.gallery_images enable row level security;
alter table public.admission_sessions enable row level security;
alter table public.admission_applications enable row level security;
alter table public.application_documents enable row level security;
alter table public.fee_items enable row level security;
alter table public.payments enable row level security;
alter table public.payment_events enable row level security;
alter table public.notifications_outbox enable row level security;
alter table public.audit_logs enable row level security;
alter table public.contact_messages enable row level security;

-- ============================================================================
-- PLATFORM POLICIES
-- ============================================================================

-- Plans are public catalog metadata
create policy plans_public_read on public.plans
  for select to anon, authenticated
  using (true);

create policy plans_super_admin_write on public.plans
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- Active/trial schools and verified domains can be resolved publicly
create policy schools_public_read on public.schools
  for select to anon, authenticated
  using (status in ('trial','active') or public.is_super_admin() or public.has_school_role(id, array['owner','editor','viewer']));

create policy schools_super_admin_write on public.schools
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

create policy school_domains_public_read on public.school_domains
  for select to anon, authenticated
  using (verified_at is not null or public.is_super_admin() or public.has_school_role(school_id, array['owner']));

create policy school_domains_super_admin_write on public.school_domains
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

create policy platform_admins_read on public.platform_admins
  for select to authenticated
  using (public.is_super_admin());

create policy platform_admins_write on public.platform_admins
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

create policy school_subscriptions_read on public.school_subscriptions
  for select to authenticated
  using (public.has_school_role(school_id, array['owner']));

create policy school_subscriptions_super_admin_write on public.school_subscriptions
  for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

create policy webhook_events_super_admin_read on public.webhook_events
  for select to authenticated
  using (public.is_super_admin());

-- ============================================================================
-- TENANT POLICIES
-- ============================================================================

-- school_settings: public read for active schools, owner/editor write
create policy school_settings_public_read on public.school_settings
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.schools s
      where s.id = school_id and s.status in ('trial','active')
    )
    or public.has_school_role(school_id, array['owner','editor','viewer'])
  );

create policy school_settings_staff_write on public.school_settings
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

-- school_members: members read own school, only owners & super-admins manage
create policy school_members_read on public.school_members
  for select to authenticated
  using (
    deleted_at is null and (
      user_id = (select auth.uid())
      or public.has_school_role(school_id, array['owner','editor','viewer'])
    )
  );

create policy school_members_owner_write on public.school_members
  for all to authenticated
  using (public.has_school_role(school_id, array['owner']))
  with check (public.has_school_role(school_id, array['owner']));

-- leadership_profiles, programs, pages: public read, staff write
create policy leadership_public_read on public.leadership_profiles
  for select to anon, authenticated
  using (deleted_at is null);

create policy leadership_staff_write on public.leadership_profiles
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

create policy programs_public_read on public.programs
  for select to anon, authenticated
  using (deleted_at is null);

create policy programs_staff_write on public.programs
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

create policy pages_public_read on public.pages
  for select to anon, authenticated
  using ((status = 'published' and deleted_at is null) or public.has_school_role(school_id, array['owner','editor','viewer']));

create policy pages_staff_write on public.pages
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

-- notices: published public read, staff full access for their school
create policy notices_public_read on public.notices
  for select to anon, authenticated
  using ((status = 'published' and deleted_at is null) or public.has_school_role(school_id, array['owner','editor','viewer']));

create policy notices_staff_write on public.notices
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

-- gallery_albums & gallery_images
create policy gallery_albums_public_read on public.gallery_albums
  for select to anon, authenticated
  using ((status = 'published' and deleted_at is null) or public.has_school_role(school_id, array['owner','editor','viewer']));

create policy gallery_albums_staff_write on public.gallery_albums
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

create policy gallery_images_public_read on public.gallery_images
  for select to anon, authenticated
  using (deleted_at is null);

create policy gallery_images_staff_write on public.gallery_images
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

-- admission_sessions: public read non-deleted, staff write
create policy admission_sessions_public_read on public.admission_sessions
  for select to anon, authenticated
  using (deleted_at is null);

create policy admission_sessions_staff_write on public.admission_sessions
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

-- admission_applications & application_documents: NO public read; inserts via server route
create policy admission_applications_staff_read on public.admission_applications
  for select to authenticated
  using (deleted_at is null and public.has_school_role(school_id, array['owner','editor','viewer']));

create policy admission_applications_staff_update on public.admission_applications
  for update to authenticated
  using (deleted_at is null and public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

create policy application_documents_staff_read on public.application_documents
  for select to authenticated
  using (deleted_at is null and public.has_school_role(school_id, array['owner','editor','viewer']));

-- fee_items: public read active items, staff write
create policy fee_items_public_read on public.fee_items
  for select to anon, authenticated
  using ((is_active = true and deleted_at is null) or public.has_school_role(school_id, array['owner','editor','viewer']));

create policy fee_items_staff_write on public.fee_items
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

-- payments & payment_events: staff read-only; writes only via service-role webhook/server
create policy payments_staff_read on public.payments
  for select to authenticated
  using (public.has_school_role(school_id, array['owner','editor','viewer']));

create policy payment_events_staff_read on public.payment_events
  for select to authenticated
  using (public.has_school_role(school_id, array['owner','editor','viewer']));

-- notifications_outbox: owner read only; writes via server/service-role
create policy outbox_owner_read on public.notifications_outbox
  for select to authenticated
  using (public.has_school_role(school_id, array['owner']));

-- audit_logs: append-only via server; owner & super-admin read only
create policy audit_logs_owner_read on public.audit_logs
  for select to authenticated
  using (public.has_school_role(school_id, array['owner']));

-- contact_messages: staff read/update for their school; inserts via server route
create policy contact_messages_staff_read on public.contact_messages
  for select to authenticated
  using (deleted_at is null and public.has_school_role(school_id, array['owner','editor','viewer']));

create policy contact_messages_staff_update on public.contact_messages
  for update to authenticated
  using (deleted_at is null and public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

-- ============================================================================
-- SUPABASE STORAGE BUCKETS & POLICIES
-- ============================================================================

insert into storage.buckets (id, name, public)
values ('school-public', 'school-public', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('school-private', 'school-private', false)
on conflict (id) do nothing;

-- Public bucket: anyone can view, only staff of {school_id}/... can upload/delete
create policy school_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'school-public');

create policy school_public_staff_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'school-public'
    and public.has_school_role((storage.foldername(name))[1]::uuid, array['owner','editor'])
  );

create policy school_public_staff_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'school-public'
    and public.has_school_role((storage.foldername(name))[1]::uuid, array['owner','editor'])
  );

-- Private bucket: only staff of {school_id}/... can read (signed URLs generated server-side)
create policy school_private_staff_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'school-private'
    and public.has_school_role((storage.foldername(name))[1]::uuid, array['owner','editor','viewer'])
  );

create policy school_private_staff_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'school-private'
    and public.has_school_role((storage.foldername(name))[1]::uuid, array['owner','editor'])
  );


-- >>> supabase/migrations/20261220000001_portal_and_bursary.sql
-- Migration: 20261220000001_portal_and_bursary.sql
-- Rollback note: Drop triggers, RPCs, new tables/columns in reverse dependency order, and restore original role/provider check constraints.

-- ============================================================================
-- 1. EXPAND EXISTING PLATFORM / SCHOOL SETTINGS / ROLE CONSTRAINTS
-- ============================================================================

-- Allow 'bursar' role alongside owner, editor, viewer
alter table public.school_members
  drop constraint if exists school_members_role_check;
alter table public.school_members
  add constraint school_members_role_check
  check (role in ('owner','bursar','editor','viewer'));

-- Allow 'monnify' in webhook_events provider check
alter table public.webhook_events
  drop constraint if exists webhook_events_provider_check;
alter table public.webhook_events
  add constraint webhook_events_provider_check
  check (provider in ('paystack','monnify','termii','resend'));

-- Expand school_settings with Control Panel, Logo/Stamp/Signature, Bank Setup, Grading & Other Settings
alter table public.school_settings
  add column if not exists stamp_path text,
  add column if not exists principal_signature_path text,
  add column if not exists bank_account_number text not null default '',
  add column if not exists bank_name text not null default '',
  add column if not exists monnify_subaccount_code text not null default '',
  add column if not exists ca1_max integer not null default 20 check (ca1_max between 0 and 100),
  add column if not exists ca2_max integer not null default 20 check (ca2_max between 0 and 100),
  add column if not exists exam_max integer not null default 60 check (exam_max between 0 and 100),
  add column if not exists use_result_pins boolean not null default false,
  add column if not exists ai_token_balance integer not null default 5000 check (ai_token_balance >= 0),
  add column if not exists portal_toggles jsonb not null default '{
    "limit_archives_to_admins": false,
    "limit_timeline_to_admins": false,
    "only_admins_student_chart": false,
    "show_first_name_first": false,
    "restrict_cbt_to_creator": false,
    "show_student_photos_on_reports": true,
    "enable_exam_api_access": false
  }'::jsonb;

-- ============================================================================
-- 2. ACADEMIC SESSIONS, TERMS, CLASSES, ARMS, SUBJECTS, STAFF & STUDENTS
-- ============================================================================

create table public.academic_sessions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null check (char_length(name) between 4 and 80),
  starts_on date not null,
  ends_on date not null,
  is_current boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, name)
);

create index academic_sessions_school_current_idx
  on public.academic_sessions (school_id, is_current)
  where deleted_at is null;

create trigger academic_sessions_set_updated_at
  before update on public.academic_sessions
  for each row execute function public.set_updated_at();

create table public.terms (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  name text not null check (name in ('First Term','Second Term','Third Term')),
  starts_on date not null,
  ends_on date not null,
  next_term_begins_on date,
  is_current boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, session_id, name)
);

create index terms_school_current_idx
  on public.terms (school_id, session_id, is_current)
  where deleted_at is null;

create trigger terms_set_updated_at
  before update on public.terms
  for each row execute function public.set_updated_at();

create table public.school_classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  section text not null check (char_length(section) between 2 and 100),
  sort_order integer not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, name)
);

create index school_classes_school_sort_idx
  on public.school_classes (school_id, sort_order)
  where deleted_at is null;

create trigger school_classes_set_updated_at
  before update on public.school_classes
  for each row execute function public.set_updated_at();

create table public.school_class_arms (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  class_id uuid not null references public.school_classes(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, class_id, name)
);

create index school_class_arms_school_idx
  on public.school_class_arms (school_id, class_id)
  where deleted_at is null;

create trigger school_class_arms_set_updated_at
  before update on public.school_class_arms
  for each row execute function public.set_updated_at();

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 100),
  code text not null default '',
  section text not null default 'All',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, name)
);

create index subjects_school_idx
  on public.subjects (school_id, name)
  where deleted_at is null;

create trigger subjects_set_updated_at
  before update on public.subjects
  for each row execute function public.set_updated_at();

create table public.staff_profiles (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  full_name text not null check (char_length(full_name) between 2 and 120),
  role_title text not null default 'Teacher',
  phone text not null default '',
  assigned_classes jsonb not null default '[]'::jsonb,
  permissions jsonb not null default '{"can_process_results":true,"can_create_cbt":true,"can_mark_attendance":true,"can_post_timeline":false}'::jsonb,
  performance_rating integer not null default 100 check (performance_rating between 0 and 100),
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index staff_profiles_school_idx
  on public.staff_profiles (school_id, is_active)
  where deleted_at is null;

create trigger staff_profiles_set_updated_at
  before update on public.staff_profiles
  for each row execute function public.set_updated_at();

create table public.students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  admission_number text not null check (char_length(admission_number) between 3 and 50),
  first_name text not null check (char_length(first_name) between 1 and 100),
  last_name text not null check (char_length(last_name) between 1 and 100),
  other_name text not null default '',
  gender text not null check (gender in ('Female','Male')),
  section text not null check (char_length(section) between 2 and 100),
  class_name text not null check (char_length(class_name) between 2 and 60),
  arm_name text not null default 'A',
  photo_path text,
  guardian_name text not null default '',
  guardian_phone text not null default '' check (guardian_phone = '' or guardian_phone ~ '^\+[1-9][0-9]{7,14}$'),
  guardian_email text not null default '',
  qr_token text not null,
  attendance_restricted boolean not null default false,
  external_student_ref text not null default '',
  status text not null default 'active' check (status in ('active','graduated','withdrawn')),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, admission_number),
  unique (school_id, qr_token)
);

create index students_school_class_idx
  on public.students (school_id, class_name, last_name)
  where deleted_at is null;

create trigger students_set_updated_at
  before update on public.students
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 3. PROCESS RESULTS, AUTO COMMENTS & REPORT ACCESS PINS
-- ============================================================================

create table public.result_auto_comments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  min_score integer not null check (min_score between 0 and 100),
  max_score integer not null check (max_score between 0 and 100 and max_score >= min_score),
  next_term_bill_note text not null default '',
  class_teacher_comment text not null default '',
  principal_comment text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, min_score, max_score)
);

create index result_auto_comments_school_idx on public.result_auto_comments (school_id, min_score);

create trigger result_auto_comments_set_updated_at
  before update on public.result_auto_comments
  for each row execute function public.set_updated_at();

create table public.student_scores (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  term_id uuid not null references public.terms(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  ca1_score integer not null default 0 check (ca1_score between 0 and 100),
  ca2_score integer not null default 0 check (ca2_score between 0 and 100),
  exam_score integer not null default 0 check (exam_score between 0 and 100),
  total_score integer generated always as (ca1_score + ca2_score + exam_score) stored,
  grade text not null default 'A',
  remark text not null default '',
  teacher_comment text not null default '',
  principal_comment text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, student_id, term_id, subject_id)
);

create index student_scores_school_term_student_idx
  on public.student_scores (school_id, term_id, student_id);

create trigger student_scores_set_updated_at
  before update on public.student_scores
  for each row execute function public.set_updated_at();

create table public.result_access_pins (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  term_id uuid not null references public.terms(id) on delete cascade,
  pin_code text not null check (char_length(pin_code) between 6 and 24),
  student_id uuid references public.students(id) on delete set null,
  usage_count integer not null default 0 check (usage_count >= 0),
  max_uses integer not null default 5 check (max_uses > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, pin_code)
);

create index result_access_pins_school_term_idx
  on public.result_access_pins (school_id, term_id, is_active);

create trigger result_access_pins_set_updated_at
  before update on public.result_access_pins
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 4. CBT, ASSIGNMENTS & E-LEARNING PORTAL
-- ============================================================================

create table public.cbt_assessments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 180),
  kind text not null default 'cbt' check (kind in ('cbt','assignment')),
  class_name text not null check (char_length(class_name) between 2 and 60),
  subject_name text not null check (char_length(subject_name) between 2 and 100),
  duration_minutes integer not null default 30 check (duration_minutes between 5 and 240),
  status text not null default 'published' check (status in ('draft','published','closed')),
  restrict_to_creator boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index cbt_assessments_school_class_idx
  on public.cbt_assessments (school_id, class_name, status)
  where deleted_at is null;

create trigger cbt_assessments_set_updated_at
  before update on public.cbt_assessments
  for each row execute function public.set_updated_at();

create table public.cbt_questions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  assessment_id uuid not null references public.cbt_assessments(id) on delete cascade,
  prompt text not null check (char_length(prompt) between 3 and 1500),
  options jsonb not null,
  correct_index integer not null check (correct_index >= 0 and correct_index <= 5),
  marks integer not null default 1 check (marks > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index cbt_questions_school_assessment_idx
  on public.cbt_questions (school_id, assessment_id, sort_order);

create trigger cbt_questions_set_updated_at
  before update on public.cbt_questions
  for each row execute function public.set_updated_at();

create table public.cbt_submissions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  assessment_id uuid not null references public.cbt_assessments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  answers jsonb not null default '[]'::jsonb,
  score integer not null default 0 check (score >= 0),
  total_marks integer not null default 0 check (total_marks >= 0),
  submitted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, assessment_id, student_id)
);

create index cbt_submissions_school_assessment_idx
  on public.cbt_submissions (school_id, assessment_id, submitted_at desc);

create trigger cbt_submissions_set_updated_at
  before update on public.cbt_submissions
  for each row execute function public.set_updated_at();

create table public.elearning_lessons (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 180),
  class_name text not null check (char_length(class_name) between 2 and 60),
  subject_name text not null check (char_length(subject_name) between 2 and 100),
  content_body text not null default '',
  video_url text not null default '',
  access_pin text not null default '',
  watch_count integer not null default 0 check (watch_count >= 0),
  status text not null default 'published' check (status in ('draft','published','archived')),
  created_by uuid references auth.users(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index elearning_lessons_school_class_idx
  on public.elearning_lessons (school_id, class_name, status)
  where deleted_at is null;

create trigger elearning_lessons_set_updated_at
  before update on public.elearning_lessons
  for each row execute function public.set_updated_at();

create table public.elearning_lesson_views (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  lesson_id uuid not null references public.elearning_lessons(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  watched_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, lesson_id, student_id)
);

create index elearning_lesson_views_school_lesson_idx
  on public.elearning_lesson_views (school_id, lesson_id);

-- ============================================================================
-- 5. ATTENDANCE, QR CLASSROOMS & SCHOOL HEALTH REPORTS
-- ============================================================================

create table public.classrooms (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  qr_code_token text not null,
  active_teacher_name text not null default '',
  active_subject text not null default '',
  last_scan_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, name),
  unique (school_id, qr_code_token)
);

create index classrooms_school_idx
  on public.classrooms (school_id)
  where deleted_at is null;

create trigger classrooms_set_updated_at
  before update on public.classrooms
  for each row execute function public.set_updated_at();

create table public.attendance_logs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  person_type text not null check (person_type in ('staff','student')),
  person_id uuid not null,
  person_name text not null check (char_length(person_name) between 2 and 140),
  class_name text not null default '',
  attendance_date date not null default current_date,
  time_in timestamptz,
  time_out timestamptz,
  status text not null default 'on_time' check (status in ('on_time','late','absent','early_leaver')),
  method text not null default 'manual' check (method in ('qr','manual','offline_sync')),
  client_uuid uuid,
  sync_status text not null default 'synced' check (sync_status in ('synced','pending_sync','conflict')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, person_type, person_id, attendance_date)
);

create unique index attendance_logs_client_uuid_idx
  on public.attendance_logs (school_id, client_uuid)
  where client_uuid is not null;

create index attendance_logs_school_date_idx
  on public.attendance_logs (school_id, person_type, attendance_date desc);

create trigger attendance_logs_set_updated_at
  before update on public.attendance_logs
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 6. BUILT-IN BURSARY & ACCOUNTING LEDGER TABLES
-- ============================================================================

create table public.fee_structures (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  term_id uuid not null references public.terms(id) on delete cascade,
  section text not null check (char_length(section) between 2 and 100),
  class_name text not null check (char_length(class_name) between 2 and 60),
  title text not null check (char_length(title) between 2 and 140),
  tuition_kobo bigint not null check (tuition_kobo >= 0),
  levy_kobo bigint not null default 0 check (levy_kobo >= 0),
  total_kobo bigint generated always as (tuition_kobo + levy_kobo) stored,
  line_items jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, term_id, class_name, title)
);

create index fee_structures_school_term_idx
  on public.fee_structures (school_id, term_id, class_name)
  where deleted_at is null;

create trigger fee_structures_set_updated_at
  before update on public.fee_structures
  for each row execute function public.set_updated_at();

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete restrict,
  term_id uuid not null references public.terms(id) on delete restrict,
  fee_structure_id uuid references public.fee_structures(id) on delete set null,
  invoice_number text not null check (char_length(invoice_number) between 6 and 50),
  total_amount_kobo bigint not null check (total_amount_kobo > 0),
  discount_kobo bigint not null default 0 check (discount_kobo >= 0),
  amount_paid_kobo bigint not null default 0 check (amount_paid_kobo >= 0),
  balance_kobo bigint generated always as (greatest(total_amount_kobo - discount_kobo - amount_paid_kobo, 0)) stored,
  status text not null default 'issued'
    check (status in ('draft','issued','partially_paid','paid','void')),
  due_date date,
  issued_at timestamptz not null default now(),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, invoice_number)
);

create index invoices_school_term_status_idx
  on public.invoices (school_id, term_id, status, created_at desc)
  where deleted_at is null;

create trigger invoices_set_updated_at
  before update on public.invoices
  for each row execute function public.set_updated_at();

-- Expand existing payments table to link invoices, students, receipts & offline client_uuid
alter table public.payments
  add column if not exists invoice_id uuid references public.invoices(id) on delete set null,
  add column if not exists student_id uuid references public.students(id) on delete set null,
  add column if not exists payment_method text not null default 'paystack'
    check (payment_method in ('paystack','monnify','cash','bank_transfer','pos')),
  add column if not exists receipt_number text,
  add column if not exists client_uuid uuid,
  add column if not exists sync_status text not null default 'synced'
    check (sync_status in ('synced','pending_sync','conflict')),
  add column if not exists recorded_by uuid references auth.users(id) on delete set null;

create unique index if not exists payments_school_client_uuid_idx
  on public.payments (school_id, client_uuid)
  where client_uuid is not null;

create unique index if not exists payments_school_receipt_idx
  on public.payments (school_id, receipt_number)
  where receipt_number is not null;

create index if not exists payments_school_invoice_idx
  on public.payments (school_id, invoice_id, status, created_at desc);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  term_id uuid references public.terms(id) on delete set null,
  category text not null check (category in ('Salaries','Utilities','Maintenance','Supplies','Transport','Other')),
  vendor_name text not null default '',
  description text not null check (char_length(description) between 2 and 500),
  amount_kobo bigint not null check (amount_kobo > 0),
  payment_method text not null default 'cash' check (payment_method in ('cash','bank_transfer','pos')),
  expense_date date not null default current_date,
  requisition_id uuid,
  client_uuid uuid,
  sync_status text not null default 'synced' check (sync_status in ('synced','pending_sync','conflict')),
  recorded_by uuid references auth.users(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index expenses_school_client_uuid_idx
  on public.expenses (school_id, client_uuid)
  where client_uuid is not null;

create index expenses_school_term_date_idx
  on public.expenses (school_id, term_id, expense_date desc)
  where deleted_at is null;

create trigger expenses_set_updated_at
  before update on public.expenses
  for each row execute function public.set_updated_at();

create table public.requisitions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  term_id uuid references public.terms(id) on delete set null,
  requisition_number text not null check (char_length(requisition_number) between 4 and 40),
  requested_by uuid references auth.users(id) on delete set null,
  department text not null check (char_length(department) between 2 and 80),
  purpose text not null check (char_length(purpose) between 3 and 500),
  items jsonb not null default '[]'::jsonb,
  total_amount_kobo bigint not null check (total_amount_kobo > 0),
  status text not null default 'submitted' check (status in ('draft','submitted','approved','rejected','disbursed')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  expense_id uuid references public.expenses(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, requisition_number)
);

create index requisitions_school_status_idx
  on public.requisitions (school_id, status, created_at desc)
  where deleted_at is null;

create trigger requisitions_set_updated_at
  before update on public.requisitions
  for each row execute function public.set_updated_at();

create table public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  sku text not null check (char_length(sku) between 2 and 50),
  name text not null check (char_length(name) between 2 and 140),
  category text not null check (category in ('Uniforms','Books','Stationery','Lab','Other')),
  unit_cost_kobo bigint not null default 0 check (unit_cost_kobo >= 0),
  selling_price_kobo bigint not null default 0 check (selling_price_kobo >= 0),
  quantity_on_hand integer not null default 0 check (quantity_on_hand >= 0),
  reorder_level integer not null default 10 check (reorder_level >= 0),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, sku)
);

create index inventory_items_school_cat_idx
  on public.inventory_items (school_id, category, quantity_on_hand)
  where deleted_at is null;

create trigger inventory_items_set_updated_at
  before update on public.inventory_items
  for each row execute function public.set_updated_at();

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  item_id uuid not null references public.inventory_items(id) on delete cascade,
  movement_type text not null check (movement_type in ('restock','issue','sale','adjustment')),
  quantity_delta integer not null,
  reference_id text not null default '',
  actor_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index inventory_movements_school_item_idx
  on public.inventory_movements (school_id, item_id, created_at desc);

create table public.ai_generations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  kind text not null check (kind in ('lesson_note','cbt_questions','cbt_from_note')),
  subject_name text not null default '',
  class_name text not null default '',
  topic text not null check (char_length(topic) between 2 and 300),
  output_json jsonb not null default '{}'::jsonb,
  tokens_used integer not null default 1 check (tokens_used >= 0),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index ai_generations_school_idx on public.ai_generations (school_id, created_at desc);

-- ============================================================================
-- 7. ATOMIC LEDGER RPC FUNCTIONS
-- ============================================================================

create or replace function public.apply_payment_to_invoice(
  p_school_id uuid,
  p_payment_id uuid
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invoice_id uuid;
  v_receipt text;
  v_paid_sum bigint;
  v_total bigint;
  v_discount bigint;
  v_next_status text;
begin
  select invoice_id, receipt_number
  into v_invoice_id, v_receipt
  from public.payments
  where id = p_payment_id and school_id = p_school_id
  for update;

  if not found then
    raise exception 'Payment not found for school';
  end if;

  if v_receipt is null or v_receipt = '' then
    v_receipt := 'RCP-' || to_char(now() at time zone 'Africa/Lagos', 'YYYYMMDD') || '-' || upper(substr(replace(p_payment_id::text, '-', ''), 1, 6));
    update public.payments
    set receipt_number = v_receipt
    where id = p_payment_id and school_id = p_school_id;
  end if;

  if v_invoice_id is not null then
    select total_amount_kobo, discount_kobo
    into v_total, v_discount
    from public.invoices
    where id = v_invoice_id and school_id = p_school_id
    for update;

    select coalesce(sum(coalesce(paid_amount_kobo, expected_amount_kobo)), 0)
    into v_paid_sum
    from public.payments
    where school_id = p_school_id
      and invoice_id = v_invoice_id
      and status = 'paid';

    if v_paid_sum >= greatest(v_total - v_discount, 0) then
      v_next_status := 'paid';
    elsif v_paid_sum > 0 then
      v_next_status := 'partially_paid';
    else
      v_next_status := 'issued';
    end if;

    update public.invoices
    set amount_paid_kobo = v_paid_sum,
        status = v_next_status
    where id = v_invoice_id and school_id = p_school_id;
  end if;

  return v_receipt;
end;
$$;

-- ============================================================================
-- 8. ROW LEVEL SECURITY ON ALL NEW TENANT TABLES
-- ============================================================================

alter table public.academic_sessions enable row level security;
alter table public.terms enable row level security;
alter table public.school_classes enable row level security;
alter table public.school_class_arms enable row level security;
alter table public.subjects enable row level security;
alter table public.staff_profiles enable row level security;
alter table public.students enable row level security;
alter table public.result_auto_comments enable row level security;
alter table public.student_scores enable row level security;
alter table public.result_access_pins enable row level security;
alter table public.cbt_assessments enable row level security;
alter table public.cbt_questions enable row level security;
alter table public.cbt_submissions enable row level security;
alter table public.elearning_lessons enable row level security;
alter table public.elearning_lesson_views enable row level security;
alter table public.classrooms enable row level security;
alter table public.attendance_logs enable row level security;
alter table public.fee_structures enable row level security;
alter table public.invoices enable row level security;
alter table public.expenses enable row level security;
alter table public.requisitions enable row level security;
alter table public.inventory_items enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.ai_generations enable row level security;

-- Helper policies: Staff read & write scoped strictly by school_id
create policy academic_sessions_staff_read on public.academic_sessions
  for select to authenticated
  using (deleted_at is null and public.has_school_role(school_id, array['owner','bursar','editor','viewer']));
create policy academic_sessions_staff_write on public.academic_sessions
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','bursar','editor']))
  with check (public.has_school_role(school_id, array['owner','bursar','editor']));

create policy terms_staff_read on public.terms
  for select to authenticated
  using (deleted_at is null and public.has_school_role(school_id, array['owner','bursar','editor','viewer']));
create policy terms_staff_write on public.terms
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','bursar','editor']))
  with check (public.has_school_role(school_id, array['owner','bursar','editor']));

create policy school_classes_public_read on public.school_classes
  for select to anon, authenticated
  using (deleted_at is null);
create policy school_classes_staff_write on public.school_classes
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

create policy school_class_arms_staff_read on public.school_class_arms
  for select to authenticated
  using (deleted_at is null and public.has_school_role(school_id, array['owner','bursar','editor','viewer']));
create policy school_class_arms_staff_write on public.school_class_arms
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

create policy subjects_staff_read on public.subjects
  for select to authenticated
  using (deleted_at is null and public.has_school_role(school_id, array['owner','bursar','editor','viewer']));
create policy subjects_staff_write on public.subjects
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

create policy staff_profiles_staff_read on public.staff_profiles
  for select to authenticated
  using (deleted_at is null and public.has_school_role(school_id, array['owner','bursar','editor','viewer']));
create policy staff_profiles_owner_write on public.staff_profiles
  for all to authenticated
  using (public.has_school_role(school_id, array['owner']))
  with check (public.has_school_role(school_id, array['owner']));

create policy students_staff_read on public.students
  for select to authenticated
  using (deleted_at is null and public.has_school_role(school_id, array['owner','bursar','editor','viewer']));
create policy students_staff_write on public.students
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','bursar','editor']))
  with check (public.has_school_role(school_id, array['owner','bursar','editor']));

create policy result_auto_comments_staff_read on public.result_auto_comments
  for select to authenticated
  using (public.has_school_role(school_id, array['owner','editor','viewer']));
create policy result_auto_comments_staff_write on public.result_auto_comments
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

create policy student_scores_staff_read on public.student_scores
  for select to authenticated
  using (public.has_school_role(school_id, array['owner','editor','viewer']));
create policy student_scores_staff_write on public.student_scores
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

create policy result_access_pins_staff_read on public.result_access_pins
  for select to authenticated
  using (public.has_school_role(school_id, array['owner','bursar','editor']));
create policy result_access_pins_staff_write on public.result_access_pins
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','bursar']))
  with check (public.has_school_role(school_id, array['owner','bursar']));

create policy cbt_assessments_staff_read on public.cbt_assessments
  for select to authenticated
  using (deleted_at is null and public.has_school_role(school_id, array['owner','editor','viewer']));
create policy cbt_assessments_staff_write on public.cbt_assessments
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

create policy cbt_questions_staff_read on public.cbt_questions
  for select to authenticated
  using (public.has_school_role(school_id, array['owner','editor','viewer']));
create policy cbt_questions_staff_write on public.cbt_questions
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

create policy cbt_submissions_staff_read on public.cbt_submissions
  for select to authenticated
  using (public.has_school_role(school_id, array['owner','editor','viewer']));

create policy elearning_lessons_staff_read on public.elearning_lessons
  for select to authenticated
  using (deleted_at is null and public.has_school_role(school_id, array['owner','editor','viewer']));
create policy elearning_lessons_staff_write on public.elearning_lessons
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

create policy elearning_views_staff_read on public.elearning_lesson_views
  for select to authenticated
  using (public.has_school_role(school_id, array['owner','editor','viewer']));

create policy classrooms_staff_read on public.classrooms
  for select to authenticated
  using (deleted_at is null and public.has_school_role(school_id, array['owner','editor','viewer']));
create policy classrooms_staff_write on public.classrooms
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

create policy attendance_logs_staff_read on public.attendance_logs
  for select to authenticated
  using (public.has_school_role(school_id, array['owner','bursar','editor','viewer']));
create policy attendance_logs_staff_write on public.attendance_logs
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

create policy fee_structures_public_read on public.fee_structures
  for select to anon, authenticated
  using ((is_active = true and deleted_at is null) or public.has_school_role(school_id, array['owner','bursar','editor','viewer']));
create policy fee_structures_bursar_write on public.fee_structures
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','bursar']))
  with check (public.has_school_role(school_id, array['owner','bursar']));

create policy invoices_staff_read on public.invoices
  for select to authenticated
  using (deleted_at is null and public.has_school_role(school_id, array['owner','bursar','editor','viewer']));
create policy invoices_bursar_write on public.invoices
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','bursar']))
  with check (public.has_school_role(school_id, array['owner','bursar']));

create policy expenses_staff_read on public.expenses
  for select to authenticated
  using (deleted_at is null and public.has_school_role(school_id, array['owner','bursar','viewer']));
create policy expenses_bursar_write on public.expenses
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','bursar']))
  with check (public.has_school_role(school_id, array['owner','bursar']));

create policy requisitions_staff_read on public.requisitions
  for select to authenticated
  using (deleted_at is null and public.has_school_role(school_id, array['owner','bursar','editor','viewer']));
create policy requisitions_staff_insert on public.requisitions
  for insert to authenticated
  with check (public.has_school_role(school_id, array['owner','bursar','editor']));
create policy requisitions_owner_update on public.requisitions
  for update to authenticated
  using (public.has_school_role(school_id, array['owner','bursar']))
  with check (public.has_school_role(school_id, array['owner','bursar']));

create policy inventory_items_staff_read on public.inventory_items
  for select to authenticated
  using (deleted_at is null and public.has_school_role(school_id, array['owner','bursar','editor','viewer']));
create policy inventory_items_bursar_write on public.inventory_items
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','bursar']))
  with check (public.has_school_role(school_id, array['owner','bursar']));

create policy inventory_movements_staff_read on public.inventory_movements
  for select to authenticated
  using (public.has_school_role(school_id, array['owner','bursar','viewer']));
create policy inventory_movements_bursar_write on public.inventory_movements
  for insert to authenticated
  with check (public.has_school_role(school_id, array['owner','bursar']));

create policy ai_generations_staff_read on public.ai_generations
  for select to authenticated
  using (public.has_school_role(school_id, array['owner','editor']));
create policy ai_generations_staff_write on public.ai_generations
  for insert to authenticated
  with check (public.has_school_role(school_id, array['owner','editor']));

-- Allow bursar role to read/record cash, POS & transfer payments and read school_members under RLS
create policy school_members_bursar_read on public.school_members
  for select to authenticated
  using (deleted_at is null and public.has_school_role(school_id, array['bursar']));

create policy payments_bursar_read on public.payments
  for select to authenticated
  using (public.has_school_role(school_id, array['bursar']));

create policy payments_bursar_offline_insert on public.payments
  for insert to authenticated
  with check (
    public.has_school_role(school_id, array['owner','bursar'])
    and payment_method in ('cash','bank_transfer','pos')
  );

create policy payments_bursar_offline_update on public.payments
  for update to authenticated
  using (
    public.has_school_role(school_id, array['owner','bursar'])
    and payment_method in ('cash','bank_transfer','pos')
  )
  with check (
    public.has_school_role(school_id, array['owner','bursar'])
    and payment_method in ('cash','bank_transfer','pos')
  );
