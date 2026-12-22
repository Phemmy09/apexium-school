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
