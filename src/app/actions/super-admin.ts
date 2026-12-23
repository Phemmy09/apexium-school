'use server';

import { revalidatePath } from 'next/cache';
import { isCurrentUserSuperAdmin } from '@/lib/auth/session';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { enqueueNotification } from '@/lib/notifications/outbox';
import { writeAuditLog } from '@/lib/security/audit';
import type { ActionResult } from '@/types/database';

export async function approveStaffAccountAction(input: {
  staffProfileId: string;
  grantRole: 'owner' | 'bursar' | 'editor';
}): Promise<ActionResult<{ approved: boolean }>> {
  const superAdmin = await isCurrentUserSuperAdmin();
  if (!superAdmin) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Super Admin access required.' } };
  }

  const admin = createSupabaseAdminClient();
  const { data: profile, error: profErr } = await admin
    .from('staff_profiles')
    .select('id, school_id, user_id, full_name, role_title, permissions, schools(name)')
    .eq('id', input.staffProfileId)
    .maybeSingle();

  if (profErr || !profile || !profile.user_id) {
    return { ok: false, error: { code: 'NOT_FOUND', message: 'Staff approval request not found.' } };
  }

  const { error: memberErr } = await admin.from('school_members').upsert(
    {
      school_id: profile.school_id,
      user_id: profile.user_id,
      role: input.grantRole,
      deleted_at: null,
    },
    { onConflict: 'school_id,user_id' }
  );

  if (memberErr) {
    return { ok: false, error: { code: 'DB_ERROR', message: `Failed granting role: ${memberErr.message}` } };
  }

  const existingPerms = (profile.permissions ?? {}) as Record<string, unknown>;
  await admin
    .from('staff_profiles')
    .update({
      is_active: true,
      deleted_at: null,
      permissions: {
        ...existingPerms,
        approval_status: 'approved',
        granted_role: input.grantRole,
        can_process_results: true,
        can_create_cbt: true,
        can_mark_attendance: true,
        can_post_timeline: true,
      },
    })
    .eq('id', profile.id);

  await admin.auth.admin.updateUserById(String(profile.user_id), {
    user_metadata: {
      approval_status: 'approved',
      granted_role: input.grantRole,
    },
  });

  const email = typeof existingPerms.email === 'string' ? existingPerms.email : '';
  const sch = profile.schools as unknown as { name?: string } | null;
  if (email) {
    await enqueueNotification({
      schoolId: String(profile.school_id),
      channel: 'email',
      recipient: email,
      template: 'staff_approved',
      payload: {
        school_name: sch?.name ?? 'School',
        granted_role: input.grantRole,
      },
      idempotencyKey: `staff_approved:${profile.id}:${Date.now()}`,
    });
  }

  await writeAuditLog({
    schoolId: String(profile.school_id),
    actorUserId: superAdmin.userId,
    action: 'staff.approved',
    targetTable: 'staff_profiles',
    targetId: String(profile.id),
    metadata: { granted_role: input.grantRole },
  });

  revalidatePath('/super-admin');
  return { ok: true, data: { approved: true } };
}

export async function rejectStaffAccountAction(input: {
  staffProfileId: string;
}): Promise<ActionResult<{ rejected: boolean }>> {
  const superAdmin = await isCurrentUserSuperAdmin();
  if (!superAdmin) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Super Admin access required.' } };
  }

  const admin = createSupabaseAdminClient();
  const { data: profile } = await admin
    .from('staff_profiles')
    .select('id, school_id, user_id, permissions')
    .eq('id', input.staffProfileId)
    .maybeSingle();

  if (!profile) {
    return { ok: false, error: { code: 'NOT_FOUND', message: 'Staff request not found.' } };
  }

  const existingPerms = (profile.permissions ?? {}) as Record<string, unknown>;
  await admin
    .from('staff_profiles')
    .update({
      is_active: false,
      deleted_at: new Date().toISOString(),
      permissions: {
        ...existingPerms,
        approval_status: 'rejected',
      },
    })
    .eq('id', profile.id);

  if (profile.user_id) {
    await admin.auth.admin.updateUserById(String(profile.user_id), {
      user_metadata: { approval_status: 'rejected' },
    });
  }

  await writeAuditLog({
    schoolId: String(profile.school_id),
    actorUserId: superAdmin.userId,
    action: 'staff.rejected',
    targetTable: 'staff_profiles',
    targetId: String(profile.id),
  });

  revalidatePath('/super-admin');
  return { ok: true, data: { rejected: true } };
}
