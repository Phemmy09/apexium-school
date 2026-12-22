import 'server-only';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isLocalPreviewMode, createLocalPreviewClient } from '@/lib/tenant/local-preview';
import { logEvent } from '@/lib/security/logger';

export interface AuditEntryInput {
  schoolId: string;
  actorUserId?: string | null;
  action: string;
  targetTable: string;
  targetId: string;
  ipAddress?: string;
  metadata?: Record<string, string | number | boolean>;
}

/**
 * Append-only audit log writer. Stores IDs and action codes only — never PII.
 */
export async function writeAuditLog(entry: AuditEntryInput): Promise<void> {
  try {
    if (isLocalPreviewMode()) {
      const localClient = createLocalPreviewClient(entry.schoolId);
      await localClient.from('audit_logs').insert({
        school_id: entry.schoolId,
        actor_user_id: entry.actorUserId ?? null,
        action: entry.action,
        target_table: entry.targetTable,
        target_id: entry.targetId,
        ip_address: entry.ipAddress ?? '',
        metadata: entry.metadata ?? {},
      });
      return;
    }

    const admin = createSupabaseAdminClient();
    const { error } = await admin.from('audit_logs').insert({
      school_id: entry.schoolId,
      actor_user_id: entry.actorUserId ?? null,
      action: entry.action,
      target_table: entry.targetTable,
      target_id: entry.targetId,
      ip_address: entry.ipAddress ?? '',
      metadata: entry.metadata ?? {},
    });

    if (error) {
      logEvent('error', 'audit_log_write_failed', {
        schoolId: entry.schoolId,
        targetId: entry.targetId,
        code: error.code,
      });
    }
  } catch {
    logEvent('error', 'audit_log_exception', {
      schoolId: entry.schoolId,
      targetId: entry.targetId,
    });
  }
}
