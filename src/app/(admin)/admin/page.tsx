import { getStaffContext, getPendingStaffStatus } from '@/lib/auth/session';
import { getDbForSchool } from '@/lib/tenant/db';
import { isLocalPreviewMode } from '@/lib/tenant/local-preview';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { getLedgerService } from '@/lib/ledger';
import { getPublicAssetUrl } from '@/lib/tenant/resolve';
import { sanitizeStudentRowForClient } from '@/lib/students/standards';
import { computeSchoolBirthdays } from '@/lib/birthdays';
import { StaffLoginCard, type SchoolOption } from '@/components/admin/StaffLoginCard';
import { PendingApprovalCard } from '@/components/admin/PendingApprovalCard';
import {
  StaffAdminClient,
  type ApplicationRow,
  type ContactMessageRow,
  type GalleryItemRow,
} from '@/components/admin/StaffAdminClient';
import type { Notice, SchoolSettings } from '@/types/database';
import type { LedgerPaymentRow, StudentRow } from '@/lib/ledger/types';
import type { ClassSpec } from '@/components/admin/SchoolPortalTab';
import type {
  AttendanceLogView,
  ClassroomView,
  StaffProfileView,
} from '@/components/admin/AttendanceReportsTab';

export const dynamic = 'force-dynamic';

export default async function StaffAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ school?: string }>;
}) {
  const { school: requestedSlug } = await searchParams;
  const localPreview = isLocalPreviewMode();
  const staff = await getStaffContext(requestedSlug);

  if (!staff) {
    const pending = await getPendingStaffStatus();
    if (pending) {
      return (
        <div className="min-h-screen bg-[#faf7f0] px-4 py-16">
          <PendingApprovalCard info={pending} />
        </div>
      );
    }

    let schools: SchoolOption[] = [];
    if (!localPreview) {
      try {
        const admin = createSupabaseAdminClient();
        const { data } = await admin
          .from('schools')
          .select('id, name, slug')
          .in('status', ['active', 'trial'])
          .order('name', { ascending: true })
          .limit(100);
        schools = (data ?? []) as SchoolOption[];
      } catch {
        schools = [];
      }
    }

    return (
      <div className="min-h-screen bg-[#faf7f0] px-4 py-16">
        <StaffLoginCard
          localPreviewAvailable={localPreview}
          allowStaffSignup={!localPreview}
          schools={schools}
        />
      </div>
    );
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const ledger = getLedgerService();

  const [
    settingsRes,
    classesRes,
    subjectsRes,
    studentsRes,
    staffProfilesRes,
    classroomsRes,
    attendanceRes,
    autoCommentsRes,
    pinsRes,
    cbtRes,
    elearningRes,
    noticesRes,
    appsRes,
    galleryRes,
    contactRes,
    paymentsRes,
    sessionsTermsRes,
    summaryRes,
    feeStructuresRes,
    invoicesRes,
    expensesRes,
    requisitionsRes,
    inventoryRes,
    pickupsRes,
    busLogsRes,
    dvaRes,
    allScoresRes,
    toursRes,
    crmLeadsRes,
    schoolMetaRes,
    subsRes,
    leadershipRes,
  ] = await Promise.all([
    client
      .from('school_settings')
      .select('*')
      .eq('school_id', schoolId)
      .single(),
    client
      .from('school_classes')
      .select('id, name, section')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true })
      .limit(50),
    client
      .from('subjects')
      .select('id, name, code')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .order('name', { ascending: true })
      .limit(50),
    client
      .from('students')
      .select('*')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .order('class_name', { ascending: true })
      .limit(300),
    client
      .from('staff_profiles')
      .select('id, user_id, full_name, role_title, phone, date_of_birth, permissions, performance_rating')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .limit(100),
    client
      .from('classrooms')
      .select('id, name, qr_code_token, active_teacher_name, active_subject, last_scan_at')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .limit(50),
    client
      .from('attendance_logs')
      .select('id, person_type, person_id, person_name, class_name, attendance_date, time_in, time_out, status, method')
      .eq('school_id', schoolId)
      .order('attendance_date', { ascending: false })
      .limit(100),
    client
      .from('result_auto_comments')
      .select('id, min_score, max_score, next_term_bill_note, class_teacher_comment, principal_comment')
      .eq('school_id', schoolId)
      .order('min_score', { ascending: true })
      .limit(20),
    client
      .from('result_access_pins')
      .select('id, pin_code, usage_count, max_uses, is_active')
      .eq('school_id', schoolId)
      .limit(50),
    client
      .from('cbt_assessments')
      .select('id, title, kind, class_name, subject_name, duration_minutes')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .limit(50),
    client
      .from('elearning_lessons')
      .select('id, title, class_name, subject_name, access_pin, watch_count')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .limit(50),
    client
      .from('notices')
      .select('id, school_id, title, body, category, status, pinned, event_date, published_at, created_at')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(50),
    client
      .from('admission_applications')
      .select('id, application_number, student_first_name, student_last_name, section, class_applying, parent_name, parent_phone, status, staff_notes, created_at')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(50),
    client
      .from('gallery_images')
      .select('id, title, caption, category, media_type, storage_path, external_url, is_featured, created_at')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(50),
    client
      .from('contact_messages')
      .select('id, full_name, email, phone, subject, message, status, created_at')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(50),
    client
      .from('payments')
      .select('*')
      .eq('school_id', schoolId)
      .order('created_at', { ascending: false })
      .limit(100),
    ledger.listSessionsAndTerms(schoolId),
    ledger.getSummary(schoolId),
    ledger.listFeeStructures(schoolId),
    ledger.listInvoices(schoolId),
    ledger.listExpenses(schoolId),
    ledger.listRequisitions(schoolId),
    ledger.listInventory(schoolId),
    client
      .from('authorized_pickups')
      .select('id, student_id, guardian_name, relationship, phone, pickup_pin, is_active, created_at')
      .eq('school_id', schoolId)
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(100),
    client
      .from('bus_transit_logs')
      .select('id, student_id, student_name, class_name, bus_route, event_type, pickup_person_name, verified_by_name, logged_at')
      .eq('school_id', schoolId)
      .order('logged_at', { ascending: false })
      .limit(100),
    client
      .from('student_virtual_accounts')
      .select('id, student_id, bank_name, account_number, account_name, provider')
      .eq('school_id', schoolId)
      .limit(200),
    client
      .from('student_scores')
      .select('student_id, subject_id, ca1_score, ca2_score, exam_score, total_score')
      .eq('school_id', schoolId)
      .limit(1000),
    client
      .from('campus_tours')
      .select('id, parent_name, parent_email, parent_phone, preferred_date, preferred_time, section_interest, notes, status, created_at')
      .eq('school_id', schoolId)
      .order('preferred_date', { ascending: false })
      .limit(50),
    client
      .from('crm_leads')
      .select('id, email, full_name, phone, date_of_birth, segment, tags, stage, source, last_activity_at')
      .eq('school_id', schoolId)
      .order('last_activity_at', { ascending: false })
      .limit(200),
    client
      .from('schools')
      .select('status, trial_ends_at, renews_on, timezone')
      .eq('id', schoolId)
      .maybeSingle(),
    client
      .from('platform_subscriptions')
      .select('id, reference, amount_kobo, student_count, teacher_count, campus_count, ai_credit_pack, status, paid_at, billing_period_end, created_at')
      .eq('school_id', schoolId)
      .order('created_at', { ascending: false })
      .limit(30),
    client
      .from('leadership_profiles')
      .select('id, full_name, title, email, date_of_birth, photo_path')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .limit(50),
  ]);

  const sanitizedStudents: StudentRow[] = ((studentsRes.data ?? []) as Array<Record<string, unknown>>).map(
    (row) => sanitizeStudentRowForClient(row, getPublicAssetUrl((row.photo_path as string | null) ?? null))
  );

  const staffProfilesMapped: StaffProfileView[] = ((staffProfilesRes.data ?? []) as Array<Record<string, unknown>>).map(
    (sp) => {
      const perms = (sp.permissions ?? {}) as Record<string, unknown>;
      return {
        id: String(sp.id ?? ''),
        full_name: String(sp.full_name ?? ''),
        role_title: String(sp.role_title ?? ''),
        phone: String(sp.phone ?? ''),
        date_of_birth: (sp.date_of_birth as string | null) ?? null,
        email: typeof perms.email === 'string' ? perms.email : '',
        permissions: perms,
        performance_rating: Number(sp.performance_rating ?? 0),
      };
    }
  );

  const myStaffRecord = ((staffProfilesRes.data ?? []) as Array<Record<string, unknown>>).find(
    (sp) => String(sp.user_id ?? '') === staff.userId
  );
  const myStaffDob = (myStaffRecord?.date_of_birth as string | null) ?? null;

  const schoolTimezone = String(
    (schoolMetaRes.data as { timezone?: string | null } | null)?.timezone ?? 'Africa/Lagos'
  );
  const schoolBirthdays = computeSchoolBirthdays({
    timezone: schoolTimezone,
    students: sanitizedStudents,
    staffProfiles: staffProfilesMapped,
    leadershipProfiles: ((leadershipRes.data ?? []) as Array<Record<string, unknown>>).map((l) => ({
      id: String(l.id ?? ''),
      full_name: String(l.full_name ?? ''),
      title: String(l.title ?? ''),
      email: String(l.email ?? ''),
      date_of_birth: (l.date_of_birth as string | null) ?? null,
      photo_url: getPublicAssetUrl((l.photo_path as string | null) ?? null),
    })),
    crmLeads: ((crmLeadsRes.data ?? []) as Array<Record<string, unknown>>).map((lead) => ({
      id: String(lead.id ?? ''),
      full_name: String(lead.full_name ?? ''),
      email: String(lead.email ?? ''),
      phone: String(lead.phone ?? ''),
      segment: String(lead.segment ?? ''),
      date_of_birth: (lead.date_of_birth as string | null) ?? null,
    })),
  });

  return (
    <div className="min-h-screen bg-[#faf7f0] px-4 py-8">
      <div className="mx-auto max-w-6xl">
        <StaffAdminClient
          schoolId={staff.schoolId}
          schoolSlug={staff.schoolSlug}
          schoolName={staff.schoolName}
          role={staff.role}
          localPreview={localPreview}
          settings={settingsRes.data as SchoolSettings}
          classes={(classesRes.data ?? []) as ClassSpec[]}
          subjects={(subjectsRes.data ?? []) as Array<{ id: string; name: string; code: string }>}
          students={sanitizedStudents}
          staffProfiles={staffProfilesMapped}
          schoolBirthdays={schoolBirthdays}
          myStaffDob={myStaffDob}
          classrooms={(classroomsRes.data ?? []) as ClassroomView[]}
          attendanceLogs={(attendanceRes.data ?? []) as AttendanceLogView[]}
          terms={sessionsTermsRes.ok ? sessionsTermsRes.data.terms : []}
          autoComments={(autoCommentsRes.data ?? []) as Array<{
            id: string;
            min_score: number;
            max_score: number;
            next_term_bill_note: string;
            class_teacher_comment: string;
            principal_comment: string;
          }>}
          pins={(pinsRes.data ?? []) as Array<{ id: string; pin_code: string; usage_count: number; max_uses: number; is_active: boolean }>}
          cbtAssessments={(cbtRes.data ?? []) as Array<{ id: string; title: string; kind: string; class_name: string; subject_name: string; duration_minutes: number }>}
          elearningLessons={(elearningRes.data ?? []) as Array<{ id: string; title: string; class_name: string; subject_name: string; access_pin: string; watch_count: number }>}
          bursarySummary={
            summaryRes.ok
              ? summaryRes.data
              : {
                  expected_kobo: 0,
                  collected_kobo: 0,
                  outstanding_kobo: 0,
                  expenses_kobo: 0,
                  net_balance_kobo: 0,
                  open_invoices_count: 0,
                  low_stock_count: 0,
                }
          }
          feeStructures={feeStructuresRes.ok ? feeStructuresRes.data : []}
          invoices={invoicesRes.ok ? invoicesRes.data : []}
          payments={(paymentsRes.data ?? []) as LedgerPaymentRow[]}
          expenses={expensesRes.ok ? expensesRes.data : []}
          requisitions={requisitionsRes.ok ? requisitionsRes.data : []}
          inventory={inventoryRes.ok ? inventoryRes.data : []}
          notices={(noticesRes.data ?? []) as Notice[]}
          applications={(appsRes.data ?? []) as ApplicationRow[]}
          galleryItems={(galleryRes.data ?? []) as GalleryItemRow[]}
          contactMessages={(contactRes.data ?? []) as ContactMessageRow[]}
          authorizedPickups={(pickupsRes.data ?? []) as Array<{ id: string; student_id: string; guardian_name: string; relationship: string; phone: string; pickup_pin: string }>}
          busLogs={(busLogsRes.data ?? []) as Array<{ id: string; student_id: string; student_name: string; class_name: string; bus_route: string; event_type: string; pickup_person_name: string; logged_at: string }>}
          virtualAccounts={(dvaRes.data ?? []) as Array<{ id: string; student_id: string; bank_name: string; account_number: string; account_name: string; provider: string }>}
          allScores={(allScoresRes.data ?? []) as Array<{ student_id: string; subject_id: string; ca1_score: number; ca2_score: number; exam_score: number; total_score: number | null }>}
          campusTours={(toursRes.data ?? []) as Array<{ id: string; parent_name: string; parent_email: string; parent_phone: string; preferred_date: string; preferred_time: string; section_interest: string; notes: string; status: string }>}
          crmLeads={(crmLeadsRes.data ?? []) as Array<{ id: string; email: string; full_name: string; phone: string; segment: string; tags: string[]; stage: string; source: string; last_activity_at: string }>}
          schoolBilling={{
            status: String((schoolMetaRes.data as { status?: string } | null)?.status ?? 'active'),
            trial_ends_at: (schoolMetaRes.data as { trial_ends_at?: string | null } | null)?.trial_ends_at ?? null,
            renews_on: (schoolMetaRes.data as { renews_on?: string | null } | null)?.renews_on ?? null,
            isSuperAdmin: Boolean(staff.isSuperAdmin),
          }}
          subscriptions={(subsRes.data ?? []) as Array<{ id: string; reference: string; amount_kobo: number; student_count: number; teacher_count: number; campus_count: number; ai_credit_pack: string; status: string; paid_at: string | null; billing_period_end: string | null; created_at: string }>}
        />
      </div>
    </div>
  );
}
