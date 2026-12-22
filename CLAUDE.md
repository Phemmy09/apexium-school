# CLAUDE.md: School Website Platform (Multi-Tenant)

Read this file fully before writing any code. These rules exist so the platform
works the same for school #1 and school #100+. If a task conflicts with a rule
here, stop and ask instead of working around the rule.

---

## 1. What we are building

A multi-tenant website platform for Nigerian schools (each with 2,000+ students).
One codebase, one deployment, one shared Supabase project. Every school is a row
in the database, not a copy of the code.

Each school site and portal provides:

1. Online admissions and registration
2. School fees payment (Paystack subaccount, Monnify, and built-in Bursary ledger)
3. Result checker, score processing, report cards, and CBT/e-Learning access (100% custom built-in modules)
4. Daily notice board
5. School profile (about, vision, leadership, programs)
6. Photo gallery
7. Social media links
8. Staff & student attendance (QR check-in, digital IDs, health reports)
9. A staff admin area (School Portal, Control Panel, Bursary, AI Assistant) to manage everything

A separate `/super-admin` area is used only by the platform owner to onboard and
manage schools.

**Strict Multi-Tenant Ownership:** All website, SIS, attendance, results, CBT,
e-learning, and bursary records stored in this platform are built natively inside
this application and strictly scoped by `school_id` with Row Level Security.

---

## 2. Non-negotiable rules (read twice)

1. **Every tenant table has `school_id uuid not null`** referencing `schools(id)`.
   No exceptions, except platform-level tables listed in section 6.
2. **Every tenant table has Row Level Security enabled with explicit policies.**
   A table without RLS must never reach production.
3. **Never hard-code anything school-specific** (names, colors, URLs, fees,
   emails, Paystack keys, social links). It all lives in the database.
4. **Never use the Supabase service-role key in client code, ever.** It is used
   only in server-side code (route handlers, server actions, scripts) and only
   when RLS must be bypassed (webhooks, onboarding, cron). Every use must
   manually scope by `school_id`.
5. **Never edit the production database by hand.** All schema changes are SQL
   migration files in the repo, tested on staging first.
6. **All money is stored as integers in kobo** (₦1 = 100 kobo). Never floats.
7. **Never trust the client** for amounts, school identity, roles or payment
   status. Always derive them server-side.
8. **Never log personal data** (names, phone numbers, emails, addresses,
   student details, document URLs). Log IDs only.
9. **Every external call (Paystack, Monnify, SMS, email) must be idempotent,
   have a timeout, and handle failure** without losing or duplicating data.
10. **No cross-school queries in application code**, except in `/super-admin`
    through clearly named admin functions.
11. **Do not add a dependency without asking.** Prefer what is already in the
    stack.
12. **Every feature ships with tests**, including an RLS isolation test if it
    touches a tenant table.

---

## 3. Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js (App Router), TypeScript in strict mode |
| Styling | Tailwind CSS + shadcn/ui |
| Database / Auth / Storage | Supabase (Postgres, RLS, Auth, Storage) |
| Hosting | Vercel (app) behind Cloudflare (DNS, CDN, DDoS) |
| Payments | Paystack (subaccounts, webhooks) |
| Email | Resend |
| SMS | Termii (or Africa's Talking as a fallback) |
| Rate limiting | Upstash Redis (`@upstash/ratelimit`) |
| Bot protection | Cloudflare Turnstile on public forms |
| Validation | Zod (every input, every env var) |
| Automation | n8n (alerts, reminders, reports), not business-critical logic |
| Errors | Sentry (tag every event with `school_id`) |
| Uptime | Better Stack or UptimeRobot |
| Testing | Vitest, Playwright, pgTAP or Vitest RLS tests, k6 for load |

Pin exact dependency versions. Use the latest stable versions at project start,
and upgrade deliberately, not automatically.

---

## 4. Repository structure

```
/
├── CLAUDE.md
├── .env.example                  # every env var, no secrets
├── supabase/
│   ├── migrations/               # timestamped SQL files, append-only
│   ├── seed/                     # dev and staging seed data only
│   └── tests/                    # RLS and DB tests
├── scripts/
│   ├── onboard-school.ts         # creates a school from a JSON file
│   ├── offboard-school.ts
│   └── data-export.ts
├── src/
│   ├── app/
│   │   ├── (public)/s/[slug]/    # public school site, rewritten by middleware
│   │   ├── (admin)/admin/        # school staff dashboard
│   │   ├── (platform)/super-admin/  # platform owner only
│   │   └── api/
│   │       ├── webhooks/paystack/
│   │       ├── cron/
│   │       └── ...
│   ├── lib/
│   │   ├── tenant/               # host to school resolution, school context
│   │   ├── supabase/             # server, browser and admin clients
│   │   ├── payments/             # Paystack wrapper, webhook handling
│   │   ├── portal/               # built-in school portal route helpers
│   │   ├── notifications/        # email and SMS, queue producers
│   │   ├── security/             # rate limit, turnstile, sanitize
│   │   ├── validation/           # shared Zod schemas
│   │   └── env.ts                # validated env, the only place process.env is read
│   ├── components/
│   └── types/                    # generated DB types live here
├── tests/                        # e2e and integration
└── docs/                         # runbooks, decisions (ADRs)
```

Rules:

- Business logic lives in `src/lib`, not inside components or route files.
- `process.env` is read only in `src/lib/env.ts`, validated with Zod at startup.
- Generated Supabase types are regenerated after every migration and committed.

---

## 5. Multi-tenancy rules

### 5.1 Resolving the school

- The school is resolved from the request hostname in `middleware.ts`:
  - `{slug}.platformdomain.com` resolves by `schools.slug`
  - a custom domain such as `www.schoolname.edu.ng` resolves by
    `school_domains.domain`
- Middleware rewrites to `/s/[slug]/...`. Pages and handlers receive the school
  through a single helper, `getCurrentSchool()`, which is cached per request.
- Reserved slugs that no school may use: `www`, `app`, `admin`, `api`, `super-admin`,
  `static`, `cdn`, `mail`, `staging`, `dev`, `test`, `support`, `status`.
- Unknown host returns a clean 404 page, never a different school's data.
- A school with `status != 'active'` shows a "temporarily unavailable" page
  (suspended) and blocks admin writes.
- Cache the host to school lookup (short TTL, for example 60 seconds) and
  invalidate it when a school or domain changes.

### 5.2 Data isolation

- All queries in public pages filter by the resolved `school_id`.
- Staff routes derive `school_id` from the user's `school_members` row, never
  from a URL parameter or request body.
- Storage paths always begin with `{school_id}/`.
- Cache keys, ISR tags, rate-limit keys and queue messages always include
  `school_id`.

### 5.3 Preparing for sharding (do now, costs nothing)

We may later split schools across several Supabase projects.

- Access the database only through `getDbForSchool(schoolId)`, which currently
  returns the single shared client but must remain the single entry point.
- Never write SQL that joins data across schools.
- Never rely on a foreign key from tenant data to a table that would live in
  another project, except `schools`.
- Never depend on auto-incrementing global sequences for anything
  business-visible. Use UUIDs.

---

## 6. Database rules

### 6.1 Naming and types

- Tables: plural `snake_case` (`admission_applications`). Columns: `snake_case`.
- Primary keys: `id uuid primary key default gen_random_uuid()`.
- Timestamps: `timestamptz` only. Every table has `created_at` and `updated_at`
  (maintained by a trigger).
- Money: `bigint` in kobo, column suffix `_kobo`.
- Status fields: `text` with a `check` constraint (or enum if truly stable).
- Soft delete: `deleted_at timestamptz` on content tables. RLS and queries
  exclude deleted rows. Never hard-delete payments, audit logs or applications
  in application code.
- Foreign keys always have an index.
- Add `not null` by default. Nullable only with a reason.
- Add `check` constraints for lengths, formats and positive amounts.
- Phone numbers stored in E.164 format (`+234...`).
- Application timezone: `Africa/Lagos`. Store UTC, display local.

### 6.2 Platform-level tables (no `school_id`)

- `schools`
- `school_domains`
- `platform_admins` (super-admin users)
- `plans` and `school_subscriptions` (billing and renewal)
- `webhook_events` (raw provider events, with a `school_id` nullable column)

Everything else is tenant data and carries `school_id`.

### 6.3 Core tables (minimum)

- `schools`: id, name, slug (unique), status (`trial` / `active` / `suspended` /
  `cancelled`), plan_id, trial_ends_at, renews_on, timezone, created_at, ...
- `school_domains`: id, school_id, domain (unique), is_primary, verified_at
- `school_settings`: school_id (unique), logo_path, colors, tagline, vision,
  mission, contact fields, social links, school code, Paystack
  subaccount code, feature flags
- `school_members`: id, school_id, user_id, role (`owner` / `editor` / `viewer`),
  deleted_at, unique (school_id, user_id)
- `leadership_profiles`, `programs`, `pages` (school profile content)
- `notices`: title, body, category, status, published_at, pinned
- `gallery_albums`, `gallery_images`
- `admission_sessions` (academic year and intake), `admission_applications`,
  `application_documents`
- `fee_items` (what can be paid), `payments`, `payment_events`
- `notifications_outbox` (queue table, see section 14)
- `audit_logs`
- `contact_messages`

### 6.4 Base table template

```sql
create table public.notices (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 200),
  body text not null,
  category text not null default 'general',
  status text not null default 'draft'
    check (status in ('draft','published','archived')),
  pinned boolean not null default false,
  published_at timestamptz,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index notices_school_status_published_idx
  on public.notices (school_id, status, published_at desc)
  where deleted_at is null;

alter table public.notices enable row level security;
```

### 6.5 Index rules

- Every tenant table gets at least one index starting with `school_id`.
- Index the exact columns used in `where` + `order by` for list pages, for
  example `(school_id, status, published_at desc)`.
- Uniqueness is scoped to the school, for example
  `unique (school_id, application_number)`.
- Use partial indexes (`where deleted_at is null`) for soft-deleted tables.
- Before merging any new list query, run `EXPLAIN ANALYZE` on a seeded dataset
  of 100 schools and 2,000+ rows per school, and confirm index use.

### 6.6 Migration rules

- One migration file per change, timestamped, never edited after merge.
- Use the expand/contract pattern for risky changes: add the new column, deploy
  code that writes both, backfill, switch reads, then drop the old column in a
  later release.
- Backfills on large tables run in batches, never one giant `UPDATE`.
- Create indexes with `concurrently` where possible for large tables.
- Every migration is tested on staging against a copy of realistic data volume
  before production.
- Take a backup before any migration that alters or drops data.
- Every migration has a documented rollback note in a comment at the top.

### 6.7 Growth rules for big tables

- `payments`, `payment_events`, `audit_logs`, `notifications_outbox` and
  `admission_applications` grow fastest. Design them for pagination and
  archiving from day one.
- When any table passes roughly 10 million rows, plan time-based partitioning
  (by `created_at`) and archival. Do not do this early.
- Archive old closed admission sessions and old outbox rows via a scheduled
  job.

---

## 7. Row Level Security rules

### 7.1 Principles

- Default deny: enable RLS, then add only the policies needed.
- Separate policies for `anon` (public visitors) and `authenticated` (staff).
- Public read policies expose only published, non-deleted, intentionally public
  data. Never expose applicant data, payment data or audit logs publicly.
- Never use `using (true)` on a tenant table except on intentionally public
  reference data, and say so in a comment.
- Always pair `using` with `with check` on insert and update policies.
- Wrap function calls in policies as `(select ...)` so Postgres evaluates them
  once per query, not per row. For example `(select auth.uid())`.

### 7.2 Helper functions

```sql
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
    select 1 from public.school_members m
    where m.school_id = target_school
      and m.user_id = (select auth.uid())
      and m.role = any (allowed)
      and m.deleted_at is null
  );
$$;
```

### 7.3 Policy template

```sql
-- Public can read published notices (public data by design)
create policy notices_public_read on public.notices
  for select to anon, authenticated
  using (status = 'published' and deleted_at is null);

-- Staff of the same school manage notices
create policy notices_staff_write on public.notices
  for all to authenticated
  using (public.has_school_role(school_id, array['owner','editor']))
  with check (public.has_school_role(school_id, array['owner','editor']));
```

### 7.4 Sensitive tables

- `admission_applications` and `application_documents`: insert allowed for
  `anon` only through a server route with Turnstile and rate limiting (preferred),
  or a narrowly scoped insert policy. Read and update only for `owner` / `editor`
  of the same school.
- `payments`: staff read-only for their school. Writes only through the
  service-role server code that handles verified webhooks.
- `audit_logs`: insert via server only, read for `owner` of the same school and
  super-admins. No update or delete policies at all.
- `school_members` and `platform_admins`: only owners and super-admins can
  change them, and an owner cannot remove the last owner.

### 7.5 Mandatory RLS tests

Every tenant table must have tests (pgTAP or Vitest with two seeded schools):

- A user of School A cannot select, insert, update or delete School B rows.
- An `anon` visitor sees only public published data.
- A `viewer` cannot write. An `editor` cannot manage members.
- A suspended school's staff cannot write.
- Tests run in CI and block merges on failure.

---

## 8. Authentication and roles

- Supabase Auth for staff and platform admins. Public visitors and parents do
  not need accounts in v1.
- Roles: `super_admin` (platform), school `owner`, `editor`, `viewer`.
- Role checks happen in the database (RLS) AND in server code. UI hiding is
  cosmetic only.
- Staff accounts are created by invitation (email link). No open sign-up.
- Enforce strong passwords, and require MFA for `owner` and `super_admin`
  accounts.
- Session lifetime is short for admin areas, and re-authenticate before
  sensitive actions (changing the Paystack subaccount, removing members).
- Every role or membership change writes an `audit_logs` row.

---

## 9. Supabase client rules

Three clients, in `src/lib/supabase/`:

1. `browser.ts`: anon key, for browser use, RLS-bound.
2. `server.ts`: anon key plus the user's session cookies, for server components
   and actions, RLS-bound. This is the default choice.
3. `admin.ts`: service-role key, `import 'server-only'`, never imported from
   client components. Used only for webhooks, cron, onboarding scripts and
   super-admin functions.

Rules:

- Use the Supabase connection pooler (transaction mode) for anything running in
  serverless functions. Never open direct database connections from Vercel.
- Select only the columns you need. Never `select *` on lists.
- Paginate every list (cursor-based preferred, `limit` max 100). No unbounded
  queries.
- Avoid N+1 queries. Fetch related data in one query or batch.
- Handle and surface errors. Never ignore `{ error }` from a Supabase call.

---

## 10. Payments (Paystack)

- Each school has a Paystack subaccount (`school_settings.paystack_subaccount`).
  Fees settle to the school. The platform never holds school money in its own
  account unless explicitly designed.
- Flow: create a pending `payments` row server-side (amount from `fee_items`,
  never from the client) → initialize a Paystack transaction with a unique
  `reference` → redirect → confirm via webhook AND server-side verify.
- `payments.reference` is `unique`. Payment status updates are idempotent
  (same event twice produces the same final state).
- Webhook handler (`/api/webhooks/paystack`):
  1. Read the **raw body** (do not parse before verifying).
  2. Verify the `x-paystack-signature` header (HMAC SHA-512 of the raw body
     with the Paystack secret key). Reject on mismatch.
  3. Store the event in `webhook_events` (unique on provider event id) before
     processing.
  4. Process in a transaction. If already processed, return 200 immediately.
  5. Respond 200 quickly and push slow work (receipts, SMS) to the outbox.
- Never mark a payment successful from a redirect or client callback alone.
- Amount mismatch (paid amount differs from expected) flags the payment as
  `needs_review`, alerts the owner, and does not auto-confirm.
- A daily reconciliation job compares pending payments older than 1 hour with
  Paystack's verify API and fixes statuses.
- Store only the Paystack reference, status, amount, channel and timestamps.
  **Never store card data.**
- Receipts are generated from stored data and sent by email and/or SMS.
- Test with Paystack test keys. Test and live keys are separated by environment.

---

## 11. Admissions and file uploads

- Public admission form posts to a server route, not directly to the database.
- Protections on every public form: Cloudflare Turnstile, rate limiting per IP
  and per school, a honeypot field, Zod validation, and a request size cap.
- Collect only needed fields (data minimization). Add a consent checkbox and
  link to the school's privacy notice. Store the consent timestamp.
- Applicants receive a reference code. Status lookups require the reference
  code plus a second factor (phone or email OTP). The reference code alone must
  never reveal personal data.
- Uploads:
  - Private storage bucket only. Path: `{school_id}/applications/{application_id}/{uuid}.{ext}`.
  - Allowed types: PDF, JPEG, PNG. Check MIME type AND file signature, not just
    the extension. Maximum size per file is set in config (for example 5 MB).
  - Compress and resize images on upload (client-side where possible).
  - Serve through short-lived signed URLs only, generated server-side after a
    permission check.
  - Storage policies enforce that the path's first segment matches the user's
    school.
- Document and personal data retention follows the school's policy. Provide a
  deletion and export tool for the school owner (NDPA requests).

---

## 12. Built-in student & parent portal routes

- `src/lib/portal/` exposes `schoolPortalProvider`:

```ts
export interface SchoolPortalRoutes {
  getResultCheckerPath(ctx: SchoolContext): string | null;
  getCbtPath(ctx: SchoolContext): string | null;
  getELearningPath(ctx: SchoolContext): string | null;
  getFeesPath(ctx: SchoolContext): string;
}
```

- All Result Checker, Report Card, CBT Exam, e-Learning, and Bursary Fee Payment
  flows run natively on `/s/[slug]/portal#...` without linking out to any
  external portal application.
- If a school's `portal_enabled` flag is false, hide result/CBT shortcuts cleanly.

---

## 13. Caching and performance

- Public pages use ISR or static rendering. Revalidate by tag when content
  changes, for example `revalidateTag('school:{id}:notices')`. Cache tags
  always include the school id.
- Never cache admin pages or pages containing personal data.
- Cloudflare caches static assets and public pages. Set correct
  `Cache-Control` headers.
- Images: use `next/image`, WebP/AVIF, explicit dimensions, lazy loading.
  Store original uploads compressed. Gallery thumbnails are separate sizes.
- Pages must be fast on slow mobile connections (many users are on 3G/4G with
  small phones). Budget: initial JS small, no heavy client libraries on public
  pages, no large unoptimized hero images.
- Fonts: self-host or use `next/font`, limited weights.
- Avoid client-side data fetching for content that can be server-rendered.

---

## 14. Background jobs and notifications

- Never send SMS or email inline in a request handler. Insert a row into
  `notifications_outbox` (school_id, channel, to, template, payload, status,
  attempts, next_attempt_at, idempotency_key unique).
- A worker (Vercel Cron or Supabase scheduled function) processes the outbox in
  batches, with exponential backoff, max attempts, and a dead-letter status.
- Per-school sending limits and daily caps prevent a bug from sending 100,000
  SMS messages. Alert when a cap is hit.
- Templates are versioned and contain no hard-coded school details.
- Track SMS cost per school (units used) for billing and abuse detection.
- Cron routes require a secret header and are idempotent.
- n8n handles non-critical automation (owner alerts, renewal reminders,
  weekly reports). Core business logic stays in the codebase.

---

## 15. Security and data protection (NDPA)

- HTTPS everywhere, HSTS enabled. Set CSP, `X-Content-Type-Options`,
  `Referrer-Policy` and `Permissions-Policy` headers.
- All input validated with Zod on the server. Escape or sanitize rich-text
  content (notices, pages) with a strict allowlist sanitizer. No raw HTML
  injection.
- Parameterized queries only. No string-built SQL.
- Rate limiting on: login, admission submit, contact form, OTP, payment
  initialization, any public write. Keys include `school_id` and IP.
- CSRF protection on state-changing routes (server actions and same-site
  cookies).
- Secrets only in environment variables (Vercel project settings). Never
  committed. `.env.example` lists names only. Rotate keys if ever exposed.
- Dependency audits in CI. Enable automated security updates.
- Children's data: treat all student and applicant data as sensitive. Minimize
  collection, restrict access to those who need it, and never use it for
  anything beyond the school's purpose.
- Provide: a privacy notice template per school, consent capture, data export,
  data deletion on request, and a breach-response runbook (`docs/breach.md`).
- `audit_logs` records: logins, role changes, application views and exports,
  payment status changes, settings changes, school status changes. Fields: who,
  what, school_id, target id, IP, timestamp. No personal data in the log text.
- Admin and super-admin routes are protected server-side and also by IP or MFA
  policies where possible.

---

## 16. Observability

- Sentry on server and client. Every event is tagged with `school_id` and the
  release version. Scrub personal data before sending.
- Structured JSON logs with request id, school_id, route, duration. No personal
  data.
- Uptime monitors for: the platform root, one sample school, the Paystack
  webhook endpoint health, and the cron worker heartbeat.
- Dashboards or queries for: slow queries (Supabase query performance), error
  rate per school, payment success rate, outbox backlog, storage growth.
- Alerts (to WhatsApp or email via n8n) for: webhook failures, outbox backlog
  above threshold, error spikes, database CPU or connections near limits,
  failed backups.

---

## 17. Testing and CI

CI (GitHub Actions) must pass before merge and before deploy:

1. Type check, lint, format check
2. Unit tests (Vitest)
3. RLS and database tests against a fresh local Supabase
4. Integration tests (payments webhook with signed fixtures, admissions flow)
5. E2E smoke tests (Playwright): public site loads, admission submit, notice
   publish, admin login and isolation
6. Dependency audit
7. Migration check (applies cleanly from scratch and on top of the previous
   state)

Additional testing:

- **Two-school isolation fixture** used in every test of tenant data.
- **Load tests (k6)** before the 10th, 25th and 50th school, and before every
  admission season and results period. Scenario: 20+ schools active at once,
  mixed public reads and form submissions, webhook bursts.
- **Webhook replay test**: the same Paystack event sent 5 times produces one
  payment record.
- Never test against production data or live payment keys.

---

## 18. Environments and deployment

- Three environments: `local`, `staging` (separate Supabase project and
  Paystack test mode), `production`.
- Every pull request gets a Vercel preview deployment pointed at staging.
- Production deploys only from `main` after CI passes. Run migrations first,
  then deploy code that is compatible with both old and new schema.
- Feature flags (in `school_settings` or a flags table) for risky features, so
  they can be enabled for one school first (pilot) and then for everyone.
- Backups: Supabase automated daily backups plus an independent weekly export
  to off-site storage (S3 or Backblaze B2). Test a restore every quarter and
  document it in `docs/restore.md`.
- Keep a rollback plan for every release. Vercel instant rollback for code,
  and forward-fix migrations for schema.

---

## 19. Onboarding a new school (must be a script, not coding)

`npm run onboard-school -- ./schools/{slug}.json` performs, in one transaction
where possible:

1. Validate the JSON with Zod (name, slug, contact, colors, domain, owner email,
   Paystack subaccount, school code, social links).
2. Check the slug is unique and not reserved.
3. Insert `schools`, `school_settings`, `school_domains`.
4. Create or invite the owner user, and insert `school_members` (role `owner`).
5. Seed defaults: notice categories, fee items template, admission session
   draft, starter pages.
6. Create the storage folder structure.
7. Write an `audit_logs` entry.
8. Print the checklist: DNS records to add, the invite link, and the test steps.

Post-onboarding checklist (tracked in `docs/onboarding-checklist.md`):

- [ ] Domain or subdomain resolves, SSL active
- [ ] Owner accepted the invite and enabled MFA
- [ ] Test admission submitted and visible only to this school
- [ ] Test payment (Paystack test mode, then a small live payment)
- [ ] Built-in portal modules (Results, CBT, e-Learning, Fees) work for this school
- [ ] Notice created, published, visible, and cache revalidated
- [ ] Isolation check: log in as this school's admin and confirm no other
      school's data is visible
- [ ] Staff training done, with the recorded walkthrough sent
- [ ] Renewal date set, reminders scheduled

`/super-admin` offers the same flow as a form, plus: list of schools with
status, renewal date, error rate and last activity; suspend and reactivate;
impersonation is NOT allowed (use read-only audit views instead).

Offboarding (`scripts/offboard-school.ts`): export the school's data, set
status to `cancelled`, revoke access, keep the data for the agreed retention
period, then delete permanently on schedule and log it.

---

## 20. School lifecycle and billing

- `schools.status`: `trial` → `active` → `suspended` (non-payment) →
  `cancelled`.
- Renewal date stored per school. Reminders at 30, 14, 7 and 1 days before, and
  on expiry (via the outbox and n8n).
- Suspended schools: public site shows a polite unavailable page, admin is
  read-only, data is retained.
- Never delete a school's data automatically because of non-payment.
- Track per-school usage (storage, bandwidth, SMS units) to spot abuse and
  price correctly later.

---

## 21. Scaling playbook (triggers and actions)

| Signal | Action |
|---|---|
| Slow list queries | Check indexes with `EXPLAIN ANALYZE`, fix before upgrading hardware |
| DB CPU above 60% sustained | Upgrade Supabase compute, review top queries |
| Connection errors | Confirm the pooler is used, reduce per-request connections |
| Outbox backlog growing | Increase worker batch size and frequency, add a worker |
| Storage or egress growing fast | Check image compression, move heavy media to a CDN |
| Table above ~10M rows | Plan partitioning and archiving |
| ~40 to 100 schools | Evaluate splitting schools across several Supabase projects via `getDbForSchool` |
| Results/admission peaks | Load test beforehand, warm caches, raise rate-limit headroom |

Do not prematurely build sharding, microservices or queues beyond the outbox.
Stay lean, measure, then scale the specific bottleneck.

---

## 22. Code conventions

- TypeScript strict. No `any` (use `unknown` and narrow). No non-null assertions
  without a comment.
- Validate at the boundary (Zod), trust types inside.
- Server Actions and route handlers return typed results:
  `{ ok: true, data } | { ok: false, error: { code, message } }`.
- Never expose raw database errors to users. Map to friendly messages and log
  details server-side.
- Small, focused functions and components. Co-locate tests.
- Consistent naming: `camelCase` in TS, `snake_case` in SQL, `kebab-case` for
  files and routes.
- Accessibility: semantic HTML, labels, contrast, keyboard navigation. Mobile
  first.
- Copy and currency: English (Nigeria), currency formatted as `₦` via a single
  `formatNaira(kobo)` helper. Dates via a single helper in `Africa/Lagos`.
- Comments explain why, not what. Document non-obvious decisions as ADRs in
  `docs/adr/`.
- Commits: small and descriptive. One migration per PR when possible.

---

## 23. Pull request checklist (Claude must self-check before finishing)

- [ ] New tenant table has `school_id`, indexes, RLS enabled, policies, and
      isolation tests
- [ ] No service-role key in client code. Any admin-client use is scoped by
      `school_id`
- [ ] Inputs validated with Zod. Errors handled. No personal data in logs
- [ ] Lists are paginated and use selected columns only
- [ ] `EXPLAIN ANALYZE` checked for any new query on a large table
- [ ] Money handled in kobo. Webhooks verified and idempotent
- [ ] Cache tags include `school_id`, and invalidation is correct
- [ ] No hard-coded school details
- [ ] Migration is append-only, has a rollback note, and is tested on staging
- [ ] Types regenerated. Lint, type check and tests pass
- [ ] Docs or runbook updated if behavior or operations changed

---

## 24. Things Claude must never do

- Disable RLS, even temporarily, "to make it work"
- Use `using (true)` on a tenant table
- Put secrets, keys or real personal data in code, tests, seeds or commits
- Read `school_id` from user-controlled input for authorization
- Mark a payment paid without a verified webhook or server-side verification
- Store card data or full ID document numbers outside the designated private
  storage
- Query or join across schools in normal application code
- Edit an existing migration after it has been merged or applied
- Add a new dependency, service or architecture pattern without asking
- Bypass rate limiting or Turnstile on public forms
- Write unbounded queries or send notifications inline
- Link users or parents out to external third-party portal apps
- Skip tests or silence type or lint errors to finish faster

When unsure, stop and ask. A short question costs less than a cross-school data
leak.
