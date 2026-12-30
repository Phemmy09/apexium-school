'use client';

import { useState } from 'react';
import { Printer, Lock, CheckCircle2 } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { StudentSelfPortalPanel } from '@/components/school/StudentSelfPortalPanel';
import { printElementById } from '@/lib/print';
import { formatNaira } from '@/lib/format';
import type { StudentRow } from '@/lib/ledger/types';

interface FeeItemView {
  id: string;
  section: string;
  class_group: string;
  title: string;
  amount_kobo: number;
  levy_kobo: number;
  notes: string;
}

interface PublicCbtItem {
  id: string;
  title: string;
  kind: string;
  class_name: string;
  subject_name: string;
  duration_minutes: number;
  questions: Array<{ id: string; prompt: string; options: string[] }>;
}

interface PublicElearningItem {
  id: string;
  title: string;
  class_name: string;
  subject_name: string;
  has_pin: boolean;
  watch_count: number;
}

export function PortalClient({
  schoolSlug,
  schoolName = '',
  schoolMotto = '',
  schoolLogoUrl = null,
  schoolAddress = '',
  schoolPhone = '',
  schoolCode,
  paystackEnabled,
  useResultPins,
  bankInstructions,
  bankAccountNumber,
  bankName,
  feeItems,
  cbtAssessments,
  elearningLessons,
  courses = [],
  isLocalPreview = false,
  paymentRef = '',
  initialAdmNo = '',
}: {
  schoolSlug: string;
  schoolName?: string;
  schoolMotto?: string;
  schoolLogoUrl?: string | null;
  schoolAddress?: string;
  schoolPhone?: string;
  schoolCode: string;
  paystackEnabled: boolean;
  useResultPins: boolean;
  bankInstructions: string;
  bankAccountNumber: string;
  bankName: string;
  feeItems: FeeItemView[];
  cbtAssessments: PublicCbtItem[];
  elearningLessons: PublicElearningItem[];
  courses?: Array<{ id: string; name: string; code: string; section: string }>;
  isLocalPreview?: boolean;
  paymentRef?: string;
  initialAdmNo?: string;
}) {
  const [selectedFeeId, setSelectedFeeId] = useState(feeItems[0]?.id ?? '');
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState('');

  // Active logged-in Student Self-Service session (syncs photo & bio-data live to Report Card)
  const [loggedInStudent, setLoggedInStudent] = useState<StudentRow | null>(null);

  // Native Result Checker State
  const [admNo, setAdmNo] = useState(initialAdmNo || (isLocalPreview ? 'GTS-2027-001' : ''));
  const [pinCode, setPinCode] = useState('');
  const [reportError, setReportError] = useState('');
  const [reportLoading, setReportLoading] = useState(false);
  const [reportCard, setReportCard] = useState<{
    school: {
      name: string;
      secondary_name: string | null;
      motto: string;
      address: string;
      logo_url: string | null;
      stamp_url?: string | null;
      signature_url?: string | null;
      ca1_max: number;
      ca2_max: number;
      exam_max: number;
      show_student_photo?: boolean;
    };
    term: { name: string; next_term_begins_on: string | null };
    student: {
      admission_number: string;
      full_name: string;
      class_name: string;
      arm_name: string;
      section: string;
      gender?: string;
      date_of_birth?: string | null;
      blood_group?: string;
      photo_url?: string | null;
    };
    scores: Array<{ subject: string; ca1: number; ca2: number; exam: number; total: number; grade: string; remark: string }>;
    average: number;
    traits?: {
      punctuality: number;
      neatness: number;
      leadership: number;
      handwriting: number;
      sports: number;
      conduct: number;
    };
    comments: { next_term_bill: string; class_teacher: string; principal: string };
  } | null>(null);

  // CBT Exam State
  const [activeCbtId, setActiveCbtId] = useState(cbtAssessments[0]?.id ?? '');
  const [cbtAdmNo, setCbtAdmNo] = useState(initialAdmNo || (isLocalPreview ? 'GTS-2027-001' : ''));
  const [cbtAnswers, setCbtAnswers] = useState<Record<number, number>>({});
  const [cbtResult, setCbtResult] = useState<{ student_name: string; score: number; total_marks: number } | null>(null);
  const [cbtError, setCbtError] = useState('');

  // e-Learning State
  const [unlockedLesson, setUnlockedLesson] = useState<{
    title: string;
    class_name: string;
    subject_name: string;
    content_body: string;
    video_url: string;
    watch_count: number;
  } | null>(null);
  const [lessonPinMap, setLessonPinMap] = useState<Record<string, string>>({});
  const [lessonError, setLessonError] = useState('');

  // Receipt Lookup
  const [receiptLookup, setReceiptLookup] = useState('');

  async function fetchReportCard(targetAdmNo: string) {
    setReportError('');
    setReportLoading(true);
    try {
      const res = await fetch('/api/portal/results', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ school_slug: schoolSlug, admission_number: targetAdmNo, pin_code: pinCode }),
      });
      const json = (await res.json()) as { ok: boolean; data?: typeof reportCard; error?: { message: string } };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error?.message || 'Could not load report card.');
      }
      setReportCard(json.data);
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Lookup failed.');
    } finally {
      setReportLoading(false);
    }
  }

  async function handleCheckResult(e: React.FormEvent) {
    e.preventDefault();
    await fetchReportCard(admNo);
  }

  async function handleSubmitCbt(e: React.FormEvent) {
    e.preventDefault();
    setCbtError('');
    setCbtResult(null);
    const active = cbtAssessments.find((a) => a.id === activeCbtId);
    if (!active) return;

    const answerList = active.questions.map((_, idx) => cbtAnswers[idx] ?? -1);
    try {
      const res = await fetch('/api/portal/cbt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          school_slug: schoolSlug,
          assessment_id: active.id,
          admission_number: cbtAdmNo,
          answers: answerList,
        }),
      });
      const json = (await res.json()) as { ok: boolean; data?: typeof cbtResult; error?: { message: string } };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error?.message || 'Unable to submit CBT.');
      }
      setCbtResult(json.data);
    } catch (err) {
      setCbtError(err instanceof Error ? err.message : 'CBT submit failed.');
    }
  }

  async function handleOpenLesson(lessonId: string) {
    setLessonError('');
    try {
      const res = await fetch('/api/portal/elearning', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          school_slug: schoolSlug,
          lesson_id: lessonId,
          access_pin: lessonPinMap[lessonId] ?? '',
        }),
      });
      const json = (await res.json()) as { ok: boolean; data?: typeof unlockedLesson; error?: { message: string } };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error?.message || 'Unable to open lesson.');
      }
      setUnlockedLesson(json.data);
    } catch (err) {
      setLessonError(err instanceof Error ? err.message : 'Lesson failed.');
    }
  }

  async function handlePaystackInit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPayError('');
    setPaying(true);

    const formData = new FormData(e.currentTarget);
    try {
      const res = await fetch('/api/payments/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          school_slug: schoolSlug,
          fee_item_id: selectedFeeId,
          payer_name: String(formData.get('payer_name') ?? ''),
          payer_email: String(formData.get('payer_email') ?? ''),
          payer_phone: String(formData.get('payer_phone') ?? ''),
          student_name: String(formData.get('student_name') ?? ''),
          student_class: String(formData.get('student_class') ?? ''),
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { authorization_url: string };
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error?.message || 'Unable to start Paystack payment.');
      }
      window.location.href = json.data.authorization_url;
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Payment initialization failed.');
      setPaying(false);
    }
  }

  const activeCbt = cbtAssessments.find((a) => a.id === activeCbtId);

  return (
    <div className="space-y-12">
      {/* 0. PERSONAL STUDENT SELF-SERVICE PORTAL (Photo, Bio-Data, Birthdays, Docs & Smart ID Card) */}
      <StudentSelfPortalPanel
        schoolSlug={schoolSlug}
        schoolMetaFallback={{
          name: schoolName || schoolSlug,
          motto: schoolMotto,
          logo_url: schoolLogoUrl,
          address: schoolAddress,
          phone: schoolPhone,
        }}
        initialAdmNo={initialAdmNo}
        onStudentChanged={(stu) => setLoggedInStudent(stu)}
        onLoadMyResult={(stuAdm) => {
          setAdmNo(stuAdm);
          document.getElementById('results')?.scrollIntoView({ behavior: 'smooth' });
          if (!useResultPins || pinCode.trim()) {
            void fetchReportCard(stuAdm);
          }
        }}
      />

      {/* 1. NATIVE RESULT CHECKER & PRINTABLE REPORT CARD */}
      <Card id="results" className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Badge variant="gold">Result Checker &amp; Report Card</Badge>
            <h2 className="font-serif text-3xl font-bold mt-2">Check Student Termly Result</h2>
            <p className="text-xs text-slate-600">
              Enter your Admission Number{isLocalPreview ? <> (demo preview: <code>GTS-2027-001</code>)</> : ''} to view and print your official Report Card.
              {schoolCode ? ` School Code: ${schoolCode}` : ''}
            </p>
          </div>
        </div>

        <form onSubmit={handleCheckResult} className="grid gap-3 sm:grid-cols-3">
          <input
            value={admNo}
            onChange={(e) => setAdmNo(e.target.value)}
            placeholder="Student Admission Number (e.g. GTS-2027-001)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            required
          />
          {useResultPins && (
            <input
              value={pinCode}
              onChange={(e) => setPinCode(e.target.value)}
              placeholder="Result Access PIN *"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          )}
          <Button type="submit" disabled={reportLoading}>
            {reportLoading ? 'Checking...' : 'Check Report Card'}
          </Button>
        </form>

        {reportError && <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700">{reportError}</div>}

        {reportCard && (() => {
          const sameStudentLive =
            loggedInStudent &&
            loggedInStudent.admission_number.toUpperCase() ===
              reportCard.student.admission_number.toUpperCase()
              ? loggedInStudent
              : null;
          const reportPhotoUrl =
            sameStudentLive?.photo_url ?? reportCard.student.photo_url ?? null;
          const showPhoto = (reportCard.school.show_student_photo ?? true) && Boolean(reportPhotoUrl);

          return (
          <div
            id="printable-report-card"
            className="rounded-2xl border-2 border-[#C4A56A] bg-white p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div className="flex items-center gap-3">
                {reportCard.school.logo_url && (
                  <img src={reportCard.school.logo_url} alt={reportCard.school.name} className="h-14 w-14 rounded-lg object-cover border border-[#C4A56A]" />
                )}
                <div>
                  <strong className="font-serif text-xl block text-[#132238]">{reportCard.school.name}</strong>
                  <span className="text-xs text-slate-600">{reportCard.school.address} • &ldquo;{reportCard.school.motto}&rdquo;</span>
                  <span className="block text-[10px] uppercase tracking-[0.16em] text-[#9E2A4B] font-semibold mt-0.5">
                    Official Termly Academic Report Card &mdash; {reportCard.term.name}
                  </span>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="dark"
                data-no-print
                className="no-print print:hidden"
                onClick={() => {
                  void printElementById('printable-report-card', {
                    title: `${reportCard.student.full_name} - Report Card`,
                    pageStyle: 'document',
                  });
                }}
              >
                <Printer className="h-3.5 w-3.5" /> Print Report Card
              </Button>
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-4 bg-[#F6F4EF] border border-[#DDD7CC] p-3.5 rounded-xl">
              {showPhoto && reportPhotoUrl && (
                <img
                  src={reportPhotoUrl}
                  alt={reportCard.student.full_name}
                  className="h-24 w-20 object-cover border-2 border-[#C4A56A] bg-white shrink-0"
                />
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs flex-1 min-w-0">
                <div><span className="text-slate-500 block">Student</span><strong className="text-[#132238]">{reportCard.student.full_name}</strong></div>
                <div><span className="text-slate-500 block">Adm No</span><strong className="font-mono">{reportCard.student.admission_number}</strong></div>
                <div><span className="text-slate-500 block">Class</span><strong>{reportCard.student.class_name} ({reportCard.student.arm_name})</strong></div>
                <div><span className="text-slate-500 block">Average</span><strong className="text-emerald-700">{reportCard.average}%</strong></div>
                {(sameStudentLive?.gender || reportCard.student.gender) && (
                  <div><span className="text-slate-500 block">Gender</span><strong>{sameStudentLive?.gender || reportCard.student.gender}</strong></div>
                )}
                {(sameStudentLive?.blood_group || reportCard.student.blood_group) && (
                  <div><span className="text-slate-500 block">Blood Group</span><strong>{sameStudentLive?.blood_group || reportCard.student.blood_group}</strong></div>
                )}
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-100 text-xs uppercase">
                  <tr>
                    <th className="px-3 py-2">Subject</th>
                    <th className="px-3 py-2">1st CA (/{reportCard.school.ca1_max})</th>
                    <th className="px-3 py-2">2nd CA (/{reportCard.school.ca2_max})</th>
                    <th className="px-3 py-2">Exam (/{reportCard.school.exam_max})</th>
                    <th className="px-3 py-2">Total</th>
                    <th className="px-3 py-2">Grade</th>
                    <th className="px-3 py-2">Remark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {reportCard.scores.map((s) => (
                    <tr key={s.subject}>
                      <td className="px-3 py-2 font-medium">{s.subject}</td>
                      <td className="px-3 py-2">{s.ca1}</td>
                      <td className="px-3 py-2">{s.ca2}</td>
                      <td className="px-3 py-2">{s.exam}</td>
                      <td className="px-3 py-2 font-bold">{s.total}</td>
                      <td className="px-3 py-2"><Badge variant="gold">{s.grade}</Badge></td>
                      <td className="px-3 py-2 text-xs text-slate-600">{s.remark}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {reportCard.traits && (
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                <strong className="text-xs uppercase tracking-wider text-slate-700 block">
                  Psychomotor &amp; Affective Domain Ratings (1–5)
                </strong>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  {Object.entries(reportCard.traits).map(([label, score]) => (
                    <div key={label} className="flex items-center justify-between rounded bg-white border border-slate-200 px-2.5 py-1.5">
                      <span className="capitalize text-slate-600">{label}</span>
                      <span className="font-bold text-amber-700">{score}/5</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-3 text-xs">
              <div className="rounded-lg bg-slate-50 p-3"><strong>Next Term Bill:</strong><p className="mt-1 text-slate-700">{reportCard.comments.next_term_bill}</p></div>
              <div className="rounded-lg bg-slate-50 p-3"><strong>Class Teacher:</strong><p className="mt-1 text-slate-700">{reportCard.comments.class_teacher}</p></div>
              <div className="rounded-lg bg-slate-50 p-3"><strong>Principal&apos;s Report:</strong><p className="mt-1 text-slate-700">{reportCard.comments.principal}</p></div>
            </div>
            {(reportCard.school.stamp_url || reportCard.school.signature_url) && (
              <div className="flex flex-wrap items-end justify-end gap-8 pt-3 border-t border-slate-200">
                {reportCard.school.stamp_url && (
                  <div className="text-center">
                    <img src={reportCard.school.stamp_url} alt="School Stamp" className="h-16 w-16 mx-auto object-contain" />
                    <span className="text-[10px] uppercase tracking-wider text-slate-500">Official Stamp</span>
                  </div>
                )}
                {reportCard.school.signature_url && (
                  <div className="text-center">
                    <img src={reportCard.school.signature_url} alt="Principal Signature" className="h-12 w-auto mx-auto object-contain" />
                    <span className="block border-t border-slate-400 pt-1 text-[10px] uppercase tracking-wider text-slate-500">
                      Principal&apos;s Signature
                    </span>
                  </div>
                )}
              </div>
            )}
            <p className="text-center text-[10px] text-slate-400 pt-2">
              Verified by{' '}
              <a href="https://school.apexium.com.ng/onboard" className="text-amber-700 font-semibold hover:underline">
                Apexium School OS
              </a>{' '}
              • school.apexium.com.ng
            </p>
          </div>
          );
        })()}
      </Card>

      {/* 2. LIVE CBT EXAMS & E-LEARNING PORTAL */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card id="cbt" className="space-y-4">
          <div className="flex justify-between items-center">
            <Badge variant="emerald">Live CBT &amp; Assignments</Badge>
          </div>
          <h2 className="font-serif text-2xl font-bold">Take CBT Assessment</h2>

          {cbtAssessments.length === 0 ? (
            <p className="text-sm text-slate-600">No CBT quizzes published yet.</p>
          ) : (
            <form onSubmit={handleSubmitCbt} className="space-y-4">
              <div className="grid gap-2 sm:grid-cols-2">
                <select
                  value={activeCbtId}
                  onChange={(e) => {
                    setActiveCbtId(e.target.value);
                    setCbtAnswers({});
                    setCbtResult(null);
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {cbtAssessments.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({c.class_name})
                    </option>
                  ))}
                </select>
                <input
                  value={cbtAdmNo}
                  onChange={(e) => setCbtAdmNo(e.target.value)}
                  placeholder="Student Adm No (e.g. GTS-2027-001)"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </div>

              {activeCbt && (
                <div className="space-y-3">
                  {activeCbt.questions.map((q, qIdx) => (
                    <div key={q.id} className="rounded-xl border border-slate-200 p-3.5 space-y-2 text-sm">
                      <strong>Q{qIdx + 1}. {q.prompt}</strong>
                      <div className="grid gap-1.5">
                        {q.options.map((opt, oIdx) => (
                          <label key={oIdx} className="flex items-center gap-2 text-xs cursor-pointer">
                            <input
                              type="radio"
                              name={`q-${q.id}`}
                              checked={cbtAnswers[qIdx] === oIdx}
                              onChange={() => setCbtAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                  <Button type="submit" className="w-full">Submit CBT Answers</Button>
                </div>
              )}
              {cbtError && <p className="text-xs text-red-600">{cbtError}</p>}
              {cbtResult && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-950 flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                  <span>
                    <strong>{cbtResult.student_name}</strong> scored <strong>{cbtResult.score} / {cbtResult.total_marks}</strong>!
                  </span>
                </div>
              )}
            </form>
          )}
        </Card>

        <Card className="space-y-4">
          <Badge variant="gold">e-Learning Portal</Badge>
          <h2 className="font-serif text-2xl font-bold">Lessons &amp; Video Resources</h2>
          {lessonError && <p className="text-xs text-red-600">{lessonError}</p>}
          <div className="space-y-3">
            {elearningLessons.map((lesson) => (
              <div key={lesson.id} className="rounded-xl border border-slate-200 p-4 space-y-2">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <strong className="text-sm">{lesson.title}</strong>
                    <span className="text-xs text-slate-500 block">
                      {lesson.class_name} • {lesson.subject_name} • Watched {lesson.watch_count} times
                    </span>
                  </div>
                  {lesson.has_pin && <Lock className="h-4 w-4 text-amber-700 shrink-0" />}
                </div>
                <div className="flex gap-2">
                  {lesson.has_pin && (
                    <input
                      value={lessonPinMap[lesson.id] ?? ''}
                      onChange={(e) => setLessonPinMap((p) => ({ ...p, [lesson.id]: e.target.value }))}
                      placeholder="Enter Lesson PIN"
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs flex-1"
                    />
                  )}
                  <Button type="button" size="sm" variant="dark" onClick={() => handleOpenLesson(lesson.id)}>
                    Open Lesson
                  </Button>
                </div>
              </div>
            ))}
          </div>

          {unlockedLesson && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50/60 p-4 space-y-2 text-sm">
              <strong className="block text-emerald-950">{unlockedLesson.title}</strong>
              <p className="whitespace-pre-line text-xs text-slate-800">{unlockedLesson.content_body}</p>
              {unlockedLesson.video_url && (
                unlockedLesson.video_url.endsWith('.mp4') ? (
                  <video src={unlockedLesson.video_url} controls className="w-full rounded-lg mt-2" />
                ) : (
                  <a
                    href={unlockedLesson.video_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block text-xs font-bold text-emerald-800 underline pt-1"
                  >
                    Open Lesson Video / Resource ↗
                  </a>
                )
              )}
            </div>
          )}
        </Card>
      </div>

      {/* 2B. STUDENT COURSES & CURRICULUM */}
      {courses.length > 0 && (
        <Card id="courses" className="space-y-4">
          <div>
            <Badge variant="gold">Curriculum &amp; Courses</Badge>
            <h2 className="font-serif text-2xl font-bold mt-1">Courses Offered ({courses.length})</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {courses.map((course) => (
              <div key={course.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-sm text-slate-900">{course.name}</strong>
                  {course.code && <Badge variant="neutral">{course.code}</Badge>}
                </div>
                <span className="text-[11px] text-slate-500 block">{course.section || 'All Sections'}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* 3. SCHOOL FEES, ONLINE PAYMENT & PRINTABLE RECEIPT LOOKUP */}
      <div id="fees" className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Badge variant="gold">School Fees &amp; Official Receipts</Badge>
            <h2 className="font-serif text-3xl font-bold mt-2">Fee Schedule &amp; Online Payment</h2>
          </div>
        </div>

        {paymentRef && (
          <Card className="border-2 border-emerald-400 bg-emerald-50 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="h-6 w-6 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <strong className="block text-emerald-950">Payment Submitted ({paymentRef})</strong>
                <p className="text-xs text-emerald-900">
                  Once confirmed by your payment provider (usually within seconds), your official receipt is ready to view and print.
                </p>
              </div>
            </div>
            <a
              href={`/s/${schoolSlug}/receipts/${encodeURIComponent(paymentRef)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800"
            >
              Open Printable Receipt ↗
            </a>
          </Card>
        )}

        {(bankInstructions || bankAccountNumber) && (
          <Card className="bg-amber-50/70 border-amber-200 text-sm text-slate-700 space-y-1">
            {bankInstructions && <p>{bankInstructions}</p>}
            {bankAccountNumber && (
              <p className="font-semibold text-slate-900">
                School Bank Account: {bankName} — <span className="font-mono">{bankAccountNumber}</span>
              </p>
            )}
          </Card>
        )}

        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100 text-xs uppercase text-slate-700">
              <tr>
                <th className="px-4 py-3">Section</th>
                <th className="px-4 py-3">Class Group</th>
                <th className="px-4 py-3">Tuition</th>
                <th className="px-4 py-3">Levy</th>
                <th className="px-4 py-3">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {feeItems.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-3 font-semibold">{item.section}</td>
                  <td className="px-4 py-3">{item.class_group}</td>
                  <td className="px-4 py-3">{formatNaira(item.amount_kobo)}</td>
                  <td className="px-4 py-3">{formatNaira(item.levy_kobo)}</td>
                  <td className="px-4 py-3 font-bold">{formatNaira(item.amount_kobo + item.levy_kobo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {paystackEnabled && feeItems.length > 0 && (
            <Card className="lg:col-span-7">
              <h3 className="font-serif text-2xl font-bold mb-1">Pay School Fees Online (Paystack)</h3>
              <p className="text-xs text-slate-600 mb-5">
                Amounts are strictly calculated server-side in kobo and settled to the school&apos;s subaccount.
              </p>
              <form onSubmit={handlePaystackInit} className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">Select Fee Item *</label>
                  <select
                    value={selectedFeeId}
                    onChange={(e) => setSelectedFeeId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {feeItems.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.section} — {f.class_group} ({formatNaira(f.amount_kobo + f.levy_kobo)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Student Full Name *</label>
                  <input name="student_name" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Student Class *</label>
                  <input name="student_class" placeholder="e.g., Basic 3 or JSS1" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Payer / Parent Name *</label>
                  <input name="payer_name" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Payer Email (for receipt) *</label>
                  <input type="email" name="payer_email" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">Payer Phone (+234... or 080...) *</label>
                  <input name="payer_phone" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
                </div>
                {payError && (
                  <div className="sm:col-span-2 rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                    {payError}
                  </div>
                )}
                <div className="sm:col-span-2">
                  <Button type="submit" disabled={paying}>
                    {paying ? 'Redirecting to Paystack...' : 'Proceed to Paystack Payment'}
                  </Button>
                </div>
              </form>
            </Card>
          )}

          <Card className="lg:col-span-5 space-y-3">
            <h3 className="font-serif text-xl font-bold">Print Official Fee Receipt</h3>
            <p className="text-xs text-slate-600">
              Enter your Receipt Number{isLocalPreview ? <> (demo preview: <code>RCP-2027-0001</code>)</> : ''} or transaction reference to print a verified receipt with the school crest logo.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (receiptLookup.trim()) {
                  window.open(`/s/${schoolSlug}/receipts/${encodeURIComponent(receiptLookup.trim())}`, '_blank');
                }
              }}
              className="space-y-3"
            >
              <input
                value={receiptLookup}
                onChange={(e) => setReceiptLookup(e.target.value)}
                placeholder="RCP-2027-0001"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
              <Button type="submit" variant="dark" className="w-full">
                <Printer className="h-4 w-4" /> Open Printable Receipt
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
