-- Top 5 Enterprise Features Migration
-- Strictly multi-tenant (school_id scoped) with RLS policies using public.has_school_role

create table if not exists public.authorized_pickups (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  guardian_name text not null check (char_length(guardian_name) between 2 and 140),
  relationship text not null default 'Parent',
  phone text not null default '',
  pickup_pin text not null check (char_length(pickup_pin) between 4 and 12),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists authorized_pickups_school_student_idx
  on public.authorized_pickups (school_id, student_id)
  where is_active = true;

alter table public.authorized_pickups enable row level security;

drop policy if exists authorized_pickups_staff_read on public.authorized_pickups;
create policy authorized_pickups_staff_read on public.authorized_pickups
  for select using (public.has_school_role(school_id, array['owner','editor','bursar','viewer']));

drop policy if exists authorized_pickups_staff_write on public.authorized_pickups;
create policy authorized_pickups_staff_write on public.authorized_pickups
  for all using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

create table if not exists public.bus_transit_logs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  student_name text not null,
  class_name text not null default '',
  bus_route text not null default 'School Gate',
  event_type text not null check (
    event_type in ('boarded_morning','arrived_school','boarded_afternoon','dropped_off','pickup_verified')
  ),
  pickup_person_name text not null default '',
  verified_by_name text not null default '',
  logged_at timestamptz not null default now()
);

create index if not exists bus_transit_logs_school_date_idx
  on public.bus_transit_logs (school_id, logged_at desc);

alter table public.bus_transit_logs enable row level security;

drop policy if exists bus_transit_logs_staff_read on public.bus_transit_logs;
create policy bus_transit_logs_staff_read on public.bus_transit_logs
  for select using (public.has_school_role(school_id, array['owner','editor','bursar','viewer']));

drop policy if exists bus_transit_logs_staff_write on public.bus_transit_logs;
create policy bus_transit_logs_staff_write on public.bus_transit_logs
  for all using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

create table if not exists public.student_virtual_accounts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  bank_name text not null,
  account_number text not null,
  account_name text not null,
  provider text not null default 'paystack_dva',
  provider_customer_code text not null default '',
  created_at timestamptz not null default now(),
  unique (school_id, student_id)
);

create index if not exists student_virtual_accounts_acct_idx
  on public.student_virtual_accounts (account_number);

alter table public.student_virtual_accounts enable row level security;

drop policy if exists student_virtual_accounts_staff_read on public.student_virtual_accounts;
create policy student_virtual_accounts_staff_read on public.student_virtual_accounts
  for select using (public.has_school_role(school_id, array['owner','bursar','editor','viewer']));

drop policy if exists student_virtual_accounts_staff_write on public.student_virtual_accounts;
create policy student_virtual_accounts_staff_write on public.student_virtual_accounts
  for all using (public.has_school_role(school_id, array['owner','bursar']))
  with check (public.has_school_role(school_id, array['owner','bursar']));

create table if not exists public.student_term_traits (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  term_id uuid references public.terms(id) on delete set null,
  punctuality integer not null default 5 check (punctuality between 1 and 5),
  neatness integer not null default 5 check (neatness between 1 and 5),
  leadership integer not null default 4 check (leadership between 1 and 5),
  handwriting integer not null default 4 check (handwriting between 1 and 5),
  sports integer not null default 4 check (sports between 1 and 5),
  conduct integer not null default 5 check (conduct between 1 and 5),
  updated_at timestamptz not null default now(),
  unique (school_id, student_id, term_id)
);

create index if not exists student_term_traits_school_idx
  on public.student_term_traits (school_id, student_id);

alter table public.student_term_traits enable row level security;

drop policy if exists student_term_traits_staff_read on public.student_term_traits;
create policy student_term_traits_staff_read on public.student_term_traits
  for select using (public.has_school_role(school_id, array['owner','editor','bursar','viewer']));

drop policy if exists student_term_traits_staff_write on public.student_term_traits;
create policy student_term_traits_staff_write on public.student_term_traits
  for all using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));

create table if not exists public.campus_tours (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  parent_name text not null check (char_length(parent_name) between 2 and 140),
  parent_email text not null,
  parent_phone text not null,
  preferred_date date not null,
  preferred_time text not null default '10:00 AM',
  section_interest text not null default '',
  notes text not null default '',
  status text not null default 'scheduled' check (status in ('scheduled','completed','cancelled')),
  created_at timestamptz not null default now()
);

create index if not exists campus_tours_school_date_idx
  on public.campus_tours (school_id, preferred_date desc);

alter table public.campus_tours enable row level security;

drop policy if exists campus_tours_staff_read on public.campus_tours;
create policy campus_tours_staff_read on public.campus_tours
  for select using (public.has_school_role(school_id, array['owner','editor','bursar','viewer']));

drop policy if exists campus_tours_staff_write on public.campus_tours;
create policy campus_tours_staff_write on public.campus_tours
  for all using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));
