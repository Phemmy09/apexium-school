-- Multi-tenant Date of Birth collection & birthday celebration support
-- Covers staff, school leadership, parents/guardians, admission applicants, and CRM leads.
-- All tables are strictly isolated by school_id.

ALTER TABLE public.staff_profiles ADD COLUMN IF NOT EXISTS date_of_birth date;
ALTER TABLE public.leadership_profiles ADD COLUMN IF NOT EXISTS date_of_birth date;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS guardian_date_of_birth date;
ALTER TABLE public.admission_applications ADD COLUMN IF NOT EXISTS parent_date_of_birth date;
ALTER TABLE public.crm_leads ADD COLUMN IF NOT EXISTS date_of_birth date;
