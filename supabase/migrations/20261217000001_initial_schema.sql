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
