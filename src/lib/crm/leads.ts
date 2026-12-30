import 'server-only';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isLocalPreviewMode } from '@/lib/tenant/local-preview';
import { logEvent } from '@/lib/security/logger';

export type LeadStage = 'new' | 'engaged' | 'qualified' | 'converted';

export interface UpsertCrmLeadInput {
  schoolId: string | null;
  email: string;
  fullName?: string;
  phone?: string;
  dateOfBirth?: string | null;
  segment: string;
  tags?: string[];
  stage?: LeadStage;
  source: string;
  metadata?: Record<string, unknown>;
}

export function normalizeTag(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

/**
 * Safely creates or updates a segmented & tagged lead in `public.crm_leads`.
 * Merges historical tags so every contact retains their full journey history
 * for targeted group email campaigns. Never throws to callers.
 */
export async function upsertCrmLead(input: UpsertCrmLeadInput): Promise<void> {
  if (isLocalPreviewMode()) return;

  const email = input.email.trim().toLowerCase();
  if (!email || !email.includes('@')) return;

  try {
    const admin = createSupabaseAdminClient();
    const cleanedTags = Array.from(
      new Set((input.tags ?? []).map(normalizeTag).filter(Boolean))
    );

    let query = admin
      .from('crm_leads')
      .select('id, tags, full_name, phone, metadata')
      .eq('email', email);

    query = input.schoolId ? query.eq('school_id', input.schoolId) : query.is('school_id', null);

    const { data: existing } = await query.maybeSingle();
    const nowIso = new Date().toISOString();

    if (existing) {
      const mergedTags = Array.from(
        new Set([...((existing.tags as string[]) ?? []), ...cleanedTags])
      );
      const mergedMeta = {
        ...((existing.metadata as Record<string, unknown>) ?? {}),
        ...(input.metadata ?? {}),
      };

      await admin
        .from('crm_leads')
        .update({
          full_name: input.fullName?.trim() || existing.full_name || '',
          phone: input.phone?.trim() || existing.phone || '',
          ...(input.dateOfBirth ? { date_of_birth: input.dateOfBirth } : {}),
          segment: input.segment,
          tags: mergedTags,
          stage: input.stage ?? 'engaged',
          source: input.source,
          metadata: mergedMeta,
          last_activity_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', existing.id);
      return;
    }

    await admin.from('crm_leads').insert({
      school_id: input.schoolId,
      email,
      full_name: (input.fullName ?? '').trim().slice(0, 140),
      phone: (input.phone ?? '').trim().slice(0, 40),
      ...(input.dateOfBirth ? { date_of_birth: input.dateOfBirth } : {}),
      segment: input.segment,
      tags: cleanedTags,
      stage: input.stage ?? 'new',
      source: input.source,
      metadata: input.metadata ?? {},
      unsubscribed: false,
      last_activity_at: nowIso,
    });
  } catch (err) {
    logEvent('error', 'crm_lead_upsert_failed', {
      schoolId: input.schoolId ?? 'platform',
      code: err instanceof Error ? err.name : 'unknown',
    });
  }
}
