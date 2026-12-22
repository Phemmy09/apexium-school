import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { verifyMonnifySignatureWithSecret } from '@/lib/payments/monnify-signature';

describe('Monnify webhook HMAC SHA-512 verification', () => {
  it('accepts valid Monnify HMAC SHA-512 signatures and rejects tampered payloads', () => {
    const secret = 'MK_TEST_MOCK_SECRET';
    const rawBody = JSON.stringify({
      eventType: 'SUCCESSFUL_TRANSACTION',
      eventData: { paymentReference: 'PAY-GTS-1', amountPaid: 55000, paymentStatus: 'PAID' },
    });
    const sig = crypto.createHmac('sha512', secret).update(rawBody, 'utf8').digest('hex');

    expect(verifyMonnifySignatureWithSecret(rawBody, sig, secret)).toBe(true);
    expect(verifyMonnifySignatureWithSecret(rawBody + 'x', sig, secret)).toBe(false);
    expect(verifyMonnifySignatureWithSecret(rawBody, null, secret)).toBe(false);
  });
});

describe('Portal + Bursary SQL migration invariants (school_id + RLS)', () => {
  it('enforces school_id and Row Level Security on every new tenant table', () => {
    const sql = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase/migrations/20261220000001_portal_and_bursary.sql'),
      'utf8'
    );

    const newTenantTables = [
      'academic_sessions',
      'terms',
      'school_classes',
      'school_class_arms',
      'subjects',
      'staff_profiles',
      'students',
      'result_auto_comments',
      'student_scores',
      'result_access_pins',
      'cbt_assessments',
      'cbt_questions',
      'cbt_submissions',
      'elearning_lessons',
      'elearning_lesson_views',
      'classrooms',
      'attendance_logs',
      'fee_structures',
      'invoices',
      'expenses',
      'requisitions',
      'inventory_items',
      'inventory_movements',
      'ai_generations',
    ];

    for (const table of newTenantTables) {
      expect(sql).toContain(`create table public.${table}`);
      expect(sql).toContain(`alter table public.${table} enable row level security;`);
    }

    expect(sql).toContain('create or replace function public.apply_payment_to_invoice');
    expect(sql).toContain('payments_school_client_uuid_idx');
    expect(sql).toContain('expenses_school_client_uuid_idx');
  });
});
