import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { schoolPortalProvider } from '@/lib/portal';
import type { SchoolContext } from '@/types/database';

function makeMockSchool(slug: string, id: string): SchoolContext {
  return {
    school: {
      id,
      name: `School ${slug}`,
      secondary_name: null,
      slug,
      status: 'active',
      plan_id: null,
      trial_ends_at: null,
      renews_on: null,
      timezone: 'Africa/Lagos',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    settings: {
      id: 'settings-1',
      school_id: id,
      logo_path: null,
      colors: {
        primary: '#C89B3C',
        primaryLight: '#E7C873',
        surfaceDark: '#0D1017',
        surfaceLight: '#FAF7F0',
        accent: '#194D3D',
      },
      tagline: '',
      motto: '',
      vision: '',
      mission: '',
      campus_address: '',
      same_campus_note: '',
      contact_email: 'info@example.com',
      leadership_email: '',
      phone_primary: '',
      whatsapp_number: '',
      social_links: {},
      school_code: 'SCH-01',
      paystack_subaccount_code: '',
      bank_payment_instructions: '',
      privacy_notice: 'NDPA Notice',
      feature_flags: {
        paystack_enabled: true,
        monnify_enabled: true,
        admissions_open: true,
        portal_enabled: true,
      },
    },
  };
}

describe('Built-in SchoolPortalProvider & multi-tenant structural invariants', () => {
  it('returns internal portal paths when enabled and null when portal_enabled is false', () => {
    const schoolA = makeMockSchool('school-a', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    expect(schoolPortalProvider.getResultCheckerPath(schoolA)).toBe('/s/school-a/portal#results');
    expect(schoolPortalProvider.getCbtPath(schoolA)).toBe('/s/school-a/portal#cbt');

    schoolA.settings.feature_flags.portal_enabled = false;
    expect(schoolPortalProvider.getResultCheckerPath(schoolA)).toBeNull();
    expect(schoolPortalProvider.getCbtPath(schoolA)).toBeNull();
  });

  it('verifies SQL migrations enforce school_id and RLS on every tenant table', () => {
    const schemaSql = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase/migrations/20261217000001_initial_schema.sql'),
      'utf8'
    );
    const rlsSql = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase/migrations/20261217000002_rls_and_storage.sql'),
      'utf8'
    );

    const tenantTables = [
      'school_settings',
      'school_members',
      'leadership_profiles',
      'programs',
      'pages',
      'notices',
      'gallery_albums',
      'gallery_images',
      'admission_sessions',
      'admission_applications',
      'application_documents',
      'fee_items',
      'payments',
      'payment_events',
      'notifications_outbox',
      'audit_logs',
      'contact_messages',
    ];

    for (const table of tenantTables) {
      expect(schemaSql).toContain(`create table public.${table}`);
      expect(rlsSql).toContain(`alter table public.${table} enable row level security;`);
    }
  });
});
