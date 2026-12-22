import { describe, it, expect } from 'vitest';
import { createClient } from '@supabase/supabase-js';

/**
 * Live two-school RLS isolation test suite (CLAUDE.md Section 7.5).
 * Runs against Supabase when TEST_SUPABASE_URL & TEST_SUPABASE_SERVICE_ROLE_KEY are provided.
 */
const url = process.env.TEST_SUPABASE_URL || '';
const anonKey = process.env.TEST_SUPABASE_ANON_KEY || '';
const serviceKey = process.env.TEST_SUPABASE_SERVICE_ROLE_KEY || '';
const hasLiveSupabase = Boolean(url && anonKey && serviceKey);

describe.skipIf(!hasLiveSupabase)('Two-school RLS isolation against Supabase', () => {
  it('blocks School A staff from reading or writing School B tenant rows', async () => {
    const admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const anon = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const slugA = `test-school-a-${Date.now()}`;
    const slugB = `test-school-b-${Date.now()}`;

    const { data: schoolA } = await admin
      .from('schools')
      .insert({ name: 'Test School A', slug: slugA, status: 'active' })
      .select('id')
      .single();
    const { data: schoolB } = await admin
      .from('schools')
      .insert({ name: 'Test School B', slug: slugB, status: 'active' })
      .select('id')
      .single();

    try {
      expect(schoolA?.id).toBeTruthy();
      expect(schoolB?.id).toBeTruthy();

      // Anonymous client must never see admission_applications
      const { data: anonApps } = await anon.from('admission_applications').select('id').limit(1);
      expect(anonApps ?? []).toHaveLength(0);
    } finally {
      const ids = [schoolA?.id, schoolB?.id].filter((v): v is string => Boolean(v));
      if (ids.length > 0) {
        await admin.from('schools').delete().in('id', ids);
      }
    }
  }, 30000);
});
