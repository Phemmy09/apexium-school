# Implementation Plan: Multi-Tenant School Bursary & Accounting Module (Built-In Ledger)

**Target Codebase:** `school-website-platform` (Next.js App Router + TypeScript strict + Supabase Postgres/RLS + Tailwind CSS + Paystack)  
**Compliance Baseline:** `CLAUDE.md` (Multi-Tenant Non-Negotiable Rules, NDPA, Kobo Money, `Africa/Lagos` Timezone, Append-Only Migrations)  
**Design Goal:** Ship a built-in, single-deployment bursary and school accounting ledger with zero external accounting server overhead today, while isolating all accounting calls behind a `LedgerService` adapter so an optional external REST accounting backend can be swapped in later without touching UI components.

---

## 1. Architectural Overview & Existing Integration Points

The repository already provides:
- **Platform & tenant foundation:** `schools`, `school_domains`, `school_settings`, `school_members`, `fee_items`, `payments`, `payment_events`, `webhook_events`, `notifications_outbox`, and `audit_logs` in [supabase/migrations/20261217000001_initial_schema.sql](supabase/migrations/20261217000001_initial_schema.sql).
- **RLS & helper functions:** `public.is_super_admin()` and `public.has_school_role(target_school, allowed)` in [supabase/migrations/20261217000002_rls_and_storage.sql](supabase/migrations/20261217000002_rls_and_storage.sql).
- **Tenant & DB access:** `getDbForSchool(schoolId)` ([src/lib/tenant/db.ts](src/lib/tenant/db.ts)), `getStaffContext()` ([src/lib/auth/session.ts](src/lib/auth/session.ts)), and validated env access in [src/lib/env.ts](src/lib/env.ts).
- **Money & formatting:** `formatNaira(kobo)` and `formatLagosDate(...)` in [src/lib/format.ts](src/lib/format.ts).
- **Paystack webhook:** [src/app/api/webhooks/paystack/route.ts](src/app/api/webhooks/paystack/route.ts) and [src/lib/payments/paystack.ts](src/lib/payments/paystack.ts).

### Key Architectural Boundaries
1. **Single deployment:** All bursary UI, API routes, offline sync endpoints, and Postgres tables live inside this Next.js + Supabase project.
2. **Built-in student & billing scope (`CLAUDE.md` Section 1):** The `students` table stores school-scoped student identity/billing fields (`admission_number`, name, current class/section, guardian contact, optional `external_student_ref`).
3. **Every tenant table has `school_id uuid not null` + RLS:** No cross-school joins, no `using (true)`, no client-supplied `school_id` for authorization, and all monetary columns stored as `bigint` in **kobo** (`₦1 = 100 kobo`).

---

## 2. Database Schema & Append-Only Migration Plan

Add a new timestamped migration: `supabase/migrations/20261218000001_bursary_ledger.sql` (following `CLAUDE.md` Section 6.6 — never edit merged migrations, include rollback note at top, use `set_updated_at()` trigger, soft-delete `deleted_at` where appropriate, and partial indexes starting with `school_id`).

### 2.1 Core & New Tenant Tables

| Table | Purpose | Key Columns & Constraints |
|---|---|---|
| `schools` *(existing)* | Tenant root | `id uuid PK`, `slug`, `status` (`trial`/`active`/`suspended`/`cancelled`) |
| `academic_sessions` | School years (e.g. `2027/2028`) | `id uuid PK`, `school_id uuid not null`, `name text`, `starts_on date`, `ends_on date`, `is_current boolean`, `deleted_at`, `unique (school_id, name)` |
| `terms` | Academic terms per session | `id uuid PK`, `school_id uuid not null`, `session_id uuid references academic_sessions(id)`, `name text` (`First Term`/`Second Term`/`Third Term`), `starts_on date`, `ends_on date`, `is_current boolean`, `unique (school_id, session_id, name)` |
| `students` | School student roster | `id uuid PK`, `school_id uuid not null`, `admission_number text not null`, `first_name text`, `last_name text`, `section text`, `class_name text`, `guardian_name text`, `guardian_phone text` (E.164), `guardian_email text`, `external_student_ref text`, `status text` (`active`/`graduated`/`withdrawn`), `deleted_at`, `unique (school_id, admission_number)` |
| `fee_structures` | Class & term fee schedules | `id uuid PK`, `school_id uuid not null`, `term_id uuid references terms(id)`, `section text`, `class_name text`, `title text`, `tuition_kobo bigint check (tuition_kobo >= 0)`, `levy_kobo bigint check (levy_kobo >= 0)`, `total_kobo bigint generated always as (tuition_kobo + levy_kobo) stored`, `line_items jsonb` (uniforms, books, exam levy breakdown), `is_active boolean`, `deleted_at`, `unique (school_id, term_id, class_name, title)` |
| `invoices` | Student termly bills | `id uuid PK`, `school_id uuid not null`, `student_id uuid references students(id)`, `term_id uuid references terms(id)`, `fee_structure_id uuid references fee_structures(id)`, `invoice_number text not null`, `total_amount_kobo bigint check (total_amount_kobo > 0)`, `discount_kobo bigint default 0`, `amount_paid_kobo bigint default 0`, `balance_kobo bigint generated always as (greatest(total_amount_kobo - discount_kobo - amount_paid_kobo, 0)) stored`, `status text check (status in ('draft','issued','partially_paid','paid','void'))`, `due_date date`, `issued_at timestamptz`, `deleted_at`, `unique (school_id, invoice_number)` |
| `payments` *(expand existing)* | Online & cash/offline receipts | Expand via `ALTER TABLE`: add `invoice_id uuid references invoices(id)`, `student_id uuid references students(id)`, `payment_method text check (payment_method in ('paystack','monnify','cash','bank_transfer','pos'))`, `receipt_number text`, `client_uuid uuid`, `sync_status text default 'synced' check (sync_status in ('synced','pending_sync','conflict'))`, `recorded_by uuid references auth.users(id)`, `unique (school_id, client_uuid)` (partial where `client_uuid is not null`), `unique (school_id, receipt_number)` |
| `expenses` | School operational spending | `id uuid PK`, `school_id uuid not null`, `term_id uuid references terms(id)`, `category text` (`Salaries`/`Utilities`/`Maintenance`/`Supplies`/`Transport`/`Other`), `vendor_name text`, `description text`, `amount_kobo bigint check (amount_kobo > 0)`, `payment_method text`, `expense_date date`, `requisition_id uuid`, `client_uuid uuid`, `sync_status text default 'synced' check (sync_status in ('synced','pending_sync','conflict'))`, `recorded_by uuid references auth.users(id)`, `deleted_at`, `unique (school_id, client_uuid)` |
| `requisitions` | Staff spend requests & approvals | `id uuid PK`, `school_id uuid not null`, `term_id uuid references terms(id)`, `requisition_number text`, `requested_by uuid references auth.users(id)`, `department text`, `purpose text`, `items jsonb` (`[{ name, qty, unit_cost_kobo }]`), `total_amount_kobo bigint check (total_amount_kobo > 0)`, `status text check (status in ('draft','submitted','approved','rejected','disbursed'))`, `reviewed_by uuid references auth.users(id)`, `reviewed_at timestamptz`, `expense_id uuid references expenses(id)`, `deleted_at`, `unique (school_id, requisition_number)` |
| `inventory_items` | Uniforms, books & consumables stock | `id uuid PK`, `school_id uuid not null`, `sku text not null`, `name text not null`, `category text` (`Uniforms`/`Books`/`Stationery`/`Lab`/`Other`), `unit_cost_kobo bigint check (unit_cost_kobo >= 0)`, `selling_price_kobo bigint check (selling_price_kobo >= 0)`, `quantity_on_hand integer not null default 0 check (quantity_on_hand >= 0)`, `reorder_level integer not null default 10`, `deleted_at`, `unique (school_id, sku)` |
| `inventory_movements` *(supporting)* | Auditable stock adjustments | `id uuid PK`, `school_id uuid not null`, `item_id uuid references inventory_items(id)`, `movement_type text check (movement_type in ('restock','issue','sale','adjustment'))`, `quantity_delta integer not null`, `reference_id text`, `actor_user_id uuid`, `created_at timestamptz` |

### 2.2 Transactional Integrity & Database RPCs
Create Postgres functions (`security definer`, `set search_path = public`) so invoice balances never drift under concurrent webhooks or offline syncs:
1. `public.apply_payment_to_invoice(p_school_id uuid, p_payment_id uuid)`:
   - Locks the target `invoices` row with `SELECT ... FOR UPDATE`.
   - Recalculates `amount_paid_kobo` from sum of `payments` where `invoice_id = ... and status = 'paid'`.
   - Updates `invoices.status` atomically (`paid` when `amount_paid_kobo >= total_amount_kobo - discount_kobo`, `partially_paid` when `> 0`, else `issued`).
   - Generates sequential per-school `receipt_number` (e.g., `RCP-2027-000123`) if not already set.
2. `public.approve_and_disburse_requisition(...)`:
   - Verifies actor has `owner` role, transitions `requisitions.status` to `disbursed`, inserts the matching `expenses` row in the same transaction, and writes `audit_logs`.

### 2.3 Indexes & Query Performance
- Every new table gets an index starting with `school_id` matching list page filters:
  - `students (school_id, class_name, last_name) where deleted_at is null`
  - `fee_structures (school_id, term_id, class_name) where deleted_at is null`
  - `invoices (school_id, term_id, status, created_at desc) where deleted_at is null`
  - `payments (school_id, invoice_id, status, created_at desc)`
  - `expenses (school_id, term_id, expense_date desc) where deleted_at is null`
  - `requisitions (school_id, status, created_at desc) where deleted_at is null`
  - `inventory_items (school_id, category, quantity_on_hand) where deleted_at is null`
- Before merging, run `EXPLAIN ANALYZE` against a seeded dataset of 100 schools × 2,000+ students/invoices to confirm index scans.

### 2.4 RLS Policies & Role Matrix
Enable RLS on every new table. Extend `school_members` usage or add a `bursar` role via a forward migration (`check (role in ('owner','bursar','editor','viewer'))`):
- `students`, `academic_sessions`, `terms`, `fee_structures`, `invoices`:
  - Staff (`owner`, `bursar`, `editor`, `viewer`) of `school_id` can `SELECT`.
  - `owner` and `bursar` can `INSERT` / `UPDATE` (with matching `with check (has_school_role(school_id, array['owner','bursar']))`).
- `payments`:
  - Staff can `SELECT`; `owner` and `bursar` can insert offline/cash payments via server actions/sync route; online gateway `paid` transitions occur strictly through verified webhook/reconciliation server code.
  - Hard deletes are forbidden by policy (`audit_logs`, `payments`, `invoices` are immutable/soft-voided).
- `expenses`, `requisitions`, `inventory_items`, `inventory_movements`:
  - Staff can `SELECT`; `owner` / `bursar` write; only `owner` can approve/disburse requisitions above configured thresholds.
- Public visitors (`anon`) have **no** read access to `students`, `invoices`, `payments`, `expenses`, `requisitions`, or `inventory_items` (except fee schedule display from `fee_structures` where `is_active = true` and invoice payment checkout via a server route returning only safe non-PII totals).

---

## 3. Ledger Sync Adapter (`LedgerService` Interface)

Isolate all accounting operations in `src/lib/ledger/` so UI pages and API routes never query tables or call external REST backends directly.

### 3.1 Implemented Files
- `src/lib/ledger/types.ts`: Domain DTOs & `LedgerService` interface
- `src/lib/ledger/local-supabase-ledger.ts`: `LocalSupabaseLedgerService` (default v1 implementation using `getDbForSchool(schoolId)`)
- `src/lib/ledger/external-rest-ledger.ts`: `ExternalRestLedgerService` (optional REST API adapter with token auth)
- `src/lib/ledger/index.ts`: Factory `getLedgerService()` selecting implementation via validated env/feature flag

### 3.2 `LedgerService` Interface Contract
```ts
export interface LedgerService {
  // Sessions, Terms & Fee Structures
  listSessionsAndTerms(schoolId: string): Promise<ActionResult<SessionTermTree>>;
  upsertFeeStructure(schoolId: string, actorUserId: string, input: FeeStructureInput): Promise<ActionResult<{ id: string }>>;

  // Students & Invoicing
  listStudents(schoolId: string, filter: StudentFilter): Promise<ActionResult<PaginatedResult<StudentRow>>>;
  upsertStudent(schoolId: string, actorUserId: string, input: StudentInput): Promise<ActionResult<{ id: string }>>;
  generateTermInvoices(schoolId: string, actorUserId: string, termId: string, className?: string): Promise<ActionResult<{ createdCount: number }>>;
  getInvoiceDetail(schoolId: string, invoiceId: string): Promise<ActionResult<InvoiceWithPayments>>;

  // Payments & Receipts
  recordPayment(schoolId: string, actorUserId: string | null, input: RecordPaymentInput): Promise<ActionResult<PaymentReceiptResult>>;
  getReceiptData(schoolId: string, receiptNumber: string): Promise<ActionResult<PrintableReceiptData>>;

  // Expenses, Requisitions & Inventory
  recordExpense(schoolId: string, actorUserId: string, input: RecordExpenseInput): Promise<ActionResult<{ id: string; clientUuid?: string }>>;
  submitRequisition(schoolId: string, actorUserId: string, input: RequisitionInput): Promise<ActionResult<{ id: string }>>;
  reviewRequisition(schoolId: string, actorUserId: string, requisitionId: string, decision: 'approved' | 'rejected' | 'disbursed'): Promise<ActionResult<{ status: string }>>;
  adjustInventory(schoolId: string, actorUserId: string, input: InventoryAdjustmentInput): Promise<ActionResult<{ quantityOnHand: number }>>;

  // Financial Summary (Debtor list, term collections, net balance)
  getBursarySummary(schoolId: string, termId?: string): Promise<ActionResult<BursarySummaryMetrics>>;
}
```

### 3.3 Optional External REST Ledger Adapter Design
When a school or platform enables an external REST ledger later:
1. Optional server-only env vars in [src/lib/env.ts](src/lib/env.ts) and [.env.example](.env.example):
   - `LEDGER_PROVIDER=supabase | external_rest`
   - `EXTERNAL_LEDGER_BASE_URL`
   - `EXTERNAL_LEDGER_API_KEY`
   - `EXTERNAL_LEDGER_API_SECRET`
2. `ExternalRestLedgerService` sends `Authorization: token ${EXTERNAL_LEDGER_API_KEY}:${EXTERNAL_LEDGER_API_SECRET}`, scopes every document by `school_id`, includes an `Idempotency-Key` header (`client_uuid` or `payment.reference`), enforces an `8s` `AbortSignal.timeout`, and wraps calls in a circuit breaker + `notifications_outbox`/retry queue if the remote server is temporarily unreachable.
3. All React components and Server Actions continue calling `getLedgerService(staff.schoolId)` with zero code changes.

---

## 4. Nigerian Payments & Printable Receipts

### 4.1 Extending Payment Gateways (Paystack + Monnify)
1. **Paystack ([src/app/api/webhooks/paystack/route.ts](src/app/api/webhooks/paystack/route.ts)):**
   - Extend [src/app/api/payments/initialize/route.ts](src/app/api/payments/initialize/route.ts) to optionally accept `invoice_id` (deriving `expected_amount_kobo = invoice.balance_kobo` strictly server-side from `invoices`, never from the client).
   - Keep raw-body HMAC SHA-512 verification (`x-paystack-signature`) and `webhook_events` deduplication (`provider_event_id` unique).
   - On `charge.success`, inside transaction/RPC:
     - Verify `paid_amount_kobo === expected_amount_kobo` (if mismatch, mark `needs_review` and alert school owner/bursar via `notifications_outbox` without marking the invoice `paid`).
     - Otherwise mark `payments.status = 'paid'`, call `apply_payment_to_invoice(...)` to generate `receipt_number` and update `invoices.status` (`paid` or `partially_paid`), write `audit_logs`, and enqueue email/SMS receipt via `notifications_outbox`.
2. **Monnify Webhook (`src/app/api/webhooks/monnify/route.ts`):**
   - Add `MONNIFY_SECRET_KEY`, `MONNIFY_API_KEY`, and `MONNIFY_CONTRACT_CODE` to [src/lib/env.ts](src/lib/env.ts) (plus `monnify_subaccount_code` on `school_settings`).
   - Read raw request body first, verify `monnify-signature` (HMAC SHA-512 of raw body using `MONNIFY_SECRET_KEY` via `crypto.timingSafeEqual`).
   - Store raw event in `webhook_events` (`provider = 'monnify'`, expand `check` constraint in migration), return `200` immediately on duplicates, and invoke the exact same `LedgerService.recordPayment` / `apply_payment_to_invoice` flow on `SUCCESSFUL_TRANSACTION`.
3. **Daily Reconciliation (`src/app/api/cron/reconcile-payments/route.ts`):**
   - Extend existing cron job to reconcile both Paystack and Monnify pending payments older than 1 hour and call `apply_payment_to_invoice` when confirmed.

### 4.2 Printable Official Receipt
- **Route:** `src/app/(public)/s/[slug]/receipts/[receiptNumber]/page.tsx` (for authenticated staff or signed-token receipt links sent to parents) + `src/components/bursary/PrintableReceipt.tsx`.
- **Receipt Layout (A4 / 80mm thermal print-friendly `@media print` CSS):**
  - School crest logo (`getPublicAssetUrl(settings.logo_path)`), school name, motto, campus address, and contact email.
  - Unique `receipt_number`, gateway/cash transaction `reference`, payment channel (`Paystack`, `Monnify`, `Cash`), `Africa/Lagos` date & time (`formatLagosDate(paidAt, true)`).
  - Student name, admission number, class, term/session, fee breakdown, amount paid (`formatNaira(paid_amount_kobo)`), remaining balance (`formatNaira(balance_kobo)`), and QR/verification code pointing to receipt verification endpoint.
  - "Print / Save as PDF" button (`window.print()`).

---

## 5. Offline Support (Cash Payments & Expenses)

Nigerian school bursaries frequently experience brief internet drops during morning fee collection. Offline support ensures cash collections and petty expenses are never lost or double-posted.

### 5.1 Client-Side Offline Queue (`src/lib/offline/bursary-queue.ts`)
- Store queued mutations in **IndexedDB** (scoped by `school_id` so multi-tenant staff devices never mix queues) with structure:
  ```ts
  interface OfflineLedgerEntry {
    client_uuid: string; // crypto.randomUUID() generated at capture time
    school_id: string;
    kind: 'cash_payment' | 'expense';
    payload: Record<string, unknown>;
    sync_status: 'pending_sync' | 'syncing' | 'synced' | 'conflict' | 'failed';
    created_at_iso: string;
    error_message?: string;
  }
  ```
- Cache active term's student list, open invoices, and expense categories in IndexedDB while online so the Bursar can still search a student and select an invoice while offline.
- Issue an immediate **Provisional Offline Receipt** displaying `client_uuid` and `"Pending Server Sync"` watermark until synced.

### 5.2 Server-Side Idempotent Sync Endpoint (`src/app/api/bursary/sync/route.ts`)
1. Authenticate staff via `getStaffContext()` and verify role is `owner` or `bursar` (reject `403` otherwise; ignore any client-supplied `school_id`).
2. Validate batch payload (max 50 entries per request) with Zod.
3. For each entry (`cash_payment` or `expense`):
   - Check `unique (school_id, client_uuid)`:
     - If already inserted, return `{ client_uuid, status: 'synced', server_id, receipt_number }` immediately (**idempotent replay**).
   - For `cash_payment`:
     - Verify `invoice_id` belongs to `staff.schoolId` and is not `void`.
     - If invoice was already fully paid online while offline, record as `conflict` (do not silently corrupt balance; surface in Bursar Conflict Resolution tab to refund, credit forward, or reassign).
     - Otherwise insert into `payments` (`payment_method = 'cash'`, `client_uuid`, `sync_status = 'synced'`, `status = 'paid'`) and call `apply_payment_to_invoice(...)`.
   - For `expense`:
     - Insert into `expenses` with `client_uuid` and `sync_status = 'synced'`.
   - Write `audit_logs` entry (`bursary.offline_sync`, IDs only — no PII).
4. Client triggers sync automatically on `window.addEventListener('online', ...)` and via a manual **"Sync Now (N pending)"** indicator in the Admin header.

---

## 6. Bursary Frontend & Staff Admin UI Plan

Add a dedicated Bursary workspace integrated into `/admin` (role-gated for `owner` and `bursar`; `viewer` gets read-only reports):

| Route / Component | Responsibility |
|---|---|
| `src/app/(admin)/admin/bursary/page.tsx` | Overview KPIs (Expected Fees, Collected, Outstanding Debtors, Total Expenses, Net Position, Pending Offline Sync badge) |
| `src/components/bursary/FeeStructuresManager.tsx` | Create/edit `academic_sessions`, `terms`, and class/term `fee_structures` in `₦` (converted to integer kobo on submit) |
| `src/components/bursary/StudentsAndInvoicesPanel.tsx` | Manage bursary `students`, batch-generate term invoices, filter debtors by class/status, view invoice ledger |
| `src/components/bursary/CashPaymentModal.tsx` | Online + offline-capable cash payment form with `client_uuid`, IndexedDB fallback, and printable receipt trigger |
| `src/components/bursary/ExpensesAndRequisitionsPanel.tsx` | Record expenses (offline-capable), submit staff requisitions, Owner approve/reject/disburse workflow |
| `src/components/bursary/InventoryPanel.tsx` | Manage uniforms/books/stock SKUs, restock/issue movements, low-stock alerts (`quantity_on_hand <= reorder_level`) |
| `src/components/bursary/OfflineSyncBanner.tsx` | Real-time online/offline status pill, pending count, conflict resolver, and manual sync trigger |
| `src/components/bursary/PrintableReceipt.tsx` | Branded receipt with school crest logo, transaction reference, `Africa/Lagos` date, and print styles |

---

## 7. Security, Logging & Testing Checklist (Per `CLAUDE.md`)

### 7.1 Security & Observability
- **No PII in logs (`CLAUDE.md` Section 2.8):** Log only `schoolId`, `paymentId`, `invoiceId`, `clientUuid`, `action`, and `durationMs` via `logEvent(...)` and `writeAuditLog(...)`.
- **Rate limiting:** Apply `checkRateLimit` per `school_id` + IP on `/api/bursary/sync`, `/api/payments/initialize`, and receipt verification endpoints.
- **No raw float math:** Inputs in Naira (e.g., `50000.50`) are parsed safely into integer kobo (`Math.round(naira * 100)`) inside Zod boundary schemas before reaching `LedgerService`.

### 7.2 Automated Test Suite to Ship With Implementation
1. **Unit & Validation Tests (`tests/bursary-ledger.test.ts`):**
   - Kobo parsing/formatting, invoice balance & partial payment state transitions, `LedgerService` contract tests, Zod schema boundary checks.
2. **Webhook Idempotency & Signature Tests (`tests/paystack-and-monnify-webhooks.test.ts`):**
   - Replay the same `charge.success` (Paystack) and `SUCCESSFUL_TRANSACTION` (Monnify) webhook 5 times -> verify 1 payment row, 1 receipt number, and exact invoice balance.
   - Verify amount mismatch marks `needs_review` instead of `paid`.
3. **Offline Sync Idempotency & Conflict Tests (`tests/offline-bursary-sync.test.ts`):**
   - Re-submitting the same `client_uuid` twice produces zero duplicate payments/expenses.
   - Attempting to sync an offline cash payment against an already-paid invoice flags `conflict`.
4. **Two-School RLS Isolation Tests (`supabase/tests/bursary-rls.test.ts`):**
   - Seed School A and School B with students, fee structures, invoices, payments, expenses, requisitions, and inventory items.
   - Assert School A `bursar` / `owner` cannot `SELECT`, `INSERT`, `UPDATE`, or `DELETE` any School B rows; `anon` cannot read any bursary PII; `viewer` cannot write.
5. **E2E Smoke Test (`tests/e2e/bursary.spec.ts` via Playwright):**
   - Create term fee structure -> generate student invoice -> record offline cash payment -> restore network -> sync -> open printable receipt verifying school logo and transaction reference.

---

## 8. Implementation Phases & Sequencing

1. **Phase 1 — Database & RLS:** Write `20261218000001_bursary_ledger.sql` (tables, kobo checks, RPCs, indexes, RLS policies), regenerate `src/types/database.ts`, and verify two-school RLS isolation tests.
2. **Phase 2 — `LedgerService` & Validation:** Implement Zod schemas, `LedgerService` interface, and `LocalSupabaseLedgerService` using `getDbForSchool`.
3. **Phase 3 — Gateways & Receipts:** Extend `/api/webhooks/paystack`, add `/api/webhooks/monnify`, update `/api/cron/reconcile-payments`, and build `PrintableReceipt`.
4. **Phase 4 — Offline Queue & Sync API:** Implement IndexedDB queue (`src/lib/offline/bursary-queue.ts`) and `/api/bursary/sync` with `client_uuid` deduplication + conflict handling.
5. **Phase 5 — Bursary Admin UI & Tests:** Build `/admin/bursary` panels, run `EXPLAIN ANALYZE`, `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`.
