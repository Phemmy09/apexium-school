'use server';

import crypto from 'node:crypto';
import { revalidatePath, revalidateTag } from 'next/cache';
import { getStaffContext, isCurrentUserSuperAdmin } from '@/lib/auth/session';
import { getDbForSchool } from '@/lib/tenant/db';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { noticeWriteSchema } from '@/lib/validation/schemas';
import { sanitizePlainText } from '@/lib/security/sanitize';
import { writeAuditLog } from '@/lib/security/audit';
import { enqueueNotification, sendBrandedEmail, getPlatformSiteUrl } from '@/lib/notifications/outbox';
import { upsertCrmLead, normalizeTag } from '@/lib/crm/leads';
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
  revalidatePath(`/s/${staff.schoolSlug}`, 'layout');
  revalidatePath('/admin');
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
  revalidatePath(`/s/${staff.schoolSlug}`, 'layout');
  revalidatePath('/admin');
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

  revalidatePath('/admin');
  return { ok: true, data: { updated: true } };
}

export async function updateSchoolSettingsAction(input: {
  schoolName?: string;
  secondaryName?: string;
  motto?: string;
  tagline?: string;
  vision?: string;
  mission?: string;
  whatsappNumber?: string;
  campusAddress: string;
  phonePrimary: string;
  contactEmail: string;
  leadershipEmail: string;
  schoolCode: string;
  paystackSubaccountCode: string;
  bankPaymentInstructions: string;
  currencyCode?: 'NGN' | 'GHS' | 'KES' | 'ZAR' | 'GBP' | 'USD';
}): Promise<ActionResult<{ updated: boolean }>> {
  const staff = await getStaffContext();
  if (!staff || staff.role !== 'owner') {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'School Owner role required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);

  if (input.schoolName !== undefined || input.secondaryName !== undefined) {
    const schoolUpdate: Record<string, string | null> = {};
    if (input.schoolName !== undefined && input.schoolName.trim().length >= 3) {
      schoolUpdate.name = sanitizePlainText(input.schoolName, 160);
    }
    if (input.secondaryName !== undefined) {
      const cleanSec = sanitizePlainText(input.secondaryName, 160);
      schoolUpdate.secondary_name = cleanSec || null;
    }
    if (Object.keys(schoolUpdate).length > 0) {
      await client.from('schools').update(schoolUpdate).eq('id', schoolId);
    }
  }

  const settingsUpdate: Record<string, unknown> = {
    campus_address: sanitizePlainText(input.campusAddress, 300),
    phone_primary: sanitizePlainText(input.phonePrimary, 40),
    contact_email: sanitizePlainText(input.contactEmail, 160),
    leadership_email: sanitizePlainText(input.leadershipEmail, 160),
    school_code: sanitizePlainText(input.schoolCode, 60),
    paystack_subaccount_code: sanitizePlainText(input.paystackSubaccountCode, 100),
    bank_payment_instructions: sanitizePlainText(input.bankPaymentInstructions, 1500),
  };
  if (input.currencyCode) {
    const { data: currRow } = await client
      .from('school_settings')
      .select('portal_toggles')
      .eq('school_id', schoolId)
      .maybeSingle();
    settingsUpdate.portal_toggles = {
      ...((currRow?.portal_toggles ?? {}) as Record<string, unknown>),
      currency_code: input.currencyCode,
    };
  }
  if (input.motto !== undefined) settingsUpdate.motto = sanitizePlainText(input.motto, 160);
  if (input.tagline !== undefined) settingsUpdate.tagline = sanitizePlainText(input.tagline, 200);
  if (input.vision !== undefined) settingsUpdate.vision = sanitizePlainText(input.vision, 800);
  if (input.mission !== undefined) settingsUpdate.mission = sanitizePlainText(input.mission, 800);
  if (input.whatsappNumber !== undefined) {
    settingsUpdate.whatsapp_number = sanitizePlainText(input.whatsappNumber, 40);
  }

  const { error } = await client
    .from('school_settings')
    .update(settingsUpdate)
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
  revalidatePath(`/s/${staff.schoolSlug}`, 'layout');
  revalidatePath('/admin');
  revalidatePath('/');
  return { ok: true, data: { updated: true } };
}

export async function createGalleryItemAction(input: {
  title: string;
  caption: string;
  category: string;
  mediaType: 'image' | 'video';
  storagePath?: string | null;
  externalUrl?: string | null;
  isFeatured?: boolean;
}): Promise<ActionResult<{ id: string }>> {
  const staff = await getStaffContext();
  if (!staff || (staff.role !== 'owner' && staff.role !== 'editor')) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Owner or Editor role required.' } };
  }

  const cleanExternal = sanitizePlainText(input.externalUrl ?? '', 500);
  if (cleanExternal && !/^https?:\/\//i.test(cleanExternal)) {
    return { ok: false, error: { code: 'INVALID_URL', message: 'Video/media URL must start with https:// or http://.' } };
  }

  if (!input.storagePath && !cleanExternal) {
    return { ok: false, error: { code: 'MISSING_MEDIA', message: 'Upload a file or provide a media URL.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const { data, error } = await client
    .from('gallery_images')
    .insert({
      school_id: schoolId,
      title: sanitizePlainText(input.title, 160),
      caption: sanitizePlainText(input.caption, 400),
      category: sanitizePlainText(input.category || 'Campus Life', 80),
      media_type: input.mediaType,
      storage_path: input.storagePath || null,
      external_url: cleanExternal || null,
      is_featured: Boolean(input.isFeatured),
    })
    .select('id')
    .single();

  if (error || !data) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Could not save gallery item.' } };
  }

  await writeAuditLog({
    schoolId,
    actorUserId: staff.userId,
    action: 'gallery.created',
    targetTable: 'gallery_images',
    targetId: String(data.id),
  });

  revalidatePath(`/s/${staff.schoolSlug}`, 'layout');
  revalidatePath('/admin');
  return { ok: true, data: { id: String(data.id) } };
}

export async function softDeleteGalleryItemAction(itemId: string): Promise<ActionResult<{ deleted: boolean }>> {
  const staff = await getStaffContext();
  if (!staff || (staff.role !== 'owner' && staff.role !== 'editor')) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Owner or Editor role required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const { error } = await client
    .from('gallery_images')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', itemId)
    .eq('school_id', schoolId);

  if (error) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Failed to remove gallery item.' } };
  }

  await writeAuditLog({
    schoolId,
    actorUserId: staff.userId,
    action: 'gallery.deleted',
    targetTable: 'gallery_images',
    targetId: itemId,
  });

  revalidatePath(`/s/${staff.schoolSlug}`, 'layout');
  revalidatePath('/admin');
  return { ok: true, data: { deleted: true } };
}

export async function resolveContactMessageAction(messageId: string): Promise<ActionResult<{ updated: boolean }>> {
  const staff = await getStaffContext();
  if (!staff || (staff.role !== 'owner' && staff.role !== 'editor')) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Owner or Editor role required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const { error } = await client
    .from('contact_messages')
    .update({ status: 'resolved' })
    .eq('id', messageId)
    .eq('school_id', schoolId);

  if (error) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Failed to update inquiry status.' } };
  }

  await writeAuditLog({
    schoolId,
    actorUserId: staff.userId,
    action: 'contact.resolved',
    targetTable: 'contact_messages',
    targetId: messageId,
  });

  revalidatePath('/admin');
  return { ok: true, data: { updated: true } };
}

export async function enrollAdmittedApplicantAction(
  applicationId: string
): Promise<ActionResult<{ studentId: string; admissionNumber: string; alreadyEnrolled: boolean }>> {
  const staff = await getStaffContext();
  if (!staff || (staff.role !== 'owner' && staff.role !== 'editor')) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Owner or Editor role required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const { data: app } = await client
    .from('admission_applications')
    .select(
      'id, application_number, student_first_name, student_last_name, student_other_name, date_of_birth, gender, section, class_applying, parent_name, parent_phone, parent_email, parent_date_of_birth, home_address, medical_notes'
    )
    .eq('id', applicationId)
    .eq('school_id', schoolId)
    .is('deleted_at', null)
    .maybeSingle();

  if (!app) {
    return { ok: false, error: { code: 'NOT_FOUND', message: 'Application not found.' } };
  }

  const { data: existingStudent } = await client
    .from('students')
    .select('id, admission_number')
    .eq('school_id', schoolId)
    .eq('external_student_ref', String(app.application_number))
    .is('deleted_at', null)
    .maybeSingle();

  if (existingStudent) {
    return {
      ok: true,
      data: {
        studentId: String(existingStudent.id),
        admissionNumber: String(existingStudent.admission_number),
        alreadyEnrolled: true,
      },
    };
  }

  const prefix = staff.schoolSlug
    .split('-')
    .map((p) => p[0] ?? '')
    .join('')
    .toUpperCase()
    .slice(0, 4) || 'SCH';
  const admissionNumber = `${prefix}-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const { data: student, error } = await client
    .from('students')
    .insert({
      school_id: schoolId,
      admission_number: admissionNumber,
      first_name: String(app.student_first_name),
      last_name: String(app.student_last_name),
      other_name: String(app.student_other_name ?? ''),
      gender: app.gender === 'Male' ? 'Male' : 'Female',
      section: String(app.section),
      class_name: String(app.class_applying),
      arm_name: 'A',
      guardian_name: String(app.parent_name ?? ''),
      guardian_phone: String(app.parent_phone ?? ''),
      guardian_email: String(app.parent_email ?? ''),
      date_of_birth: (app.date_of_birth as string | null) ?? null,
      guardian_date_of_birth: (app.parent_date_of_birth as string | null) ?? null,
      home_address: String(app.home_address ?? ''),
      medical_notes: String(app.medical_notes ?? ''),
      qr_token: `QR-${admissionNumber}`,
      attendance_restricted: false,
      external_student_ref: String(app.application_number),
      status: 'active',
    })
    .select('id, admission_number')
    .single();

  if (error || !student) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Could not enroll applicant as student.' } };
  }

  await client
    .from('admission_applications')
    .update({ status: 'admitted' })
    .eq('id', applicationId)
    .eq('school_id', schoolId);

  const parentEmail = String(app.parent_email ?? '').trim().toLowerCase();
  if (parentEmail) {
    const { data: schRow } = await client
      .from('schools')
      .select('name')
      .eq('id', schoolId)
      .maybeSingle();

    await enqueueNotification({
      schoolId,
      channel: 'email',
      recipient: parentEmail,
      template: 'admission_enrolled',
      payload: {
        school_name: String(schRow?.name ?? staff.schoolSlug),
        school_slug: staff.schoolSlug,
        student_name: `${String(app.student_first_name)} ${String(app.student_last_name)}`.trim(),
        admission_number: String(student.admission_number),
        application_number: String(app.application_number),
        class_name: String(app.class_applying),
      },
      idempotencyKey: `admission_enrolled:${applicationId}:${String(student.admission_number)}`,
      sendNow: true,
    });

    await upsertCrmLead({
      schoolId,
      email: parentEmail,
      fullName: String(app.parent_name ?? ''),
      phone: String(app.parent_phone ?? ''),
      segment: 'enrolled_parent',
      tags: ['enrolled', String(app.class_applying)],
      stage: 'converted',
      source: 'enrollment',
      metadata: {
        admission_number: String(student.admission_number),
        class_name: String(app.class_applying),
      },
    });
  }

  await writeAuditLog({
    schoolId,
    actorUserId: staff.userId,
    action: 'admission.enrolled_to_student',
    targetTable: 'students',
    targetId: String(student.id),
    metadata: { application_number: String(app.application_number) },
  });

  revalidatePath('/admin');
  return {
    ok: true,
    data: {
      studentId: String(student.id),
      admissionNumber: String(student.admission_number),
      alreadyEnrolled: false,
    },
  };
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

export async function sendOfferLetterEmailAction(
  applicationId: string
): Promise<ActionResult<{ sent: boolean }>> {
  const staff = await getStaffContext();
  if (!staff || (staff.role !== 'owner' && staff.role !== 'editor')) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Owner or Editor role required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const { data: app } = await client
    .from('admission_applications')
    .select('id, application_number, student_first_name, student_last_name, class_applying, parent_name, parent_email, status')
    .eq('id', applicationId)
    .eq('school_id', schoolId)
    .is('deleted_at', null)
    .maybeSingle();

  if (!app || app.status !== 'admitted') {
    return { ok: false, error: { code: 'NOT_ADMITTED', message: 'Mark the applicant as Admitted before sending an Offer Letter.' } };
  }

  const parentEmail = String(app.parent_email ?? '').trim().toLowerCase();
  if (!parentEmail) {
    return { ok: false, error: { code: 'NO_EMAIL', message: 'Applicant has no parent email on file.' } };
  }

  const { data: schRow } = await client.from('schools').select('name').eq('id', schoolId).maybeSingle();
  await enqueueNotification({
    schoolId,
    channel: 'email',
    recipient: parentEmail,
    template: 'admission_offer_letter',
    payload: {
      school_name: String(schRow?.name ?? staff.schoolSlug),
      school_slug: staff.schoolSlug,
      application_number: String(app.application_number),
      student_name: `${String(app.student_first_name)} ${String(app.student_last_name)}`.trim(),
      class_applying: String(app.class_applying),
      parent_name: String(app.parent_name ?? 'Parent/Guardian'),
    },
    idempotencyKey: `offer_letter:${applicationId}:${Date.now()}`,
    sendNow: true,
  });

  await upsertCrmLead({
    schoolId,
    email: parentEmail,
    fullName: String(app.parent_name ?? ''),
    segment: 'prospective_parent_admission',
    tags: ['admitted', 'offer-letter-sent', String(app.class_applying)],
    stage: 'qualified',
    source: 'offer_letter',
  });

  return { ok: true, data: { sent: true } };
}

export async function updateCampusTourStatusAction(
  tourId: string,
  status: 'scheduled' | 'completed' | 'cancelled'
): Promise<ActionResult<{ updated: boolean }>> {
  const staff = await getStaffContext();
  if (!staff || (staff.role !== 'owner' && staff.role !== 'editor')) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Owner or Editor role required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const { error } = await client
    .from('campus_tours')
    .update({ status })
    .eq('id', tourId)
    .eq('school_id', schoolId);

  if (error) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Could not update tour status.' } };
  }

  revalidatePath('/admin');
  return { ok: true, data: { updated: true } };
}

export async function sendSegmentedCampaignAction(input: {
  segment?: string;
  tag?: string;
  subject: string;
  message: string;
}): Promise<ActionResult<{ matched: number; sent: number }>> {
  const staff = await getStaffContext();
  if (!staff || (staff.role !== 'owner' && staff.role !== 'editor')) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Owner or Editor role required.' } };
  }

  const subject = sanitizePlainText(input.subject, 160);
  const message = sanitizePlainText(input.message, 4000);
  if (!subject || !message) {
    return { ok: false, error: { code: 'VALIDATION', message: 'Subject and message are required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  let query = client
    .from('crm_leads')
    .select('email, full_name')
    .eq('school_id', schoolId)
    .eq('unsubscribed', false)
    .limit(200);

  if (input.segment && input.segment !== 'all') {
    query = query.eq('segment', input.segment);
  }
  if (input.tag && input.tag !== 'all') {
    query = query.contains('tags', [normalizeTag(input.tag)]);
  }

  const { data: leads, error } = await query;
  if (error || !leads) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Could not query segmented leads.' } };
  }

  const siteUrl = getPlatformSiteUrl();
  const safeHtml = message
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br/>');

  let sent = 0;
  for (const lead of leads) {
    const email = String(lead.email ?? '').trim().toLowerCase();
    if (!email) continue;
    try {
      await sendBrandedEmail({
        to: email,
        fromName: staff.schoolName,
        subject,
        heading: subject,
        bodyHtml: `<p>Dear ${String(lead.full_name || 'Parent / Guardian').replace(/</g, '&lt;')},</p><p>${safeHtml}</p>`,
        bodyText: `Dear ${String(lead.full_name || 'Parent / Guardian')},\n\n${message}`,
        ctaLabel: 'Visit School Website',
        ctaUrl: `${siteUrl}/s/${staff.schoolSlug}`,
      });
      sent += 1;
    } catch {
      // Continue sending to remaining recipients in the segment
    }
  }

  await writeAuditLog({
    schoolId,
    actorUserId: staff.userId,
    action: 'crm.campaign_sent',
    targetTable: 'crm_leads',
    targetId: schoolId,
    metadata: { segment: input.segment || 'all', tag: input.tag || 'all', matched: leads.length, sent },
  });

  return { ok: true, data: { matched: leads.length, sent } };
}
