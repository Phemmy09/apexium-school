'use client';

import { useState } from 'react';
import Link from 'next/link';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import {
  createNoticeAction,
  softDeleteNoticeAction,
  updateApplicationStatusAction,
  createGalleryItemAction,
  softDeleteGalleryItemAction,
  resolveContactMessageAction,
  enrollAdmittedApplicantAction,
  sendOfferLetterEmailAction,
  updateCampusTourStatusAction,
} from '@/app/actions/admin';
import { getPublicAssetUrl } from '@/lib/tenant/assets';
import { buildWhatsAppUrl, formatLagosDate } from '@/lib/format';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChangePasswordModal } from '@/components/auth/ChangePasswordModal';
import { PwaInstallPrompt } from '@/components/pwa/PwaInstallPrompt';
import { SchoolPortalTab, type ClassSpec } from '@/components/admin/SchoolPortalTab';
import { ResultsAndCbtTab } from '@/components/admin/ResultsAndCbtTab';
import {
  AttendanceReportsTab,
  type AttendanceLogView,
  type ClassroomView,
  type StaffProfileView,
} from '@/components/admin/AttendanceReportsTab';
import {
  PickupAndBusPanel,
  type AuthorizedPickupView,
  type BusTransitLogView,
} from '@/components/admin/PickupAndBusPanel';
import { BursaryLedgerTab } from '@/components/admin/BursaryLedgerTab';
import {
  VirtualAccountsPanel,
  type VirtualAccountView,
} from '@/components/admin/VirtualAccountsPanel';
import {
  BroadsheetAndTraitsPanel,
  type ScoreMatrixRow,
} from '@/components/admin/BroadsheetAndTraitsPanel';
import { CrmLeadsPanel, type CrmLeadView } from '@/components/admin/CrmLeadsPanel';
import { BillingPlanTab, type SubscriptionHistoryRow } from '@/components/admin/BillingPlanTab';
import { ExecutiveBriefAndChecklist } from '@/components/admin/ExecutiveBriefAndChecklist';
import { BirthdaysCelebrationPanel } from '@/components/admin/BirthdaysCelebrationPanel';
import type { SchoolBirthdaysSummary } from '@/lib/birthdays';
import {
  extractSavedBillingPlan,
  extractSavedRegionCurrency,
  getTrialBillingState,
  SUBSCRIPTION_TIERS,
} from '@/lib/billing/pricing';
import {
  formatRegionalTierPrice,
  getRegionProfileByCountry,
} from '@/lib/geo/region';
import { AiAssistantTab, ControlPanelTab } from '@/components/admin/AiAndControlPanelTab';
import type { Notice, SchoolRole, SchoolSettings } from '@/types/database';
import type {
  BursarySummaryMetrics,
  ExpenseRow,
  FeeStructureRow,
  InventoryItemRow,
  InvoiceRow,
  LedgerPaymentRow,
  RequisitionRow,
  StudentRow,
  TermRow,
} from '@/lib/ledger/types';

export interface ApplicationRow {
  id: string;
  application_number: string;
  student_first_name: string;
  student_last_name: string;
  section: string;
  class_applying: string;
  parent_name: string;
  parent_phone: string;
  status: string;
  staff_notes: string;
  created_at: string;
}

export interface GalleryItemRow {
  id: string;
  title: string;
  caption: string;
  category: string;
  media_type: 'image' | 'video';
  storage_path: string | null;
  external_url: string | null;
  is_featured: boolean;
  created_at: string;
}

export interface ContactMessageRow {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  status: string;
  created_at: string;
}

export function StaffAdminClient({
  schoolId,
  schoolSlug,
  schoolName,
  role,
  localPreview,
  settings,
  classes,
  subjects,
  students,
  staffProfiles,
  classrooms,
  attendanceLogs,
  terms,
  autoComments,
  pins,
  cbtAssessments,
  elearningLessons,
  bursarySummary,
  feeStructures,
  invoices,
  payments,
  expenses,
  requisitions,
  inventory,
  notices,
  applications,
  galleryItems,
  contactMessages,
  authorizedPickups = [],
  busLogs = [],
  virtualAccounts = [],
  allScores = [],
  campusTours = [],
  crmLeads = [],
  schoolBilling = { status: 'active', trial_ends_at: null, renews_on: null, isSuperAdmin: false },
  subscriptions = [],
  schoolBirthdays,
  myStaffDob = null,
}: {
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
  role: SchoolRole;
  localPreview: boolean;
  settings: SchoolSettings;
  classes: ClassSpec[];
  subjects: Array<{ id: string; name: string; code: string }>;
  students: StudentRow[];
  staffProfiles: StaffProfileView[];
  classrooms: ClassroomView[];
  attendanceLogs: AttendanceLogView[];
  terms: TermRow[];
  autoComments: Array<{
    id: string;
    min_score: number;
    max_score: number;
    next_term_bill_note: string;
    class_teacher_comment: string;
    principal_comment: string;
  }>;
  pins: Array<{ id: string; pin_code: string; usage_count: number; max_uses: number; is_active: boolean }>;
  cbtAssessments: Array<{ id: string; title: string; kind: string; class_name: string; subject_name: string; duration_minutes: number }>;
  elearningLessons: Array<{ id: string; title: string; class_name: string; subject_name: string; access_pin: string; watch_count: number }>;
  bursarySummary: BursarySummaryMetrics;
  feeStructures: FeeStructureRow[];
  invoices: InvoiceRow[];
  payments: LedgerPaymentRow[];
  expenses: ExpenseRow[];
  requisitions: RequisitionRow[];
  inventory: InventoryItemRow[];
  notices: Notice[];
  applications: ApplicationRow[];
  galleryItems: GalleryItemRow[];
  contactMessages: ContactMessageRow[];
  authorizedPickups?: AuthorizedPickupView[];
  busLogs?: BusTransitLogView[];
  virtualAccounts?: VirtualAccountView[];
  allScores?: ScoreMatrixRow[];
  campusTours?: Array<{
    id: string;
    parent_name: string;
    parent_email: string;
    parent_phone: string;
    preferred_date: string;
    preferred_time: string;
    section_interest: string;
    notes: string;
    status: string;
  }>;
  crmLeads?: CrmLeadView[];
  schoolBilling?: {
    status: string;
    trial_ends_at: string | null;
    renews_on: string | null;
    isSuperAdmin: boolean;
  };
  subscriptions?: SubscriptionHistoryRow[];
  schoolBirthdays?: SchoolBirthdaysSummary;
  myStaffDob?: string | null;
}) {
  const billingState = getTrialBillingState(schoolBilling);
  const savedPlan = extractSavedBillingPlan(settings.portal_toggles);
  const savedRegion = extractSavedRegionCurrency(settings.portal_toggles);
  const savedRegionProfile = getRegionProfileByCountry(savedRegion.countryCode, {
    timezone: savedRegion.timezone,
  });
  const savedTierSpec = SUBSCRIPTION_TIERS[savedPlan.tierId];
  const savedPlanPriceLabel = `${formatRegionalTierPrice(
    { ...savedRegionProfile, currency: savedRegion.currencyCode },
    savedPlan.tierId,
    savedPlan.cycle
  )}/${savedPlan.cycle === 'annual' ? 'year' : 'month'}`;
  const effectiveLocked = billingState.isLocked && !schoolBilling.isSuperAdmin;
  const defaultTab: 'portal' | 'results' | 'cbt' | 'attendance' | 'bursary' | 'ai' | 'website' | 'control' | 'billing' =
    effectiveLocked ? 'billing' : role === 'bursar' ? 'bursary' : 'portal';
  const [tab, setTab] = useState<
    'portal' | 'results' | 'cbt' | 'attendance' | 'bursary' | 'ai' | 'website' | 'control' | 'billing'
  >(defaultTab);

  const todayIso = new Date().toISOString().slice(0, 10);
  const todayCheckIns = attendanceLogs.filter(
    (l) => l.attendance_date === todayIso && l.status !== 'absent'
  ).length;
  const pendingAdmissions = applications.filter((a) => a.status === 'pending').length;
  const scheduledTours = campusTours.filter((t) => t.status === 'scheduled').length;

  const allNavTabs: Array<{ id: typeof tab; label: string; roles: Array<SchoolRole | 'super'> }> = [
    { id: 'portal', label: 'School Portal', roles: ['owner', 'editor', 'bursar', 'viewer'] },
    { id: 'results', label: 'Process Results & PINs', roles: ['owner', 'editor', 'viewer'] },
    { id: 'cbt', label: 'CBT & e-Learning', roles: ['owner', 'editor', 'viewer'] },
    { id: 'attendance', label: 'Attendance & Safety', roles: ['owner', 'editor', 'bursar', 'viewer'] },
    { id: 'bursary', label: 'Bursary & Accounts', roles: ['owner', 'bursar'] },
    { id: 'ai', label: 'AI Teaching Assistant', roles: ['owner', 'editor'] },
    { id: 'website', label: 'Website, Admissions & CRM', roles: ['owner', 'editor', 'bursar'] },
    { id: 'control', label: 'Control Panel', roles: ['owner'] },
    { id: 'billing', label: 'Billing & Plan', roles: ['owner'] },
  ];
  const visibleTabs = schoolBilling.isSuperAdmin
    ? allNavTabs
    : allNavTabs.filter((t) => t.roles.includes(role));
  const [feedback, setFeedback] = useState('');
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);

  async function handleLogout() {
    if (localPreview) {
      await fetch('/api/admin/local-login', { method: 'DELETE' });
    } else {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
    }
    window.location.reload();
  }

  async function handleCreateNotice(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback('');
    const fd = new FormData(e.currentTarget);
    const res = await createNoticeAction({
      title: String(fd.get('title') ?? ''),
      body: String(fd.get('body') ?? ''),
      category: String(fd.get('category') ?? 'general'),
      status: 'published',
      pinned: fd.get('pinned') === 'on',
      event_date: String(fd.get('event_date') ?? '') || null,
    });
    if (!res.ok) {
      setFeedback(res.error.message);
      return;
    }
    window.location.reload();
  }

  const canWrite = role === 'owner' || role === 'editor' || role === 'bursar';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-slate-950 text-white p-5 border border-amber-500/40">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="gold">Role: {role}</Badge>
            {localPreview && <Badge variant="emerald">Local Preview</Badge>}
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-amber-300 mt-1">
            {schoolName} — School OS &amp; Admin
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/s/${schoolSlug}`}
            className="rounded-lg border border-amber-400/50 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-white/10"
          >
            Public Website ↗
          </Link>
          <Link
            href={`/s/${schoolSlug}/portal`}
            className="rounded-lg border border-white/25 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
          >
            Parent/Student Portal ↗
          </Link>
          <Button variant="outline" size="sm" onClick={() => setPasswordOpen(true)}>
            Change Password
          </Button>
          <Button variant="outline" size="sm" onClick={handleLogout}>
            Sign Out
          </Button>
        </div>
      </div>

      {/* 90-Day Trial Countdown / Renewal Banner */}
      {billingState.phase === 'trial_active' && (
        <div className="rounded-xl border border-amber-400 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
          <span>
            <strong>
              90-Day Free Trial Active on {savedTierSpec.name} Plan ({savedPlan.cycle}):
            </strong>{' '}
            {billingState.daysLeft} day(s) remaining with full feature access (then{' '}
            <strong>{savedPlanPriceLabel}</strong>).
          </span>
          <button
            type="button"
            onClick={() => setTab('billing')}
            className="rounded-lg bg-slate-950 px-3 py-1.5 font-bold text-amber-300 cursor-pointer"
          >
            View Billing &amp; Plan →
          </button>
        </div>
      )}

      {/* Role-Focused Executive Brief, Teacher Quick-Launch & 10-Min Launch Checklist */}
      {!effectiveLocked && (
        <ExecutiveBriefAndChecklist
          role={role}
          isSuperAdmin={schoolBilling.isSuperAdmin}
          schoolName={schoolName}
          schoolSlug={schoolSlug}
          settings={settings}
          studentsCount={students.length}
          staffCount={staffProfiles.length}
          todayCheckIns={todayCheckIns}
          collectedKobo={bursarySummary.collected_kobo}
          outstandingKobo={bursarySummary.outstanding_kobo}
          pendingAdmissions={pendingAdmissions}
          scheduledTours={scheduledTours}
          hasFeeStructures={feeStructures.length > 0}
          onNavigateTab={(next) => setTab(next as typeof tab)}
        />
      )}

      {/* Top Portal Menu */}
      {!effectiveLocked && (
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {visibleTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer ${
                tab === t.id ? 'bg-slate-950 text-amber-300' : 'bg-white border border-slate-200 text-slate-700 hover:border-amber-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {feedback && (
        <div className="rounded-lg bg-amber-50 border border-amber-300 p-3 text-sm text-amber-950">
          {feedback}
        </div>
      )}

      {tab === 'portal' && (
        <div className="space-y-6">
          {schoolBirthdays && (
            <BirthdaysCelebrationPanel
              schoolName={schoolName}
              birthdays={schoolBirthdays}
              myDob={myStaffDob}
              onNavigateTab={(next) => setTab(next as typeof tab)}
            />
          )}
          <SchoolPortalTab
            schoolName={schoolName}
            schoolSlug={schoolSlug}
            schoolMotto={settings.motto}
            schoolLogoUrl={getPublicAssetUrl(settings.logo_path)}
            schoolAddress={settings.campus_address}
            schoolPhone={settings.phone_primary}
            classes={classes}
            students={students}
            onNavigateTab={(next) => setTab(next as typeof tab)}
          />
        </div>
      )}

      {tab === 'results' && (
        <div className="space-y-8">
          <ResultsAndCbtTab
            mode="results"
            schoolSlug={schoolSlug}
            students={students}
            subjects={subjects}
            classes={classes}
            terms={terms}
            autoComments={autoComments}
            pins={pins}
            useResultPins={Boolean(settings.use_result_pins)}
            cbtAssessments={cbtAssessments}
            elearningLessons={elearningLessons}
          />
          <BroadsheetAndTraitsPanel
            schoolName={schoolName}
            students={students}
            subjects={subjects}
            allScores={allScores}
          />
        </div>
      )}

      {tab === 'cbt' && (
        <ResultsAndCbtTab
          mode="cbt"
          schoolSlug={schoolSlug}
          students={students}
          subjects={subjects}
          classes={classes}
          terms={terms}
          autoComments={autoComments}
          pins={pins}
          useResultPins={Boolean(settings.use_result_pins)}
          cbtAssessments={cbtAssessments}
          elearningLessons={elearningLessons}
        />
      )}

      {tab === 'attendance' && (
        <div className="space-y-8">
          <AttendanceReportsTab
            schoolName={schoolName}
            schoolSlug={schoolSlug}
            settings={settings}
            staffProfiles={staffProfiles}
            students={students}
            classrooms={classrooms}
            attendanceLogs={attendanceLogs}
          />
          <PickupAndBusPanel
            students={students}
            pickups={authorizedPickups}
            logs={busLogs}
          />
        </div>
      )}

      {tab === 'bursary' && (
        <div className="space-y-8">
          <VirtualAccountsPanel
            students={students}
            virtualAccounts={virtualAccounts}
          />
          <BursaryLedgerTab
            schoolId={schoolId}
            schoolSlug={schoolSlug}
            settings={settings}
            summary={bursarySummary}
            terms={terms}
            classes={classes}
            feeStructures={feeStructures}
            invoices={invoices}
            payments={payments}
            expenses={expenses}
            requisitions={requisitions}
            inventory={inventory}
          />
        </div>
      )}

      {tab === 'ai' && (
        <AiAssistantTab settings={settings} classes={classes} subjects={subjects} />
      )}

      {tab === 'website' && (
        <div className="space-y-8">
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-4">
              {canWrite && (
                <Card>
                  <h2 className="font-bold text-lg mb-4">Publish Daily Notice</h2>
                  <form onSubmit={handleCreateNotice} className="grid gap-3 sm:grid-cols-2">
                    <input name="title" placeholder="Notice Title *" className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
                    <select name="category" className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                      <option value="general">General</option>
                      <option value="urgent">Urgent</option>
                      <option value="montessori">Montessori</option>
                      <option value="primary">Primary</option>
                      <option value="college">College</option>
                    </select>
                    <input type="date" name="event_date" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                    <textarea name="body" rows={3} placeholder="Notice details *" className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
                    <label className="flex items-center gap-2 text-xs font-medium">
                      <input type="checkbox" name="pinned" /> Pin to top
                    </label>
                    <div className="sm:col-span-2">
                      <Button type="submit" size="sm">Publish Notice</Button>
                    </div>
                  </form>
                </Card>
              )}
              <div className="space-y-3">
                {notices.map((n) => (
                  <Card key={n.id} className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <Badge variant="gold">{n.category}</Badge>
                      <h3 className="font-bold mt-1">{n.title}</h3>
                      <p className="text-xs text-slate-600 mt-1">{n.body}</p>
                    </div>
                    {canWrite && (
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={async () => {
                          await softDeleteNoticeAction(n.id);
                          window.location.reload();
                        }}
                      >
                        Remove
                      </Button>
                    )}
                  </Card>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <Card className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-bold text-lg">Admission Forms</h2>
                  <p className="text-xs text-slate-600">
                    Public form URL: <code>/s/{schoolSlug}/admissions</code>
                  </p>
                </div>
                <Link href={`/s/${schoolSlug}/admissions`} target="_blank" className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold">
                  Open Form ↗
                </Link>
              </Card>
              {applications.length === 0 ? (
                <Card className="text-sm text-slate-600">Admission form has not been filled yet.</Card>
              ) : (
                applications.map((a) => (
                  <Card key={a.id} className="space-y-3">
                    <div className="flex flex-wrap justify-between gap-2">
                      <div>
                        <strong>{a.student_first_name} {a.student_last_name}</strong>{' '}
                        <Badge variant="gold">{a.application_number}</Badge>
                      </div>
                      <Badge variant="emerald">{a.section} — {a.class_applying}</Badge>
                    </div>
                    <p className="text-xs text-slate-600">
                      Parent: {a.parent_name} • {a.parent_phone} • {formatLagosDate(a.created_at)}
                    </p>
                    {canWrite && (
                      <div className="space-y-2">
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            const fd = new FormData(e.currentTarget);
                            const res = await updateApplicationStatusAction({
                              applicationId: a.id,
                              status: String(fd.get('status')) as ApplicationRow['status'] as 'pending',
                              staffNotes: String(fd.get('staff_notes') ?? ''),
                            });
                            setFeedback(res.ok ? `Updated ${a.application_number}` : res.error.message);
                          }}
                          className="flex flex-wrap gap-2"
                        >
                          <select name="status" defaultValue={a.status} className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs">
                            <option value="pending">pending</option>
                            <option value="under_review">under_review</option>
                            <option value="interview_scheduled">interview_scheduled</option>
                            <option value="admitted">admitted</option>
                            <option value="waitlisted">waitlisted</option>
                            <option value="declined">declined</option>
                          </select>
                          <input name="staff_notes" defaultValue={a.staff_notes} placeholder="Screening note" className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs" />
                          <Button type="submit" size="sm">Save</Button>
                        </form>
                        <Button
                          type="button"
                          variant="dark"
                          size="sm"
                          onClick={async () => {
                            const res = await enrollAdmittedApplicantAction(a.id);
                            if (res.ok) {
                              setFeedback(
                                res.data.alreadyEnrolled
                                  ? `Already enrolled as ${res.data.admissionNumber}.`
                                  : `Enrolled as active student (${res.data.admissionNumber}).`
                              );
                              window.location.reload();
                            } else {
                              setFeedback(res.error.message);
                            }
                          }}
                        >
                          Enroll as Student
                        </Button>
                        <a
                          href={buildWhatsAppUrl(
                            a.parent_phone,
                            a.status === 'admitted'
                              ? `Congratulations from ${schoolName}! ${a.student_first_name} ${a.student_last_name} has been offered admission (Ref: ${a.application_number}). View & print the Official Offer Letter: https://school.apexium.com.ng/s/${schoolSlug}/admissions/letter/${encodeURIComponent(a.application_number)}`
                              : `Hello ${a.parent_name}, thank you for applying to ${schoolName} (Ref: ${a.application_number}). Current status: ${a.status.replace(/_/g, ' ')}.`
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
                        >
                          WhatsApp Parent
                        </a>
                        {a.status === 'admitted' && (
                          <>
                            <Link
                              href={`/s/${schoolSlug}/admissions/letter/${encodeURIComponent(a.application_number)}`}
                              target="_blank"
                              className="rounded-lg border border-emerald-400 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
                            >
                              Offer Letter PDF ↗
                            </Link>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={async () => {
                                const res = await sendOfferLetterEmailAction(a.id);
                                setFeedback(
                                  res.ok
                                    ? `Official Admission Offer Letter emailed for ${a.application_number}!`
                                    : res.error.message
                                );
                              }}
                            >
                              Email Offer Letter
                            </Button>
                          </>
                        )}
                      </div>
                    )}
                  </Card>
                ))
              )}
            </div>
          </div>

          {/* Photo & Video Gallery Manager */}
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-lg">Photo &amp; Video Gallery Manager</h2>
                <p className="text-xs text-slate-600">
                  Upload JPG/PNG/WebP photos or MP4 clips (or paste a direct video URL) to showcase on <code>/s/{schoolSlug}/gallery</code>.
                </p>
              </div>
              <Link href={`/s/${schoolSlug}/gallery`} target="_blank" className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold">
                View Public Gallery ↗
              </Link>
            </div>

            {canWrite && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setFeedback('');
                  setUploadingMedia(true);
                  const form = e.currentTarget;
                  const fd = new FormData(form);
                  try {
                    let storagePath: string | null = null;
                    let mediaType: 'image' | 'video' = String(fd.get('media_type')) === 'video' ? 'video' : 'image';
                    const file = fd.get('file');
                    if (file instanceof File && file.size > 0) {
                      const uploadFd = new FormData();
                      uploadFd.append('file', file);
                      uploadFd.append('folder', 'gallery');
                      const upRes = await fetch('/api/admin/upload', { method: 'POST', body: uploadFd });
                      const upJson = (await upRes.json()) as {
                        ok: boolean;
                        data?: { storage_path: string; media_type: 'image' | 'video' };
                        error?: { message: string };
                      };
                      if (!upRes.ok || !upJson.ok || !upJson.data) {
                        throw new Error(upJson.error?.message || 'Upload failed.');
                      }
                      storagePath = upJson.data.storage_path;
                      mediaType = upJson.data.media_type;
                    }
                    const saveRes = await createGalleryItemAction({
                      title: String(fd.get('title') ?? ''),
                      caption: String(fd.get('caption') ?? ''),
                      category: String(fd.get('category') ?? 'Campus Life'),
                      mediaType,
                      storagePath,
                      externalUrl: String(fd.get('external_url') ?? ''),
                      isFeatured: fd.get('is_featured') === 'on',
                    });
                    if (!saveRes.ok) throw new Error(saveRes.error.message);
                    form.reset();
                    window.location.reload();
                  } catch (err) {
                    setFeedback(err instanceof Error ? err.message : 'Failed adding gallery item.');
                  } finally {
                    setUploadingMedia(false);
                  }
                }}
                className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 rounded-xl bg-slate-50 p-4 border border-slate-200"
              >
                <input name="title" placeholder="Title *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" required />
                <input name="category" defaultValue="Campus Life" placeholder="Category (e.g. Career Day)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" />
                <select name="media_type" className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
                  <option value="image">Image</option>
                  <option value="video">Video</option>
                </select>
                <input name="caption" placeholder="Short caption" className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" />
                <input name="external_url" placeholder="Direct video/image URL (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" />
                <div className="sm:col-span-2">
                  <input type="file" name="file" accept="image/jpeg,image/png,image/webp,video/mp4" className="w-full text-xs" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-medium">
                    <input type="checkbox" name="is_featured" /> Featured
                  </label>
                  <Button type="submit" size="sm" disabled={uploadingMedia}>
                    {uploadingMedia ? 'Uploading...' : 'Add to Gallery'}
                  </Button>
                </div>
              </form>
            )}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {galleryItems.map((item) => {
                const url = item.external_url || getPublicAssetUrl(item.storage_path);
                return (
                  <div key={item.id} className="rounded-xl border border-slate-200 overflow-hidden bg-white flex flex-col">
                    <div className="h-36 bg-slate-900">
                      {url && item.media_type === 'video' ? (
                        <video src={url} className="h-full w-full object-cover" controls />
                      ) : url ? (
                        <img src={url} alt={item.title} className="h-full w-full object-cover" />
                      ) : null}
                    </div>
                    <div className="p-3 space-y-1 flex-1 flex flex-col">
                      <div className="flex items-center justify-between gap-1">
                        <Badge variant="gold">{item.category}</Badge>
                        {item.is_featured && <Badge variant="emerald">Featured</Badge>}
                      </div>
                      <strong className="text-sm">{item.title}</strong>
                      <p className="text-xs text-slate-600 line-clamp-2">{item.caption}</p>
                      {canWrite && (
                        <button
                          type="button"
                          onClick={async () => {
                            await softDeleteGalleryItemAction(item.id);
                            window.location.reload();
                          }}
                          className="mt-auto pt-2 text-left text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Admissions CRM — Booked Campus Tours */}
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-lg">Admissions CRM — Campus Tours ({campusTours.length})</h2>
              <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                <Badge variant="neutral">Pending: {applications.filter((x) => x.status === 'pending').length}</Badge>
                <Badge variant="gold">Review/Interview: {applications.filter((x) => x.status === 'under_review' || x.status === 'interview_scheduled').length}</Badge>
                <Badge variant="emerald">Admitted: {applications.filter((x) => x.status === 'admitted').length}</Badge>
              </div>
            </div>
            {campusTours.length === 0 ? (
              <p className="text-sm text-slate-600">No campus tours scheduled yet.</p>
            ) : (
              <div className="space-y-2.5">
                {campusTours.map((t) => (
                  <div key={t.id} className="rounded-xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3 text-sm">
                    <div>
                      <strong>{t.parent_name}</strong>{' '}
                      <Badge variant={t.status === 'completed' ? 'emerald' : t.status === 'cancelled' ? 'urgent' : 'gold'}>
                        {t.status}
                      </Badge>
                      <div className="text-xs text-slate-600">
                        {t.preferred_date} at {t.preferred_time} {t.section_interest ? `• ${t.section_interest}` : ''} • {t.parent_phone} • {t.parent_email}
                      </div>
                    </div>
                    {canWrite && t.status === 'scheduled' && (
                      <div className="flex flex-wrap gap-2">
                        <a
                          href={buildWhatsAppUrl(
                            t.parent_phone,
                            `Hello ${t.parent_name}, this is ${schoolName} confirming your campus tour on ${t.preferred_date} at ${t.preferred_time}. We look forward to welcoming you!`
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
                        >
                          WhatsApp
                        </a>
                        <Button
                          size="sm"
                          onClick={async () => {
                            const res = await updateCampusTourStatusAction(t.id, 'completed');
                            if (res.ok) window.location.reload();
                          }}
                        >
                          Mark Completed
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            const res = await updateCampusTourStatusAction(t.id, 'cancelled');
                            if (res.ok) window.location.reload();
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Segmented CRM Leads & Targeted Email Campaigns */}
          <CrmLeadsPanel leads={crmLeads} />

          {/* Parent Contact Inquiries Inbox */}
          <Card className="space-y-4">
            <h2 className="font-bold text-lg">Parent Contact Inquiries Inbox</h2>
            {contactMessages.length === 0 ? (
              <p className="text-sm text-slate-600">No inquiries submitted yet.</p>
            ) : (
              <div className="space-y-3">
                {contactMessages.map((msg) => (
                  <div key={msg.id} className="rounded-xl border border-slate-200 p-4 flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1 max-w-2xl">
                      <div className="flex items-center gap-2">
                        <strong className="text-sm">{msg.subject}</strong>
                        <Badge variant={msg.status === 'resolved' ? 'emerald' : 'gold'}>{msg.status}</Badge>
                      </div>
                      <p className="text-xs text-slate-600">
                        From: {msg.full_name} ({msg.email}{msg.phone ? ` • ${msg.phone}` : ''}) • {formatLagosDate(msg.created_at)}
                      </p>
                      <p className="text-sm text-slate-800 whitespace-pre-line">{msg.message}</p>
                    </div>
                    {canWrite && msg.status !== 'resolved' && (
                      <Button
                        type="button"
                        variant="dark"
                        size="sm"
                        onClick={async () => {
                          const res = await resolveContactMessageAction(msg.id);
                          if (res.ok) window.location.reload();
                          else setFeedback(res.error.message);
                        }}
                      >
                        Mark Resolved
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'billing' && (
        <BillingPlanTab
          schoolName={schoolName}
          status={schoolBilling.status}
          trialEndsAt={schoolBilling.trial_ends_at}
          renewsOn={schoolBilling.renews_on}
          studentCount={students.length}
          teacherCount={staffProfiles.length}
          initialCampusCount={Number(settings.campus_count ?? 1)}
          portalToggles={settings.portal_toggles}
          aiTokenBalance={Number(settings.ai_token_balance ?? 1000)}
          subscriptions={subscriptions}
          isOwner={role === 'owner' || Boolean(schoolBilling.isSuperAdmin)}
        />
      )}

      {tab === 'control' && (
        <ControlPanelTab
          schoolName={schoolName}
          settings={settings}
          classes={classes}
          subjects={subjects}
          staffProfiles={staffProfiles}
        />
      )}

      <ChangePasswordModal
        open={passwordOpen}
        onClose={() => setPasswordOpen(false)}
        localPreview={localPreview}
      />
      <PwaInstallPrompt />
    </div>
  );
}
