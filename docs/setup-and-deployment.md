# Multi-Tenant School Website Platform — Setup & Deployment Guide

## 1. Local / Staging Setup

1. Copy `.env.example` to `.env.local` and fill in your Supabase, Paystack (test keys), Turnstile, and Resend keys.
2. Create a Supabase project (or run local Supabase) and apply the SQL migrations in order:
   - `supabase/migrations/20261217000001_initial_schema.sql`
   - `supabase/migrations/20261217000002_rls_and_storage.sql`
3. Onboard **Golden Triumphant Montessori School & Golden Triumphant College** (School #1):
   ```bash
   npm run onboard-school -- ./schools/golden-triumphant.json
   ```
   This validates the JSON manifest with Zod, creates the school row, uploads the logo, Mrs. Busola Aladelusi's portrait, and Career Day gallery images into `school-public/{school_id}/...`, invites `busolaaladelusi@gmail.com` as `owner`, and seeds the September 2027 admission session, 3 academic programs, fee items, and starter notices.
4. Start locally:
   ```bash
   npm run dev
   ```
   Visit `http://localhost:3000/s/golden-triumphant` and `http://localhost:3000/admin`.

## 2. Hosting & Domain Architecture (Per CLAUDE.md Section 3)

- **App Hosting:** Vercel (deploy from `main` branch after CI passes)
- **Database / Auth / Storage:** Supabase (Postgres + Row Level Security + Storage + Connection Pooler)
- **DNS / CDN / DDoS / Bot Protection:** Cloudflare in front of Vercel + Cloudflare Turnstile on public forms
- **Payments:** Paystack with per-school subaccounts (`school_settings.paystack_subaccount_code`), Monnify webhooks, and built-in Bursary cash/POS/transfer receipts.
- **Cron Jobs:** Trigger `POST /api/cron/outbox` (every 1–5 mins) and `POST /api/cron/reconcile-payments` (daily) with header `x-cron-secret: <CRON_SECRET>`.
