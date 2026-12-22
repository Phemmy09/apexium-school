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
