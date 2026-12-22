# apexium-school

Multi-tenant Nigerian school website, admissions, student/parent portal, CBT & e-Learning, attendance, and bursary accounting platform built with **Next.js App Router**, **Supabase Postgres (Row Level Security)**, **Paystack / Monnify**, and **Tailwind CSS**.

## Key Features
- **Multi-Tenant Architecture:** Subdomain, custom domain, and `/s/[slug]` routing with strict `school_id` Row Level Security.
- **Built-In School Portal:** Result checker & printable report cards, access PINs, CBT assessments, and PIN-protected e-Learning lessons.
- **Bursary & Accounting Ledger:** Fee structures, termly student invoices, Paystack/Monnify webhooks, offline-capable cash/POS/transfer sync (`client_uuid` idempotency), expenses, requisitions, inventory, and printable official receipts.
- **Staff Admin & Platform Super Admin:** Unified control panel (`/admin`) and platform-wide tenant management (`/super-admin`).

## Quick Start
1. Copy `.env.example` to `.env.local` and configure Supabase, Paystack, and Turnstile keys.
2. Apply migrations in `supabase/migrations/` (or run `supabase/full_setup.sql` in Supabase SQL Editor).
3. Onboard a school manifest:
   ```bash
   npm run onboard-school -- ./schools/golden-triumphant.json
   ```
4. Add a platform super admin:
   ```bash
   npm run add-super-admin -- <email>
   ```
5. Run locally:
   ```bash
   npm run dev
   ```
