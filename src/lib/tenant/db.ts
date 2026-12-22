import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createLocalPreviewClient, isLocalPreviewMode } from '@/lib/tenant/local-preview';

/**
 * Single database access entry point for tenant-scoped queries.
 * Kept isolated so schools can later be sharded across separate Supabase projects
 * without rewriting business logic (CLAUDE.md Section 5.3).
 */
export async function getDbForSchool(schoolId: string) {
  if (!schoolId) {
    throw new Error('schoolId is required to obtain a tenant database client');
  }
  if (isLocalPreviewMode()) {
    return { client: createLocalPreviewClient(schoolId), schoolId };
  }
  const client = await createSupabaseServerClient();
  return { client, schoolId };
}
