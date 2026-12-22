'use server';

import { revalidateTag } from 'next/cache';
import { getStaffContext, isCurrentUserSuperAdmin } from '@/lib/auth/session';
import { getDbForSchool } from '@/lib/tenant/db';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { noticeWriteSchema } from '@/lib/validation/schemas';
import { sanitizePlainText } from '@/lib/security/sanitize';
import { writeAuditLog } from '@/lib/security/audit';
import type { ActionResult } from '@/types/database';

export async function createNoticeAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const staff = await getStaffContext();
  if (!staff || (staff.role !== 'owner' && staff.role !== 'editor')) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Editor or Owner role required.' } };
  }

  const parsed = noticeWriteSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: { code: 'VALIDATION', message: parsed.error.issues[0]?.message || 'Invalid notice.' },
    };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const { data, error } = await client
    .from('notices')
    .insert({
      school_id: schoolId,
      title: sanitizePlainText(parsed.data.title, 200),
      body: sanitizePlainText(parsed.data.body, 5000),
      category: sanitizePlainText(parsed.data.category, 60),
      status: parsed.data.status,
      pinned: parsed.data.pinned,
      event_date: parsed.data.event_date ?? null,
      published_at: parsed.data.status === 'published' ? new Date().toISOString() : null,
      created_by: staff.userId,
    })
    .select('id')
    .single();

  if (error || !data) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Failed to publish notice.' } };
  }

  await writeAuditLog({
    schoolId,
    actorUserId: staff.userId,
    action: 'notice.created',
    targetTable: 'notices',
    targetId: data.id,
  });

  revalidateTag(`school:${schoolId}:notices`, 'max');
  return { ok: true, data: { id: data.id } };
}

export async function softDeleteNoticeAction(noticeId: string): Promise<ActionResult<{ deleted: boolean }>> {
  const staff = await getStaffContext();
  if (!staff || (staff.role !== 'owner' && staff.role !== 'editor')) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Editor or Owner role required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const { error } = await client
    .from('notices')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', noticeId)
    .eq('school_id', schoolId);

  if (error) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Failed to remove notice.' } };
  }

  await writeAuditLog({
    schoolId,
    actorUserId: staff.userId,
    action: 'notice.deleted',
    targetTable: 'notices',
    targetId: noticeId,
  });

  revalidateTag(`school:${schoolId}:notices`, 'max');
  return { ok: true, data: { deleted: true } };
}

export async function updateApplicationStatusAction(params: {
  applicationId: string;
  status: 'pending' | 'under_review' | 'interview_scheduled' | 'admitted' | 'waitlisted' | 'declined';
  staffNotes: string;
}): Promise<ActionResult<{ updated: boolean }>> {
  const staff = await getStaffContext();
  if (!staff || (staff.role !== 'owner' && staff.role !== 'editor')) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Editor or Owner role required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const { error } = await client
    .from('admission_applications')
    .update({
      status: params.status,
      staff_notes: sanitizePlainText(params.staffNotes, 600),
    })
    .eq('id', params.applicationId)
    .eq('school_id', schoolId);

  if (error) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Failed to update application.' } };
  }

  await writeAuditLog({
    schoolId,
    actorUserId: staff.userId,
    action: 'admission.status_updated',
    targetTable: 'admission_applications',
    targetId: params.applicationId,
    metadata: { status: params.status },
  });

  return { ok: true, data: { updated: true } };
}

export async function updateSchoolSettingsAction(input: {
  campusAddress: string;
  phonePrimary: string;
  contactEmail: string;
  leadershipEmail: string;
  schoolCode: string;
  paystackSubaccountCode: string;
  bankPaymentInstructions: string;
}): Promise<ActionResult<{ updated: boolean }>> {
  const staff = await getStaffContext();
  if (!staff || staff.role !== 'owner') {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'School Owner role required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const { error } = await client
    .from('school_settings')
    .update({
      campus_address: sanitizePlainText(input.campusAddress, 300),
      phone_primary: sanitizePlainText(input.phonePrimary, 40),
      contact_email: sanitizePlainText(input.contactEmail, 160),
      leadership_email: sanitizePlainText(input.leadershipEmail, 160),
      school_code: sanitizePlainText(input.schoolCode, 60),
      paystack_subaccount_code: sanitizePlainText(input.paystackSubaccountCode, 100),
      bank_payment_instructions: sanitizePlainText(input.bankPaymentInstructions, 1500),
    })
    .eq('school_id', schoolId);

  if (error) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Failed to save settings.' } };
  }

  await writeAuditLog({
    schoolId,
    actorUserId: staff.userId,
    action: 'settings.updated',
    targetTable: 'school_settings',
    targetId: schoolId,
  });

  revalidateTag(`school:${schoolId}:settings`, 'max');
  return { ok: true, data: { updated: true } };
}

export async function setSchoolLifecycleStatusAction(
  targetSchoolId: string,
  nextStatus: 'trial' | 'active' | 'suspended' | 'cancelled'
): Promise<ActionResult<{ updated: boolean }>> {
  const superAdmin = await isCurrentUserSuperAdmin();
  if (!superAdmin) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Platform Super Admin access required.' } };
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from('schools')
    .update({ status: nextStatus })
    .eq('id', targetSchoolId);

  if (error) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Failed to update school status.' } };
  }

  await writeAuditLog({
    schoolId: targetSchoolId,
    actorUserId: superAdmin.userId,
    action: `school.status.${nextStatus}`,
    targetTable: 'schools',
    targetId: targetSchoolId,
  });

  return { ok: true, data: { updated: true } };
}
