# NDPA Personal Data Breach Response Runbook

1. **Contain (0–1 hour):**
   - Identify affected `school_id`(s) using `audit_logs` and Sentry tags.
   - Rotate compromised Supabase keys, Paystack secrets, or revoke affected `school_members` rows.
   - Suspend compromised tenant temporarily via `/super-admin` if active exploitation is ongoing.
2. **Assess (1–12 hours):**
   - Determine what student, parent, or payment metadata was accessed.
   - Preserve `audit_logs` and `webhook_events` without alteration.
3. **Notify (within 72 hours per NDPA):**
   - Notify the affected school owner and prepare the Nigeria Data Protection Commission (NDPC) notification if high-risk personal data is involved.
4. **Remediate & Document:**
   - Deploy forward-fix migration or patch, verify with RLS isolation tests, and record postmortem in `docs/adr/`.
