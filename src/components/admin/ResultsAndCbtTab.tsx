'use client';

import { useState } from 'react';
import {
  saveStudentScoreAction,
  saveAutoCommentBandAction,
  generateResultPinsAction,
  toggleUseResultPinsAction,
  createCbtAssessmentAction,
  createElearningLessonAction,
  addControlPanelItemAction,
  deleteSubjectAction,
} from '@/app/actions/portal-admin';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { StudentRow, TermRow } from '@/lib/ledger/types';

export function ResultsAndCbtTab({
  mode,
  schoolSlug,
  students,
  subjects,
  classes,
  terms,
  autoComments,
  pins,
  useResultPins,
  cbtAssessments,
  elearningLessons,
}: {
  mode: 'results' | 'cbt';
  schoolSlug: string;
  students: StudentRow[];
  subjects: Array<{ id: string; name: string; code: string }>;
  classes: Array<{ id: string; name: string }>;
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
  useResultPins: boolean;
  cbtAssessments: Array<{ id: string; title: string; kind: string; class_name: string; subject_name: string; duration_minutes: number }>;
  elearningLessons: Array<{ id: string; title: string; class_name: string; subject_name: string; access_pin: string; watch_count: number }>;
}) {
  const [statusMsg, setStatusMsg] = useState('');
  const [pinEnabled, setPinEnabled] = useState(useResultPins);
  const [cbtQuestions, setCbtQuestions] = useState<
    Array<{ prompt: string; a: string; b: string; c: string; d: string; correct_index: number }>
  >([{ prompt: '', a: '', b: '', c: '', d: '', correct_index: 0 }]);
  const currentTermId = terms[0]?.id ?? '';

  async function handleSaveScore(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatusMsg('');
    const fd = new FormData(e.currentTarget);
    const res = await saveStudentScoreAction({
      student_id: String(fd.get('student_id') ?? ''),
      term_id: String(fd.get('term_id') ?? currentTermId),
      subject_id: String(fd.get('subject_id') ?? ''),
      ca1_score: Number(fd.get('ca1_score') ?? 0),
      ca2_score: Number(fd.get('ca2_score') ?? 0),
      exam_score: Number(fd.get('exam_score') ?? 0),
      teacher_comment: String(fd.get('teacher_comment') ?? ''),
      principal_comment: String(fd.get('principal_comment') ?? ''),
    });
    setStatusMsg(res.ok ? `Score saved! Total: ${res.data.total} (${res.data.grade})` : res.error.message);
  }

  async function handleCreateCbt(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatusMsg('');
    const fd = new FormData(e.currentTarget);
    const res = await createCbtAssessmentAction({
      title: String(fd.get('title') ?? ''),
      kind: (String(fd.get('kind') ?? 'cbt') as 'cbt' | 'assignment'),
      class_name: String(fd.get('class_name') ?? 'Basic 3'),
      subject_name: String(fd.get('subject_name') ?? 'Mathematics'),
      duration_minutes: Number(fd.get('duration_minutes') ?? 20),
      questions: cbtQuestions
        .filter((q) => q.prompt.trim().length > 0)
        .map((q) => ({
          prompt: q.prompt,
          options: [q.a, q.b, q.c, q.d] as [string, string, string, string],
          correct_index: q.correct_index,
        })),
    });
    if (res.ok) {
      window.location.reload();
    } else {
      setStatusMsg(res.error.message);
    }
  }

  async function handleCreateLesson(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatusMsg('');
    const fd = new FormData(e.currentTarget);
    const res = await createElearningLessonAction({
      title: String(fd.get('title') ?? ''),
      class_name: String(fd.get('class_name') ?? 'Reception 2'),
      subject_name: String(fd.get('subject_name') ?? 'English Language'),
      content_body: String(fd.get('content_body') ?? ''),
      video_url: String(fd.get('video_url') ?? ''),
      access_pin: String(fd.get('access_pin') ?? ''),
    });
    if (res.ok) {
      window.location.reload();
    } else {
      setStatusMsg(res.error.message);
    }
  }

  if (mode === 'results') {
    return (
      <div className="space-y-6">
        {statusMsg && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
            {statusMsg}
          </div>
        )}

        {/* Score Entry (Process Results) */}
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <Badge variant="gold">Process Results</Badge>
              <h2 className="font-serif text-2xl font-bold mt-1">Record Student CA &amp; Exam Scores</h2>
            </div>
            <a
              href={`/s/${schoolSlug}/portal?adm=${encodeURIComponent(students[0]?.admission_number || '')}#results`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg bg-slate-950 px-3 py-2 text-xs font-semibold text-amber-300"
            >
              Preview Live Report Card ↗
            </a>
          </div>

          <form onSubmit={handleSaveScore} className="grid gap-3 sm:grid-cols-3">
            <select name="student_id" className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
              {students.slice(0, 50).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.admission_number} — {s.first_name} {s.last_name} ({s.class_name})
                </option>
              ))}
            </select>
            <select name="subject_id" className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>{sub.name}</option>
              ))}
            </select>
            <select name="term_id" className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
              {terms.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
            <input type="number" name="ca1_score" min={0} max={20} defaultValue={18} placeholder="1st CA (/20)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
            <input type="number" name="ca2_score" min={0} max={20} defaultValue={17} placeholder="2nd CA (/20)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
            <input type="number" name="exam_score" min={0} max={60} defaultValue={52} placeholder="Exam (/60)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
            <input name="teacher_comment" placeholder="Custom Class Teacher Comment (optional)" className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input name="principal_comment" placeholder="Principal's Remark (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <div className="sm:col-span-3">
              <Button type="submit">Save Score &amp; Compute Grade</Button>
            </div>
          </form>
        </Card>

        {/* Auto Comments */}
        <Card className="space-y-4">
          <div>
            <Badge variant="emerald">Auto Comments</Badge>
            <h3 className="font-bold text-lg mt-1">Automatic Result Comments by Score Range</h3>
            <p className="text-xs text-slate-600">
              Automatically applied to report cards unless overridden by custom student comments.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {autoComments.map((band) => (
              <form
                key={band.id}
                onSubmit={async (e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  await saveAutoCommentBandAction({
                    id: band.id,
                    min_score: band.min_score,
                    max_score: band.max_score,
                    next_term_bill_note: String(fd.get('next_term_bill_note') ?? ''),
                    class_teacher_comment: String(fd.get('class_teacher_comment') ?? ''),
                    principal_comment: String(fd.get('principal_comment') ?? ''),
                  });
                  setStatusMsg(`Saved Auto Comments for Score ${band.min_score}–${band.max_score}`);
                }}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5"
              >
                <div className="font-bold text-sm text-red-700 underline">
                  Score: &gt;={band.min_score} to &lt;={band.max_score}
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">Next term bill</label>
                  <input name="next_term_bill_note" defaultValue={band.next_term_bill_note} className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">Class teacher</label>
                  <input name="class_teacher_comment" defaultValue={band.class_teacher_comment} className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">Principal&apos;s report</label>
                  <input name="principal_comment" defaultValue={band.principal_comment} className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs" />
                </div>
                <Button type="submit" size="sm" variant="dark" className="w-full">Save Band</Button>
              </form>
            ))}
          </div>
        </Card>

        {/* Scratch Card / Result Access PINs */}
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-lg">Generate Access PINs (Scratch Cards)</h3>
              <label className="flex items-center gap-2 text-xs font-medium mt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pinEnabled}
                  onChange={async (e) => {
                    const next = e.target.checked;
                    setPinEnabled(next);
                    await toggleUseResultPinsAction(next);
                    setStatusMsg(`Report card PIN requirement ${next ? 'enabled' : 'disabled'}.`);
                  }}
                />
                <span>Use PINs to Access Report Cards</span>
              </label>
            </div>
            <Button
              type="button"
              onClick={async () => {
                if (!currentTermId) return;
                const res = await generateResultPinsAction(currentTermId, 5);
                if (res.ok) window.location.reload();
              }}
            >
              Generate 5 Access PINs
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {pins.map((p) => (
              <div key={p.id} className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-mono">
                {p.pin_code} ({p.usage_count}/{p.max_uses} uses)
              </div>
            ))}
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          {statusMsg}
        </div>
      )}

      {/* Student Courses & Subjects Quick Manager */}
      <Card className="space-y-4">
        <div>
          <Badge variant="gold">Student Courses &amp; Subjects</Badge>
          <h3 className="font-serif text-xl font-bold mt-1">Manage Courses Offered to Students</h3>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const res = await addControlPanelItemAction('subject', {
              name: String(fd.get('name') ?? ''),
              secondary: String(fd.get('code') ?? ''),
              section: String(fd.get('section') ?? 'All'),
            });
            if (res.ok) window.location.reload();
            else setStatusMsg(res.error.message);
          }}
          className="grid gap-2 sm:grid-cols-4"
        >
          <input name="name" placeholder="Course / Subject Name *" className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
          <input name="code" placeholder="Code (e.g. PHY)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <select name="section" defaultValue="All" className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="All">All Sections</option>
            <option value="Early Years / Montessori">Early Years</option>
            <option value="Primary">Primary</option>
            <option value="Secondary">Secondary / College</option>
          </select>
          <Button type="submit" className="sm:col-span-4">+ Add Course / Subject</Button>
        </form>
        <div className="flex flex-wrap gap-2">
          {subjects.map((s) => (
            <span key={s.id} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold">
              {s.name} ({s.code})
              <button
                type="button"
                onClick={async () => {
                  const res = await deleteSubjectAction(s.id);
                  if (res.ok) window.location.reload();
                }}
                className="text-red-600 hover:text-red-800 cursor-pointer"
                title={`Remove ${s.name}`}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* CBT & Assignments Builder */}
        <Card className="space-y-4">
          <Badge variant="gold">Assignments &amp; CBT</Badge>
          <h2 className="font-serif text-2xl font-bold">Publish CBT Quiz / Assignment</h2>
          <form onSubmit={handleCreateCbt} className="space-y-3">
            <input name="title" placeholder="Assessment Title *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
            <div className="grid grid-cols-2 gap-2">
              <select name="kind" className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="cbt">CBT Exam</option>
                <option value="assignment">Assignment</option>
              </select>
              <input type="number" name="duration_minutes" defaultValue={20} min={5} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select name="class_name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                {classes.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
              <select name="subject_name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                {subjects.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
              </select>
            </div>
            <div className="space-y-3">
              {cbtQuestions.map((q, idx) => (
                <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <strong className="text-xs">Question {idx + 1}</strong>
                    {cbtQuestions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setCbtQuestions((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-[11px] font-semibold text-red-700 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    value={q.prompt}
                    onChange={(e) => setCbtQuestions((prev) => prev.map((item, i) => (i === idx ? { ...item, prompt: e.target.value } : item)))}
                    placeholder={`Question ${idx + 1} prompt *`}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    required
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input value={q.a} onChange={(e) => setCbtQuestions((prev) => prev.map((item, i) => (i === idx ? { ...item, a: e.target.value } : item)))} placeholder="Option A *" className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs" required />
                    <input value={q.b} onChange={(e) => setCbtQuestions((prev) => prev.map((item, i) => (i === idx ? { ...item, b: e.target.value } : item)))} placeholder="Option B *" className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs" required />
                    <input value={q.c} onChange={(e) => setCbtQuestions((prev) => prev.map((item, i) => (i === idx ? { ...item, c: e.target.value } : item)))} placeholder="Option C *" className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs" required />
                    <input value={q.d} onChange={(e) => setCbtQuestions((prev) => prev.map((item, i) => (i === idx ? { ...item, d: e.target.value } : item)))} placeholder="Option D *" className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs" required />
                  </div>
                  <select
                    value={q.correct_index}
                    onChange={(e) => setCbtQuestions((prev) => prev.map((item, i) => (i === idx ? { ...item, correct_index: Number(e.target.value) } : item)))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  >
                    <option value={0}>Correct Answer: Option A</option>
                    <option value={1}>Correct Answer: Option B</option>
                    <option value={2}>Correct Answer: Option C</option>
                    <option value={3}>Correct Answer: Option D</option>
                  </select>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => setCbtQuestions((prev) => [...prev, { prompt: '', a: '', b: '', c: '', d: '', correct_index: 0 }])}
              >
                + Add Another Question
              </Button>
            </div>
            <Button type="submit" className="w-full">Publish Assessment ({cbtQuestions.length} Question{cbtQuestions.length === 1 ? '' : 's'})</Button>
          </form>

          <div className="pt-3 border-t border-slate-200 space-y-2">
            {cbtAssessments.map((c) => (
              <div key={c.id} className="rounded-lg border border-slate-200 p-3 text-xs flex justify-between items-center">
                <div>
                  <strong className="text-sm block">{c.title}</strong>
                  <span className="text-slate-600">{c.class_name} • {c.subject_name} • {c.duration_minutes} mins</span>
                </div>
                <Badge variant="emerald">{c.kind}</Badge>
              </div>
            ))}
          </div>
        </Card>

        {/* e-Learning Portal */}
        <Card className="space-y-4">
          <Badge variant="emerald">e-Learning Portal</Badge>
          <h2 className="font-serif text-2xl font-bold">Publish Lesson &amp; Lock with PIN</h2>
          <form onSubmit={handleCreateLesson} className="space-y-3">
            <input name="title" placeholder="Lesson Title *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
            <div className="grid grid-cols-2 gap-2">
              <select name="class_name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                {classes.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
              <select name="subject_name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                {subjects.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
              </select>
            </div>
            <textarea name="content_body" rows={3} placeholder="Lesson notes / homework instructions *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
            <div className="grid grid-cols-2 gap-2">
              <input name="video_url" placeholder="Video URL (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input name="access_pin" placeholder="Access PIN (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <Button type="submit" variant="dark" className="w-full">Publish e-Learning Lesson</Button>
          </form>

          <div className="pt-3 border-t border-slate-200 space-y-2">
            {elearningLessons.map((l) => (
              <div key={l.id} className="rounded-lg border border-slate-200 p-3 text-xs flex justify-between items-center">
                <div>
                  <strong className="text-sm block">{l.title}</strong>
                  <span className="text-slate-600">
                    {l.class_name} • {l.subject_name} • Watched: {l.watch_count} times
                  </span>
                </div>
                <Badge variant={l.access_pin ? 'gold' : 'neutral'}>
                  {l.access_pin ? `PIN: ${l.access_pin}` : 'Open'}
                </Badge>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
