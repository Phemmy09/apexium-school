-- CRM Leads Segmentation & Tagging Migration
-- Supports both per-school tenant leads and platform-level school_owner leads (school_id IS NULL)

create table if not exists public.crm_leads (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  phone text not null default '',
  segment text not null default 'website_inquiry',
  tags text[] not null default '{}',
  stage text not null default 'new' check (stage in ('new','engaged','qualified','converted','unsubscribed')),
  source text not null default 'website',
  metadata jsonb not null default '{}'::jsonb,
  unsubscribed boolean not null default false,
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists crm_leads_scope_email_uidx
  on public.crm_leads (coalesce(school_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(email));

create index if not exists crm_leads_tags_gin_idx
  on public.crm_leads using gin (tags);

create index if not exists crm_leads_school_segment_idx
  on public.crm_leads (school_id, segment, stage);

alter table public.crm_leads enable row level security;

drop policy if exists crm_leads_school_staff_read on public.crm_leads;
create policy crm_leads_school_staff_read on public.crm_leads
  for select using (
    school_id is not null and public.has_school_role(school_id, array['owner','editor'])
  );

drop policy if exists crm_leads_school_staff_write on public.crm_leads;
create policy crm_leads_school_staff_write on public.crm_leads
  for all using (
    school_id is not null and public.has_school_role(school_id, array['owner','editor'])
  )
  with check (
    school_id is not null and public.has_school_role(school_id, array['owner','editor'])
  );

drop policy if exists crm_leads_super_admin_all on public.crm_leads;
create policy crm_leads_super_admin_all on public.crm_leads
  for all using (
    exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid())
  )
  with check (
    exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid())
  );

-- Backfill existing records cleanly & idempotently
insert into public.crm_leads (school_id, email, full_name, phone, segment, tags, stage, source, metadata)
select
  a.school_id,
  lower(trim(a.parent_email)),
  coalesce(nullif(trim(a.parent_name), ''), 'Parent'),
  coalesce(a.parent_phone, ''),
  case when a.status = 'admitted' then 'prospective_parent_admission' else 'prospective_parent_admission' end,
  array_remove(array[
    lower(regexp_replace(coalesce(a.section, ''), '[^a-zA-Z0-9]+', '-', 'g')),
    lower(regexp_replace(coalesce(a.class_applying, ''), '[^a-zA-Z0-9]+', '-', 'g')),
    case when a.status = 'admitted' then 'admitted' else 'admission-' || a.status end
  ], ''),
  case when a.status = 'admitted' then 'qualified' else 'new' end,
  'admission_form_backfill',
  jsonb_build_object('application_number', a.application_number, 'section', a.section, 'class_applying', a.class_applying)
from public.admission_applications a
where a.deleted_at is null and trim(coalesce(a.parent_email, '')) <> ''
on conflict ((coalesce(school_id, '00000000-0000-0000-0000-000000000000'::uuid)), lower(email)) do nothing;

insert into public.crm_leads (school_id, email, full_name, phone, segment, tags, stage, source, metadata)
select
  c.school_id,
  lower(trim(c.email)),
  coalesce(nullif(trim(c.full_name), ''), 'Visitor'),
  coalesce(c.phone, ''),
  'website_inquiry',
  array['contact-inquiry'],
  'new',
  'contact_form_backfill',
  jsonb_build_object('subject', c.subject)
from public.contact_messages c
where c.deleted_at is null and trim(coalesce(c.email, '')) <> ''
on conflict ((coalesce(school_id, '00000000-0000-0000-0000-000000000000'::uuid)), lower(email)) do nothing;

insert into public.crm_leads (school_id, email, full_name, phone, segment, tags, stage, source, metadata)
select
  s.school_id,
  lower(trim(s.guardian_email)),
  coalesce(nullif(trim(s.guardian_name), ''), 'Parent'),
  coalesce(s.guardian_phone, ''),
  'enrolled_parent',
  array_remove(array[
    'enrolled',
    lower(regexp_replace(coalesce(s.class_name, ''), '[^a-zA-Z0-9]+', '-', 'g'))
  ], ''),
  'converted',
  'student_guardian_backfill',
  jsonb_build_object('admission_number', s.admission_number, 'class_name', s.class_name)
from public.students s
where s.deleted_at is null and trim(coalesce(s.guardian_email, '')) <> ''
on conflict ((coalesce(school_id, '00000000-0000-0000-0000-000000000000'::uuid)), lower(email)) do nothing;

insert into public.crm_leads (school_id, email, full_name, phone, segment, tags, stage, source, metadata)
select
  null,
  lower(trim(coalesce(nullif(ss.leadership_email, ''), ss.contact_email))),
  sc.name,
  coalesce(ss.phone_primary, ''),
  'school_owner',
  array['onboarded-school', sc.slug],
  'converted',
  'school_backfill',
  jsonb_build_object('school_id', sc.id, 'school_name', sc.name, 'slug', sc.slug)
from public.schools sc
join public.school_settings ss on ss.school_id = sc.id
where trim(coalesce(nullif(ss.leadership_email, ''), ss.contact_email, '')) <> ''
on conflict ((coalesce(school_id, '00000000-0000-0000-0000-000000000000'::uuid)), lower(email)) do nothing;
