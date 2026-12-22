'use client';

import { useState } from 'react';
import Link from 'next/link';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import {
  createNoticeAction,
  softDeleteNoticeAction,
  updateApplicationStatusAction,
} from '@/app/actions/admin';
import { formatLagosDate } from '@/lib/format';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SchoolPortalTab, type ClassSpec } from '@/components/admin/SchoolPortalTab';
import { ResultsAndCbtTab } from '@/components/admin/ResultsAndCbtTab';
import {
  AttendanceReportsTab,
  type AttendanceLogView,
  type ClassroomView,
  type StaffProfileView,
} from '@/components/admin/AttendanceReportsTab';
import { BursaryLedgerTab } from '@/components/admin/BursaryLedgerTab';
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
}) {
  const [tab, setTab] = useState<
    'portal' | 'results' | 'cbt' | 'attendance' | 'bursary' | 'ai' | 'website' | 'control'
  >('portal');
  const [feedback, setFeedback] = useState('');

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
          <Button variant="outline" size="sm" onClick={handleLogout}>
            Sign Out
          </Button>
        </div>
      </div>

      {/* Top Portal Menu */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'portal', label: 'School Portal' },
          { id: 'results', label: 'Process Results & PINs' },
          { id: 'cbt', label: 'CBT & e-Learning' },
          { id: 'attendance', label: 'Attendance & cPanel' },
          { id: 'bursary', label: 'Bursary & Accounts' },
          { id: 'ai', label: 'AI Teaching Assistant' },
          { id: 'website', label: 'Admissions & Notices' },
          { id: 'control', label: 'Control Panel' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer ${
              tab === t.id ? 'bg-slate-950 text-amber-300' : 'bg-white border border-slate-200 text-slate-700 hover:border-amber-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="rounded-lg bg-amber-50 border border-amber-300 p-3 text-sm text-amber-950">
          {feedback}
        </div>
      )}

      {tab === 'portal' && (
        <SchoolPortalTab
          schoolName={schoolName}
          schoolSlug={schoolSlug}
          classes={classes}
          students={students}
          onNavigateTab={(next) => setTab(next as typeof tab)}
        />
      )}

      {tab === 'results' && (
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
        <AttendanceReportsTab
          schoolName={schoolName}
          staffProfiles={staffProfiles}
          students={students}
          classrooms={classrooms}
          attendanceLogs={attendanceLogs}
        />
      )}

      {tab === 'bursary' && (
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
      )}

      {tab === 'ai' && (
        <AiAssistantTab settings={settings} classes={classes} subjects={subjects} />
      )}

      {tab === 'website' && (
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
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const fd = new FormData(e.currentTarget);
                        await updateApplicationStatusAction({
                          applicationId: a.id,
                          status: String(fd.get('status')) as ApplicationRow['status'] as 'pending',
                          staffNotes: String(fd.get('staff_notes') ?? ''),
                        });
                        setFeedback(`Updated ${a.application_number}`);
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
                  )}
                </Card>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'control' && (
        <ControlPanelTab
          settings={settings}
          classes={classes}
          subjects={subjects}
          staffProfiles={staffProfiles}
        />
      )}
    </div>
  );
}
