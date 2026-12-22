# Quarterly Backup & Restore Verification Runbook

1. Download the latest off-site weekly export and confirm Supabase automated daily snapshot availability.
2. Restore into a **staging** Supabase project (never production).
3. Run all SQL migrations and verify row counts on `schools`, `admission_applications`, and `payments`.
4. Run `npm test` (including `supabase/tests/rls-isolation.test.ts`) against the restored staging instance.
5. Record the restore test date, duration, and engineer sign-off below.
