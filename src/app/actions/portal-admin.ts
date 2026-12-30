'use server';

import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { getStaffContext } from '@/lib/auth/session';
import { getDbForSchool } from '@/lib/tenant/db';
import { getLedgerService } from '@/lib/ledger';
import { sanitizePlainText } from '@/lib/security/sanitize';
import { normalizeNigerianPhone } from '@/lib/format';
import { writeAuditLog } from '@/lib/security/audit';
import { enqueueNotification } from '@/lib/notifications/outbox';
import {
  extractAttendanceConfig,
  getLagosDateAndStatus,
  type AttendanceSecurityConfig,
} from '@/lib/attendance/security';
import { normalizeIsoDateOrNull } from '@/lib/students/standards';
import type { ActionResult, PortalOtherToggles } from '@/types/database';
import type { InventoryItemRow, ExpenseRow } from '@/lib/ledger/types';

function computeGrade(score: number): { grade: string; remark: string } {
  if (score >= 70) return { grade: 'A', remark: 'Excellent' };
  if (score >= 60) return { grade: 'B', remark: 'Very Good' };
  if (score >= 50) return { grade: 'C', remark: 'Credit' };
  if (score >= 40) return { grade: 'D', remark: 'Pass' };
  return { grade: 'F', remark: 'Needs Support' };
}

export async function addStudentAction(input: {
  admission_number?: string;
  first_name: string;
  last_name: string;
  other_name?: string;
  gender: 'Female' | 'Male';
  section: string;
  class_name: string;
  arm_name?: string;
  guardian_name?: string;
  guardian_phone?: string;
  guardian_email?: string;
  date_of_birth?: string | null;
  guardian_date_of_birth?: string | null;
  blood_group?: string;
  genotype?: string;
  home_address?: string;
  medical_notes?: string;
  emergency_contact_phone?: string;
  student_email?: string;
  photo_path?: string | null;
}): Promise<ActionResult<{ id: string; admission_number: string }>> {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'bursar', 'editor'].includes(staff.role)) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Staff write access required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const slugPrefix =
    staff.schoolSlug
      .split('-')
      .map((p) => p[0] ?? '')
      .join('')
      .toUpperCase()
      .slice(0, 4) || 'SCH';
  const admNo = (input.admission_number?.trim() || `${slugPrefix}-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`).toUpperCase();
  const qrToken = `QR-${admNo}`;
  const phone = input.guardian_phone ? normalizeNigerianPhone(input.guardian_phone) : '';
  const emergPhone = input.emergency_contact_phone ? normalizeNigerianPhone(input.emergency_contact_phone) : '';

  const { data, error } = await client
    .from('students')
    .insert({
      school_id: schoolId,
      admission_number: admNo,
      first_name: sanitizePlainText(input.first_name, 100),
      last_name: sanitizePlainText(input.last_name, 100),
      other_name: sanitizePlainText(input.other_name || '', 100),
      gender: input.gender,
      section: sanitizePlainText(input.section, 100),
      class_name: sanitizePlainText(input.class_name, 60),
      arm_name: sanitizePlainText(input.arm_name || 'A', 20),
      guardian_name: sanitizePlainText(input.guardian_name || '', 120),
      guardian_phone: phone,
      guardian_email: sanitizePlainText(input.guardian_email || '', 160).toLowerCase(),
      date_of_birth: normalizeIsoDateOrNull(input.date_of_birth),
      guardian_date_of_birth: normalizeIsoDateOrNull(input.guardian_date_of_birth),
      blood_group: sanitizePlainText(input.blood_group || '', 10),
      genotype: sanitizePlainText(input.genotype || '', 10),
      home_address: sanitizePlainText(input.home_address || '', 300),
      medical_notes: sanitizePlainText(input.medical_notes || '', 500),
      emergency_contact_phone: emergPhone,
      student_email: sanitizePlainText(input.student_email || '', 160).toLowerCase(),
      photo_path: input.photo_path ?? null,
      qr_token: qrToken,
      attendance_restricted: false,
      status: 'active',
    })
    .select('id, admission_number')
    .single();

  if (error || !data) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Could not add student.' } };
  }

  await writeAuditLog({
    schoolId,
    actorUserId: staff.userId,
    action: 'student.created',
    targetTable: 'students',
    targetId: String(data.id),
  });

  revalidatePath('/admin');
  revalidatePath(`/s/${staff.schoolSlug}`, 'layout');
  return { ok: true, data: { id: String(data.id), admission_number: String(data.admission_number) } };
}

export async function updateStudentAction(input: {
  student_id: string;
  first_name: string;
  last_name: string;
  other_name?: string;
  gender: 'Female' | 'Male';
  section: string;
  class_name: string;
  arm_name: string;
  guardian_name: string;
  guardian_phone: string;
  guardian_email?: string;
  date_of_birth?: string | null;
  guardian_date_of_birth?: string | null;
  blood_group?: string;
  genotype?: string;
  home_address?: string;
  medical_notes?: string;
  emergency_contact_phone?: string;
  student_email?: string;
  status: 'active' | 'graduated' | 'withdrawn';
}): Promise<ActionResult<{ updated: boolean }>> {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'bursar', 'editor'].includes(staff.role)) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Staff write access required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const phone = input.guardian_phone ? normalizeNigerianPhone(input.guardian_phone) : '';
  const emergPhone = input.emergency_contact_phone ? normalizeNigerianPhone(input.emergency_contact_phone) : '';

  const payload: Record<string, unknown> = {
    first_name: sanitizePlainText(input.first_name, 100),
    last_name: sanitizePlainText(input.last_name, 100),
    gender: input.gender,
    section: sanitizePlainText(input.section, 100),
    class_name: sanitizePlainText(input.class_name, 60),
    arm_name: sanitizePlainText(input.arm_name || 'A', 20),
    guardian_name: sanitizePlainText(input.guardian_name || '', 120),
    guardian_phone: phone,
    status: input.status,
    updated_at: new Date().toISOString(),
  };
  if (input.other_name !== undefined) payload.other_name = sanitizePlainText(input.other_name, 100);
  if (input.guardian_email !== undefined) payload.guardian_email = sanitizePlainText(input.guardian_email, 160).toLowerCase();
  if (input.date_of_birth !== undefined) payload.date_of_birth = normalizeIsoDateOrNull(input.date_of_birth);
  if (input.guardian_date_of_birth !== undefined) payload.guardian_date_of_birth = normalizeIsoDateOrNull(input.guardian_date_of_birth);
  if (input.blood_group !== undefined) payload.blood_group = sanitizePlainText(input.blood_group, 10);
  if (input.genotype !== undefined) payload.genotype = sanitizePlainText(input.genotype, 10);
  if (input.home_address !== undefined) payload.home_address = sanitizePlainText(input.home_address, 300);
  if (input.medical_notes !== undefined) payload.medical_notes = sanitizePlainText(input.medical_notes, 500);
  if (input.emergency_contact_phone !== undefined) payload.emergency_contact_phone = emergPhone;
  if (input.student_email !== undefined) payload.student_email = sanitizePlainText(input.student_email, 160).toLowerCase();

  const { error } = await client
    .from('students')
    .update(payload)
    .eq('id', input.student_id)
    .eq('school_id', schoolId);

  if (error) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Could not update student.' } };
  }

  await writeAuditLog({
    schoolId,
    actorUserId: staff.userId,
    action: 'student.updated',
    targetTable: 'students',
    targetId: input.student_id,
  });

  revalidatePath('/admin');
  revalidatePath(`/s/${staff.schoolSlug}`, 'layout');
  return { ok: true, data: { updated: true } };
}

export async function importStudentsCsvAction(
  rows: Array<{
    first_name: string;
    last_name: string;
    gender: 'Female' | 'Male';
    class_name: string;
    section: string;
    guardian_name: string;
    guardian_phone: string;
  }>
): Promise<ActionResult<{ imported: number }>> {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'bursar', 'editor'].includes(staff.role)) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Staff write access required.' } };
  }

  const cleanRows = rows.slice(0, 100).filter((r) => r.first_name.trim() && r.last_name.trim());
  if (cleanRows.length === 0) {
    return { ok: false, error: { code: 'EMPTY', message: 'No valid student rows found.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const year = new Date().getFullYear();
  const payload = cleanRows.map((r) => {
    const admNo = `GTS-${year}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    return {
      school_id: schoolId,
      admission_number: admNo,
      first_name: sanitizePlainText(r.first_name, 100),
      last_name: sanitizePlainText(r.last_name, 100),
      gender: r.gender === 'Male' ? 'Male' : 'Female',
      section: sanitizePlainText(r.section || 'General', 100),
      class_name: sanitizePlainText(r.class_name || 'Basic 1', 60),
      arm_name: 'A',
      guardian_name: sanitizePlainText(r.guardian_name || '', 120),
      guardian_phone: r.guardian_phone ? normalizeNigerianPhone(r.guardian_phone) : '',
      qr_token: `QR-${admNo}`,
      attendance_restricted: false,
      status: 'active',
    };
  });

  const { error } = await client.from('students').insert(payload);
  if (error) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Bulk import failed. Check CSV formatting.' } };
  }

  await writeAuditLog({
    schoolId,
    actorUserId: staff.userId,
    action: 'student.bulk_imported',
    targetTable: 'students',
    targetId: schoolId,
    metadata: { count: payload.length },
  });

  revalidatePath('/admin');
  return { ok: true, data: { imported: payload.length } };
}

export async function deleteSubjectAction(subjectId: string): Promise<ActionResult<{ deleted: boolean }>> {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'editor'].includes(staff.role)) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Owner or Editor access required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const { error } = await client
    .from('subjects')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', subjectId)
    .eq('school_id', schoolId);

  if (error) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Could not remove course.' } };
  }

  revalidatePath('/admin');
  revalidatePath(`/s/${staff.schoolSlug}/portal`);
  return { ok: true, data: { deleted: true } };
}

export async function toggleStudentAttendanceRestrictionAction(
  studentId: string,
  restricted: boolean
): Promise<ActionResult<{ updated: boolean }>> {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'editor'].includes(staff.role)) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Admin/Editor access required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  await client
    .from('students')
    .update({ attendance_restricted: restricted })
    .eq('id', studentId)
    .eq('school_id', schoolId);

  revalidatePath('/admin');
  return { ok: true, data: { updated: true } };
}

export async function saveStudentScoreAction(input: {
  student_id: string;
  term_id: string;
  subject_id: string;
  ca1_score: number;
  ca2_score: number;
  exam_score: number;
  teacher_comment?: string;
  principal_comment?: string;
}): Promise<ActionResult<{ total: number; grade: string }>> {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'editor'].includes(staff.role)) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Teacher/Admin access required.' } };
  }

  const ca1 = Math.max(0, Math.min(40, Math.trunc(input.ca1_score)));
  const ca2 = Math.max(0, Math.min(40, Math.trunc(input.ca2_score)));
  const exam = Math.max(0, Math.min(100, Math.trunc(input.exam_score)));
  const total = ca1 + ca2 + exam;
  const { grade, remark } = computeGrade(total);

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const { error } = await client.from('student_scores').upsert(
    {
      school_id: schoolId,
      student_id: input.student_id,
      term_id: input.term_id,
      subject_id: input.subject_id,
      ca1_score: ca1,
      ca2_score: ca2,
      exam_score: exam,
      grade,
      remark,
      teacher_comment: sanitizePlainText(input.teacher_comment || '', 300),
      principal_comment: sanitizePlainText(input.principal_comment || '', 300),
    },
    { onConflict: 'school_id,student_id,term_id,subject_id' }
  );

  if (error) return { ok: false, error: { code: 'DB_ERROR', message: 'Could not save student score.' } };
  revalidatePath('/admin');
  return { ok: true, data: { total, grade } };
}

export async function saveAutoCommentBandAction(input: {
  id?: string;
  min_score: number;
  max_score: number;
  next_term_bill_note: string;
  class_teacher_comment: string;
  principal_comment: string;
}): Promise<ActionResult<{ saved: boolean }>> {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'editor'].includes(staff.role)) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Owner/Editor access required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  await client.from('result_auto_comments').upsert(
    {
      ...(input.id ? { id: input.id } : {}),
      school_id: schoolId,
      min_score: Math.max(0, Math.min(100, Math.trunc(input.min_score))),
      max_score: Math.max(0, Math.min(100, Math.trunc(input.max_score))),
      next_term_bill_note: sanitizePlainText(input.next_term_bill_note, 300),
      class_teacher_comment: sanitizePlainText(input.class_teacher_comment, 300),
      principal_comment: sanitizePlainText(input.principal_comment, 300),
    },
    { onConflict: 'school_id,min_score,max_score' }
  );

  revalidatePath('/admin');
  return { ok: true, data: { saved: true } };
}

export async function generateResultPinsAction(
  termId: string,
  count: number
): Promise<ActionResult<{ pins: string[] }>> {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'bursar'].includes(staff.role)) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Owner or Bursar required.' } };
  }

  const safeCount = Math.max(1, Math.min(50, Math.trunc(count)));
  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const rows = Array.from({ length: safeCount }, () => ({
    school_id: schoolId,
    term_id: termId,
    pin_code: `GTS-PIN-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    usage_count: 0,
    max_uses: 5,
    is_active: true,
  }));

  await client.from('result_access_pins').insert(rows);
  revalidatePath('/admin');
  return { ok: true, data: { pins: rows.map((r) => r.pin_code) } };
}

export async function toggleUseResultPinsAction(usePins: boolean): Promise<ActionResult<{ updated: boolean }>> {
  const staff = await getStaffContext();
  if (!staff || staff.role !== 'owner') {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Owner access required.' } };
  }
  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  await client.from('school_settings').update({ use_result_pins: usePins }).eq('school_id', schoolId);
  revalidatePath('/admin');
  revalidatePath(`/s/${staff.schoolSlug}/portal`);
  return { ok: true, data: { updated: true } };
}

export async function createCbtAssessmentAction(input: {
  title: string;
  kind: 'cbt' | 'assignment';
  class_name: string;
  subject_name: string;
  duration_minutes: number;
  questions: Array<{ prompt: string; options: [string, string, string, string]; correct_index: number }>;
}): Promise<ActionResult<{ id: string }>> {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'editor'].includes(staff.role)) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Teacher/Admin access required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const { data: assessment, error } = await client
    .from('cbt_assessments')
    .insert({
      school_id: schoolId,
      title: sanitizePlainText(input.title, 180),
      kind: input.kind,
      class_name: sanitizePlainText(input.class_name, 60),
      subject_name: sanitizePlainText(input.subject_name, 100),
      duration_minutes: Math.max(5, Math.min(240, Math.trunc(input.duration_minutes))),
      status: 'published',
      created_by: staff.userId,
    })
    .select('id')
    .single();

  if (error || !assessment) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Failed to create CBT assessment.' } };
  }

  if (input.questions.length > 0) {
    await client.from('cbt_questions').insert(
      input.questions.map((q, idx) => ({
        school_id: schoolId,
        assessment_id: assessment.id,
        prompt: sanitizePlainText(q.prompt, 1500),
        options: q.options,
        correct_index: q.correct_index,
        marks: 2,
        sort_order: idx + 1,
      }))
    );
  }

  revalidatePath('/admin');
  revalidatePath(`/s/${staff.schoolSlug}/portal`);
  return { ok: true, data: { id: String(assessment.id) } };
}

export async function createElearningLessonAction(input: {
  title: string;
  class_name: string;
  subject_name: string;
  content_body: string;
  video_url?: string;
  access_pin?: string;
}): Promise<ActionResult<{ id: string }>> {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'editor'].includes(staff.role)) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Teacher/Admin access required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const { data, error } = await client
    .from('elearning_lessons')
    .insert({
      school_id: schoolId,
      title: sanitizePlainText(input.title, 180),
      class_name: sanitizePlainText(input.class_name, 60),
      subject_name: sanitizePlainText(input.subject_name, 100),
      content_body: sanitizePlainText(input.content_body, 5000),
      video_url: sanitizePlainText(input.video_url || '', 300),
      access_pin: sanitizePlainText(input.access_pin || '', 24),
      watch_count: 0,
      status: 'published',
      created_by: staff.userId,
    })
    .select('id')
    .single();

  if (error || !data) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Could not publish e-learning lesson.' } };
  }

  revalidatePath('/admin');
  revalidatePath(`/s/${staff.schoolSlug}/portal`);
  return { ok: true, data: { id: String(data.id) } };
}

export async function recordAttendanceScanAction(input: {
  person_type: 'staff' | 'student';
  person_id: string;
  person_name: string;
  class_name: string;
  status: 'on_time' | 'late' | 'absent' | 'early_leaver';
  method?: 'qr' | 'manual' | 'offline_sync';
}): Promise<ActionResult<{ recorded: boolean }>> {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'editor'].includes(staff.role)) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Staff access required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const today = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();

  await client.from('attendance_logs').upsert(
    {
      school_id: schoolId,
      person_type: input.person_type,
      person_id: input.person_id,
      person_name: sanitizePlainText(input.person_name, 140),
      class_name: sanitizePlainText(input.class_name, 60),
      attendance_date: today,
      time_in: input.status === 'absent' ? null : nowIso,
      time_out: input.status === 'early_leaver' ? nowIso : null,
      status: input.status,
      method: input.method ?? 'qr',
      sync_status: 'synced',
    },
    { onConflict: 'school_id,person_type,person_id,attendance_date' }
  );

  revalidatePath('/admin');
  return { ok: true, data: { recorded: true } };
}

export async function addControlPanelItemAction(
  kind: 'class' | 'subject' | 'classroom',
  payload: { name: string; secondary?: string; section?: string }
): Promise<ActionResult<{ id: string }>> {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'editor'].includes(staff.role)) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Owner or Editor access required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  if (kind === 'class') {
    const { data } = await client
      .from('school_classes')
      .insert({
        school_id: schoolId,
        name: sanitizePlainText(payload.name, 60),
        section: sanitizePlainText(payload.secondary || 'Primary School (Basic 1–6)', 100),
        sort_order: 99,
      })
      .select('id')
      .single();
    revalidatePath('/admin');
    return { ok: true, data: { id: String(data?.id ?? '') } };
  }

  if (kind === 'subject') {
    const { data } = await client
      .from('subjects')
      .insert({
        school_id: schoolId,
        name: sanitizePlainText(payload.name, 100),
        code: sanitizePlainText(payload.secondary || payload.name.slice(0, 3).toUpperCase(), 12),
        section: sanitizePlainText(payload.section || 'All', 60),
      })
      .select('id')
      .single();
    revalidatePath('/admin');
    revalidatePath(`/s/${staff.schoolSlug}/portal`);
    return { ok: true, data: { id: String(data?.id ?? '') } };
  }

  const { data } = await client
    .from('classrooms')
    .insert({
      school_id: schoolId,
      name: sanitizePlainText(payload.name, 80),
      qr_code_token: `CLASS-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      active_teacher_name: '',
      active_subject: '',
    })
    .select('id')
    .single();
  revalidatePath('/admin');
  return { ok: true, data: { id: String(data?.id ?? '') } };
}

export async function updateTeacherPermissionsAction(
  staffProfileId: string,
  permissions: Record<string, unknown>
): Promise<ActionResult<{ updated: boolean }>> {
  const staff = await getStaffContext();
  if (!staff || staff.role !== 'owner') {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Owner access required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const { data: existingRow } = await client
    .from('staff_profiles')
    .select('permissions')
    .eq('id', staffProfileId)
    .eq('school_id', schoolId)
    .maybeSingle();

  const merged = {
    ...((existingRow?.permissions ?? {}) as Record<string, unknown>),
    ...permissions,
  };

  await client
    .from('staff_profiles')
    .update({ permissions: merged })
    .eq('id', staffProfileId)
    .eq('school_id', schoolId);

  revalidatePath('/admin');
  return { ok: true, data: { updated: true } };
}

export async function updatePortalTogglesAndBankAction(input: {
  bank_account_number: string;
  bank_name: string;
  ca1_max: number;
  ca2_max: number;
  exam_max: number;
  portal_toggles: PortalOtherToggles;
}): Promise<ActionResult<{ updated: boolean }>> {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'bursar'].includes(staff.role)) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Owner or Bursar required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  await client
    .from('school_settings')
    .update({
      bank_account_number: sanitizePlainText(input.bank_account_number, 30),
      bank_name: sanitizePlainText(input.bank_name, 100),
      ca1_max: Math.max(0, Math.min(100, Math.trunc(input.ca1_max))),
      ca2_max: Math.max(0, Math.min(100, Math.trunc(input.ca2_max))),
      exam_max: Math.max(0, Math.min(100, Math.trunc(input.exam_max))),
      portal_toggles: input.portal_toggles,
    })
    .eq('school_id', schoolId);

  revalidatePath('/admin');
  revalidatePath(`/s/${staff.schoolSlug}/portal`);
  return { ok: true, data: { updated: true } };
}

// --- BURSARY ACTIONS (DELEGATED STRICTLY TO LedgerService) ---

export async function createFeeStructureAction(input: {
  term_id: string;
  section: string;
  class_name: string;
  title: string;
  tuition_naira: number;
  levy_naira: number;
}): Promise<ActionResult<{ id: string }>> {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'bursar'].includes(staff.role)) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Owner or Bursar required.' } };
  }

  const res = await getLedgerService().createFeeStructure(staff.schoolId, staff.userId, {
    term_id: input.term_id,
    section: input.section,
    class_name: input.class_name,
    title: input.title,
    tuition_kobo: Math.round(input.tuition_naira * 100),
    levy_kobo: Math.round(input.levy_naira * 100),
  });
  revalidatePath('/admin');
  return res;
}

export async function generateTermInvoicesAction(termId: string): Promise<ActionResult<{ createdCount: number }>> {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'bursar'].includes(staff.role)) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Owner or Bursar required.' } };
  }

  const res = await getLedgerService().generateInvoicesForTerm(staff.schoolId, staff.userId, termId);
  revalidatePath('/admin');
  return res;
}

export async function recordCashPaymentAction(input: {
  invoice_id: string;
  amount_naira: number;
  payer_name: string;
  payer_phone: string;
  payment_method: 'cash' | 'bank_transfer' | 'pos';
  client_uuid?: string;
}) {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'bursar'].includes(staff.role)) {
    return { ok: false as const, error: { code: 'FORBIDDEN', message: 'Owner or Bursar required.' } };
  }

  const res = await getLedgerService().recordOfflineOrCashPayment(staff.schoolId, staff.userId, {
    invoice_id: input.invoice_id,
    amount_kobo: Math.round(input.amount_naira * 100),
    payer_name: input.payer_name,
    payer_phone: normalizeNigerianPhone(input.payer_phone),
    payment_method: input.payment_method,
    client_uuid: input.client_uuid,
  });
  revalidatePath('/admin');
  return res;
}

export async function recordExpenseAction(input: {
  category: ExpenseRow['category'];
  vendor_name: string;
  description: string;
  amount_naira: number;
  payment_method: 'cash' | 'bank_transfer' | 'pos';
  expense_date: string;
  client_uuid?: string;
}) {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'bursar'].includes(staff.role)) {
    return { ok: false as const, error: { code: 'FORBIDDEN', message: 'Owner or Bursar required.' } };
  }

  const res = await getLedgerService().recordExpense(staff.schoolId, staff.userId, {
    category: input.category,
    vendor_name: input.vendor_name,
    description: input.description,
    amount_kobo: Math.round(input.amount_naira * 100),
    payment_method: input.payment_method,
    expense_date: input.expense_date,
    client_uuid: input.client_uuid,
  });
  revalidatePath('/admin');
  return res;
}

export async function createRequisitionAction(input: {
  department: string;
  purpose: string;
  total_naira: number;
}) {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'bursar', 'editor'].includes(staff.role)) {
    return { ok: false as const, error: { code: 'FORBIDDEN', message: 'Staff access required.' } };
  }

  const res = await getLedgerService().createRequisition(staff.schoolId, staff.userId, {
    department: input.department,
    purpose: input.purpose,
    total_amount_kobo: Math.round(input.total_naira * 100),
  });
  revalidatePath('/admin');
  return res;
}

export async function reviewRequisitionAction(
  requisitionId: string,
  decision: 'approved' | 'rejected' | 'disbursed'
) {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'bursar'].includes(staff.role)) {
    return { ok: false as const, error: { code: 'FORBIDDEN', message: 'Owner or Bursar required.' } };
  }

  const res = await getLedgerService().reviewRequisition(staff.schoolId, staff.userId, requisitionId, decision);
  revalidatePath('/admin');
  return res;
}

export async function upsertInventoryAction(input: {
  sku: string;
  name: string;
  category: InventoryItemRow['category'];
  unit_cost_naira: number;
  selling_price_naira: number;
  quantity_on_hand: number;
  reorder_level: number;
}) {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'bursar'].includes(staff.role)) {
    return { ok: false as const, error: { code: 'FORBIDDEN', message: 'Owner or Bursar required.' } };
  }

  const res = await getLedgerService().upsertInventoryItem(staff.schoolId, staff.userId, {
    sku: input.sku,
    name: input.name,
    category: input.category,
    unit_cost_kobo: Math.round(input.unit_cost_naira * 100),
    selling_price_kobo: Math.round(input.selling_price_naira * 100),
    quantity_on_hand: input.quantity_on_hand,
    reorder_level: input.reorder_level,
  });
  revalidatePath('/admin');
  return res;
}

export async function saveAttendanceSecurityConfigAction(
  config: AttendanceSecurityConfig
): Promise<ActionResult<{ saved: boolean }>> {
  const staff = await getStaffContext();
  if (!staff || staff.role !== 'owner') {
    return {
      ok: false,
      error: { code: 'FORBIDDEN', message: 'School Owner role required to update attendance security.' },
    };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const { data: settingsRow } = await client
    .from('school_settings')
    .select('portal_toggles')
    .eq('school_id', schoolId)
    .maybeSingle();

  const existing = (settingsRow?.portal_toggles ?? {}) as Record<string, unknown>;
  const safeRadius = Math.max(30, Math.min(2000, Math.round(Number(config.geofence_radius_m) || 150)));
  const safeCutoff = /^\d{2}:\d{2}$/.test(config.cutoff_time_lagos) ? config.cutoff_time_lagos : '08:00';
  const hasCoords =
    typeof config.campus_lat === 'number' &&
    Number.isFinite(config.campus_lat) &&
    typeof config.campus_lng === 'number' &&
    Number.isFinite(config.campus_lng);

  const sanitized: AttendanceSecurityConfig = {
    campus_lat: hasCoords ? config.campus_lat : null,
    campus_lng: hasCoords ? config.campus_lng : null,
    geofence_radius_m: safeRadius,
    cutoff_time_lagos: safeCutoff,
    enforce_geofence: Boolean(config.enforce_geofence) && hasCoords,
    enforce_device_lock: Boolean(config.enforce_device_lock),
    require_rotating_qr: Boolean(config.require_rotating_qr),
    notify_parents_on_arrival: Boolean(config.notify_parents_on_arrival),
  };

  const { error } = await client
    .from('school_settings')
    .update({
      portal_toggles: {
        ...existing,
        attendance_config: sanitized,
      },
    })
    .eq('school_id', schoolId);

  if (error) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Failed to save attendance security settings.' } };
  }

  await writeAuditLog({
    schoolId,
    actorUserId: staff.userId,
    action: 'attendance.security_updated',
    targetTable: 'school_settings',
    targetId: schoolId,
    metadata: {
      enforce_geofence: sanitized.enforce_geofence,
      enforce_device_lock: sanitized.enforce_device_lock,
      require_rotating_qr: sanitized.require_rotating_qr,
    },
  });

  revalidatePath('/admin');
  return { ok: true, data: { saved: true } };
}

export async function resetStaffBoundDeviceAction(
  staffProfileId: string
): Promise<ActionResult<{ reset: boolean }>> {
  const staff = await getStaffContext();
  if (!staff || staff.role !== 'owner') {
    return {
      ok: false,
      error: { code: 'FORBIDDEN', message: 'School Owner role required to reset bound devices.' },
    };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const { data: profile } = await client
    .from('staff_profiles')
    .select('id, permissions')
    .eq('id', staffProfileId)
    .eq('school_id', schoolId)
    .maybeSingle();

  if (!profile) {
    return { ok: false, error: { code: 'NOT_FOUND', message: 'Staff profile not found.' } };
  }

  const perms = { ...((profile.permissions ?? {}) as Record<string, unknown>) };
  delete perms.bound_device_id;
  delete perms.bound_device_label;
  delete perms.bound_at;

  const { error } = await client
    .from('staff_profiles')
    .update({ permissions: perms })
    .eq('id', staffProfileId)
    .eq('school_id', schoolId);

  if (error) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Could not reset device lock.' } };
  }

  await writeAuditLog({
    schoolId,
    actorUserId: staff.userId,
    action: 'attendance.device_reset',
    targetTable: 'staff_profiles',
    targetId: staffProfileId,
  });

  revalidatePath('/admin');
  return { ok: true, data: { reset: true } };
}

export async function bulkMarkStudentAttendanceAction(
  entries: Array<{
    student_id: string;
    student_name: string;
    class_name: string;
    guardian_email?: string;
    status: 'on_time' | 'late' | 'absent';
  }>
): Promise<ActionResult<{ savedCount: number; notifiedCount: number }>> {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'editor'].includes(staff.role)) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Staff access required.' } };
  }

  if (entries.length === 0) {
    return { ok: true, data: { savedCount: 0, notifiedCount: 0 } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const { data: settingsRow } = await client
    .from('school_settings')
    .select('portal_toggles')
    .eq('school_id', schoolId)
    .maybeSingle();

  const config = extractAttendanceConfig(settingsRow?.portal_toggles);
  const { dateIso, timeLabel } = getLagosDateAndStatus(config.cutoff_time_lagos);
  const nowIso = new Date().toISOString();

  const { data: schRow } = await client
    .from('schools')
    .select('name')
    .eq('id', schoolId)
    .maybeSingle();
  const schoolName = String(schRow?.name ?? staff.schoolSlug);

  let savedCount = 0;
  let notifiedCount = 0;

  for (const entry of entries) {
    await client.from('attendance_logs').upsert(
      {
        school_id: schoolId,
        person_type: 'student',
        person_id: entry.student_id,
        person_name: sanitizePlainText(entry.student_name, 140),
        class_name: sanitizePlainText(entry.class_name, 60),
        attendance_date: dateIso,
        time_in: entry.status === 'absent' ? null : nowIso,
        status: entry.status,
        method: 'manual',
        sync_status: 'synced',
      },
      { onConflict: 'school_id,person_type,person_id,attendance_date' }
    );
    savedCount += 1;

    const gEmail = (entry.guardian_email ?? '').trim().toLowerCase();
    if (config.notify_parents_on_arrival && gEmail && entry.status !== 'absent') {
      await enqueueNotification({
        schoolId,
        channel: 'email',
        recipient: gEmail,
        template: 'student_arrival_alert',
        payload: {
          school_name: schoolName,
          school_slug: staff.schoolSlug,
          student_name: entry.student_name,
          class_name: entry.class_name,
          arrival_time: timeLabel,
          status_label: entry.status === 'on_time' ? 'On Time (Roll Call)' : 'Late (Roll Call)',
        },
        idempotencyKey: `arrival:${entry.student_id}:${dateIso}`,
        sendNow: true,
      });
      notifiedCount += 1;
    }
  }

  revalidatePath('/admin');
  return { ok: true, data: { savedCount, notifiedCount } };
}

export async function registerAuthorizedPickupAction(input: {
  student_id: string;
  guardian_name: string;
  relationship: string;
  phone: string;
}): Promise<ActionResult<{ id: string; pickup_pin: string }>> {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'editor'].includes(staff.role)) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Staff access required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const pin = String(crypto.randomInt(100000, 999999));

  const { data, error } = await client
    .from('authorized_pickups')
    .insert({
      school_id: schoolId,
      student_id: input.student_id,
      guardian_name: sanitizePlainText(input.guardian_name, 140),
      relationship: sanitizePlainText(input.relationship || 'Parent', 60),
      phone: normalizeNigerianPhone(input.phone || ''),
      pickup_pin: pin,
      is_active: true,
    })
    .select('id, pickup_pin')
    .single();

  if (error || !data) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Could not register pickup pass.' } };
  }

  revalidatePath('/admin');
  return { ok: true, data: { id: String(data.id), pickup_pin: String(data.pickup_pin) } };
}

const TRANSIT_LABELS: Record<string, string> = {
  boarded_morning: 'Boarded Morning Bus',
  arrived_school: 'Arrived at School',
  boarded_afternoon: 'Boarded Afternoon Bus',
  dropped_off: 'Dropped Off at Home Stop',
  pickup_verified: 'Released to Authorized Guardian',
};

export async function verifyPickupOrBusEventAction(input: {
  student_id: string;
  event_type: 'boarded_morning' | 'arrived_school' | 'boarded_afternoon' | 'dropped_off' | 'pickup_verified';
  bus_route?: string;
  pickup_pin?: string;
}): Promise<ActionResult<{ verified: boolean; pickup_person?: string; parent_notified: boolean }>> {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'editor'].includes(staff.role)) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Staff access required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const { data: student } = await client
    .from('students')
    .select('id, first_name, last_name, class_name, guardian_email')
    .eq('id', input.student_id)
    .eq('school_id', schoolId)
    .is('deleted_at', null)
    .maybeSingle();

  if (!student) {
    return { ok: false, error: { code: 'NOT_FOUND', message: 'Student not found.' } };
  }

  let pickupPerson = '';
  if (input.event_type === 'pickup_verified') {
    const cleanPin = (input.pickup_pin ?? '').trim();
    if (!cleanPin) {
      return { ok: false, error: { code: 'PIN_REQUIRED', message: 'Enter the 6-digit Authorized Pick-Up PIN.' } };
    }
    const { data: pass } = await client
      .from('authorized_pickups')
      .select('id, guardian_name, relationship')
      .eq('school_id', schoolId)
      .eq('student_id', student.id)
      .eq('pickup_pin', cleanPin)
      .eq('is_active', true)
      .maybeSingle();

    if (!pass) {
      return {
        ok: false,
        error: {
          code: 'INVALID_PIN',
          message: 'INVALID PICK-UP PIN — Do NOT release this child until verified with the parent!',
        },
      };
    }
    pickupPerson = `${String(pass.guardian_name)} (${String(pass.relationship)})`;
  }

  const studentName = `${String(student.first_name)} ${String(student.last_name)}`.trim();
  const routeLabel = sanitizePlainText(input.bus_route || 'School Gate', 80);

  const { error } = await client.from('bus_transit_logs').insert({
    school_id: schoolId,
    student_id: student.id,
    student_name: studentName,
    class_name: String(student.class_name),
    bus_route: routeLabel,
    event_type: input.event_type,
    pickup_person_name: pickupPerson,
    verified_by_name: staff.role === 'owner' ? 'School Owner' : 'Duty Staff',
  });

  if (error) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Could not log safety event.' } };
  }

  let parentNotified = false;
  const gEmail = String(student.guardian_email ?? '').trim().toLowerCase();
  if (gEmail) {
    const { data: schRow } = await client.from('schools').select('name').eq('id', schoolId).maybeSingle();
    const { timeLabel } = getLagosDateAndStatus('08:00');
    await enqueueNotification({
      schoolId,
      channel: 'email',
      recipient: gEmail,
      template: 'bus_transit_alert',
      payload: {
        school_name: String(schRow?.name ?? staff.schoolSlug),
        school_slug: staff.schoolSlug,
        student_name: studentName,
        class_name: String(student.class_name),
        bus_route: routeLabel,
        event_label: TRANSIT_LABELS[input.event_type] ?? input.event_type,
        event_time: timeLabel,
        pickup_person: pickupPerson,
      },
      idempotencyKey: `transit:${student.id}:${input.event_type}:${Date.now()}`,
      sendNow: true,
    });
    parentNotified = true;
  }

  revalidatePath('/admin');
  return { ok: true, data: { verified: true, pickup_person: pickupPerson, parent_notified: parentNotified } };
}

export async function sendFeeRemindersAction(): Promise<ActionResult<{ sent: number }>> {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'bursar'].includes(staff.role)) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Owner or Bursar role required.' } };
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const { data: invoices } = await client
    .from('invoices')
    .select('id, student_id, invoice_number, balance_kobo, due_date')
    .eq('school_id', schoolId)
    .in('status', ['issued', 'partially_paid'])
    .gt('balance_kobo', 0)
    .limit(100);

  if (!invoices || invoices.length === 0) {
    return { ok: true, data: { sent: 0 } };
  }

  const { data: schRow } = await client.from('schools').select('name').eq('id', schoolId).maybeSingle();
  const schoolName = String(schRow?.name ?? staff.schoolSlug);
  const dateStamp = new Date().toISOString().slice(0, 10);
  let sent = 0;

  for (const inv of invoices) {
    const { data: stu } = await client
      .from('students')
      .select('first_name, last_name, guardian_email')
      .eq('id', inv.student_id)
      .eq('school_id', schoolId)
      .maybeSingle();

    const email = String(stu?.guardian_email ?? '').trim().toLowerCase();
    if (!email) continue;

    const { data: dva } = await client
      .from('student_virtual_accounts')
      .select('bank_name, account_number, account_name')
      .eq('school_id', schoolId)
      .eq('student_id', inv.student_id)
      .maybeSingle();

    const balNaira = Number(inv.balance_kobo ?? 0) / 100;
    const balanceFormatted = `₦${balNaira.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;

    await enqueueNotification({
      schoolId,
      channel: 'email',
      recipient: email,
      template: 'fee_reminder',
      payload: {
        school_name: schoolName,
        school_slug: staff.schoolSlug,
        student_name: `${String(stu?.first_name ?? '')} ${String(stu?.last_name ?? '')}`.trim() || 'Student',
        invoice_number: String(inv.invoice_number ?? ''),
        balance_formatted: balanceFormatted,
        due_date: String(inv.due_date ?? ''),
        dva_bank: String(dva?.bank_name ?? ''),
        dva_account: String(dva?.account_number ?? ''),
        dva_name: String(dva?.account_name ?? ''),
      },
      idempotencyKey: `fee_reminder:${inv.id}:${dateStamp}`,
      sendNow: true,
    });
    sent += 1;
  }

  return { ok: true, data: { sent } };
}

export async function saveStudentTraitsAction(input: {
  student_id: string;
  term_id?: string | null;
  punctuality: number;
  neatness: number;
  leadership: number;
  handwriting: number;
  sports: number;
  conduct: number;
}): Promise<ActionResult<{ saved: boolean }>> {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'editor'].includes(staff.role)) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Staff access required.' } };
  }

  const clamp = (n: number) => Math.max(1, Math.min(5, Math.round(Number(n) || 4)));
  const { client, schoolId } = await getDbForSchool(staff.schoolId);

  let termId = input.term_id || null;
  if (!termId) {
    const { data: currTerm } = await client
      .from('terms')
      .select('id')
      .eq('school_id', schoolId)
      .eq('is_current', true)
      .maybeSingle();
    termId = currTerm?.id ? String(currTerm.id) : null;
  }

  const payload = {
    school_id: schoolId,
    student_id: input.student_id,
    term_id: termId,
    punctuality: clamp(input.punctuality),
    neatness: clamp(input.neatness),
    leadership: clamp(input.leadership),
    handwriting: clamp(input.handwriting),
    sports: clamp(input.sports),
    conduct: clamp(input.conduct),
    updated_at: new Date().toISOString(),
  };

  const { error } = await client
    .from('student_term_traits')
    .upsert(payload, { onConflict: 'school_id,student_id,term_id' });

  if (error) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Could not save psychomotor/affective ratings.' } };
  }

  revalidatePath('/admin');
  revalidatePath(`/s/${staff.schoolSlug}/portal`);
  return { ok: true, data: { saved: true } };
}

export async function updateStaffBirthdayAction(
  staffProfileId: string,
  dateOfBirth: string | null
): Promise<ActionResult<{ saved: boolean }>> {
  const staff = await getStaffContext();
  if (!staff) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Sign in required.' } };
  }
  const { client, schoolId } = await getDbForSchool(staff.schoolId);

  // Owners/SuperAdmins can update any staff member in their school; other staff can update only their own record.
  if (staff.role !== 'owner' && !staff.isSuperAdmin) {
    const { data: ownRow } = await client
      .from('staff_profiles')
      .select('id, user_id')
      .eq('id', staffProfileId)
      .eq('school_id', schoolId)
      .maybeSingle();
    if (!ownRow || String(ownRow.user_id ?? '') !== staff.userId) {
      return { ok: false, error: { code: 'FORBIDDEN', message: 'You can only update your own date of birth.' } };
    }
  }

  const dob = normalizeIsoDateOrNull(dateOfBirth);
  const { error } = await client
    .from('staff_profiles')
    .update({ date_of_birth: dob, updated_at: new Date().toISOString() })
    .eq('id', staffProfileId)
    .eq('school_id', schoolId);

  if (error) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Could not save staff date of birth.' } };
  }

  revalidatePath('/admin');
  revalidatePath(`/s/${staff.schoolSlug}`, 'layout');
  return { ok: true, data: { saved: true } };
}

export async function updateMyStaffBirthdayAction(
  dateOfBirth: string | null
): Promise<ActionResult<{ saved: boolean }>> {
  const staff = await getStaffContext();
  if (!staff) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Sign in required.' } };
  }
  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const dob = normalizeIsoDateOrNull(dateOfBirth);

  const { error } = await client
    .from('staff_profiles')
    .update({ date_of_birth: dob, updated_at: new Date().toISOString() })
    .eq('school_id', schoolId)
    .eq('user_id', staff.userId);

  if (error) {
    return { ok: false, error: { code: 'DB_ERROR', message: 'Could not save your date of birth.' } };
  }

  revalidatePath('/admin');
  revalidatePath(`/s/${staff.schoolSlug}`, 'layout');
  return { ok: true, data: { saved: true } };
}

export async function sendManualBirthdayGreetingAction(input: {
  recipientEmail: string;
  celebrantName: string;
  roleLabel: string;
}): Promise<ActionResult<{ sent: boolean }>> {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'editor', 'bursar'].includes(staff.role)) {
    return { ok: false, error: { code: 'FORBIDDEN', message: 'Staff access required.' } };
  }

  const cleanEmail = input.recipientEmail.trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: { code: 'INVALID_EMAIL', message: 'No valid email address on file for this celebrant.' } };
  }

  const todayYear = new Date().getUTCFullYear();
  await enqueueNotification({
    schoolId: staff.schoolId,
    channel: 'email',
    recipient: cleanEmail,
    template: 'birthday_greeting',
    payload: {
      school_name: staff.schoolName,
      school_slug: staff.schoolSlug,
      celebrant_name: sanitizePlainText(input.celebrantName, 120),
      role_label: sanitizePlainText(input.roleLabel, 80),
    },
    idempotencyKey: `birthday_manual:${staff.schoolId}:${cleanEmail}:${todayYear}`,
    sendNow: true,
  });

  await writeAuditLog({
    schoolId: staff.schoolId,
    actorUserId: staff.userId,
    action: 'birthday.greeting_sent',
    targetTable: 'notifications_outbox',
    targetId: cleanEmail,
  });

  return { ok: true, data: { sent: true } };
}
