'use client';

import { useState } from 'react';
import { Sparkles, Send } from 'lucide-react';
import {
  addControlPanelItemAction,
  updateTeacherPermissionsAction,
  updatePortalTogglesAndBankAction,
  createCbtAssessmentAction,
  createElearningLessonAction,
  updateStaffBirthdayAction,
} from '@/app/actions/portal-admin';
import { updateSchoolSettingsAction } from '@/app/actions/admin';
import { getPublicAssetUrl } from '@/lib/tenant/assets';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { PortalOtherToggles, SchoolSettings } from '@/types/database';
import type { StaffProfileView } from '@/components/admin/AttendanceReportsTab';

export function AiAssistantTab({
  settings,
  classes,
  subjects,
}: {
  settings: SchoolSettings;
  classes: Array<{ id: string; name: string }>;
  subjects: Array<{ id: string; name: string }>;
}) {
  const [kind, setKind] = useState<'lesson_note' | 'cbt_questions' | 'cbt_from_note'>('lesson_note');
  const [className, setClassName] = useState(classes[0]?.name ?? 'Basic 3');
  const [subjectName, setSubjectName] = useState(subjects[0]?.name ?? 'English Language');
  const [topic, setTopic] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    title: string;
    content: string;
    provider: string;
    questions?: Array<{ prompt: string; options: [string, string, string, string]; correct_index: number }>;
  } | null>(null);
  const [savedNotice, setSavedNotice] = useState('');

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!topic.trim()) return;
    setLoading(true);
    setSavedNotice('');
    try {
      const res = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind,
          class_name: className,
          subject_name: subjectName,
          topic,
        }),
      });
      const json = (await res.json()) as { ok: boolean; data?: typeof result };
      if (json.ok && json.data) {
        setResult(json.data);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-100 px-4 py-3 text-xs font-semibold">
        <span>AI Usage Balance: School bal: {settings.ai_token_balance ?? 5000} | Personal: 0</span>
        <Badge variant="gold">AI Teaching Assistant</Badge>
      </div>

      <div className="text-center space-y-4">
        <h2 className="font-serif text-3xl font-bold">What can I help with?</h2>
        <div className="flex flex-wrap justify-center gap-2">
          {[
            { id: 'lesson_note', label: 'Generate Lesson Notes' },
            { id: 'cbt_questions', label: 'Generate CBT Questions' },
            { id: 'cbt_from_note', label: 'Generate CBT from Lesson Note' },
          ].map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setKind(chip.id as typeof kind)}
              className={`rounded-full border px-4 py-2 text-xs font-semibold cursor-pointer ${
                kind === chip.id ? 'bg-slate-950 text-amber-300 border-amber-500' : 'bg-white border-slate-300 text-slate-700'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 inline mr-1" />
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleGenerate} className="grid gap-3 sm:grid-cols-3 max-w-3xl mx-auto">
        <select value={className} onChange={(e) => setClassName(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
          {classes.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
        </select>
        <select value={subjectName} onChange={(e) => setSubjectName(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
          {subjects.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
        </select>
        <div className="flex gap-2 sm:col-span-3">
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Ask Anything — enter topic (e.g., Fractions, Parts of Speech, Photosynthesis)..."
            className="flex-1 rounded-full border border-slate-300 px-4 py-2.5 text-sm"
            required
          />
          <Button type="submit" disabled={loading} className="rounded-full px-5">
            <Send className="h-4 w-4" /> {loading ? 'Generating...' : 'Generate'}
          </Button>
        </div>
      </form>

      {result && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50/50 p-5 space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-lg">{result.title}</h3>
            <Badge variant="neutral">{result.provider}</Badge>
          </div>
          <pre className="whitespace-pre-wrap font-sans text-sm text-slate-800">{result.content}</pre>

          {result.questions && (
            <div className="space-y-2">
              {result.questions.map((q, idx) => (
                <div key={idx} className="rounded-lg bg-white p-3 border border-slate-200 text-xs">
                  <strong>Q{idx + 1}: {q.prompt}</strong>
                  <div className="mt-1 text-slate-600">Options: {q.options.join(' | ')}</div>
                </div>
              ))}
            </div>
          )}

          {savedNotice && <p className="text-xs font-semibold text-emerald-700">{savedNotice}</p>}

          <div className="flex flex-wrap gap-2">
            {result.questions ? (
              <Button
                size="sm"
                onClick={async () => {
                  const res = await createCbtAssessmentAction({
                    title: result.title,
                    kind: 'cbt',
                    class_name: className,
                    subject_name: subjectName,
                    duration_minutes: 20,
                    questions: result.questions!,
                  });
                  if (res.ok) setSavedNotice('Published straight to Assignments & CBT!');
                }}
              >
                Publish Questions to CBT Portal
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={async () => {
                  const res = await createElearningLessonAction({
                    title: result.title,
                    class_name: className,
                    subject_name: subjectName,
                    content_body: result.content,
                  });
                  if (res.ok) setSavedNotice('Published straight to e-Learning Portal!');
                }}
              >
                Publish Lesson to e-Learning Portal
              </Button>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}

export function ControlPanelTab({
  schoolName = '',
  settings,
  classes,
  subjects,
  staffProfiles,
}: {
  schoolName?: string;
  settings: SchoolSettings;
  classes: Array<{ id: string; name: string; section: string }>;
  subjects: Array<{ id: string; name: string; code: string }>;
  staffProfiles: StaffProfileView[];
}) {
  const [step, setStep] = useState<'classes' | 'subjects' | 'teachers' | 'profile' | 'branding' | 'other'>('classes');
  const [feedback, setFeedback] = useState('');

  const defaultToggles: PortalOtherToggles = settings.portal_toggles ?? {
    limit_archives_to_admins: false,
    limit_timeline_to_admins: false,
    only_admins_student_chart: false,
    show_first_name_first: false,
    restrict_cbt_to_creator: false,
    show_student_photos_on_reports: true,
    enable_exam_api_access: false,
  };

  return (
    <div className="grid gap-6 md:grid-cols-12 items-start">
      {/* Left Vertical Control Panel Stepper */}
      <div className="md:col-span-4 space-y-2">
        {[
          { id: 'classes', title: 'Add/Remove Classes', sub: 'Creche, Reception, Nursery, Basic, JSS, S.S', badge: '*new' },
          { id: 'subjects', title: 'Add/Remove Subjects', sub: 'Manage school curriculum subjects' },
          { id: 'teachers', title: 'Teacher Access', sub: 'Manage per-teacher permissions', badge: '*new' },
          { id: 'profile', title: 'Update School Profile', sub: 'Address, Phone, Email, Portal Links' },
          { id: 'branding', title: 'School Logo, Signature & Stamp', sub: 'Report card & receipt branding' },
          { id: 'other', title: 'Other Settings', sub: 'Grading split & 7 privacy/feature toggles' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setStep(item.id as typeof step)}
            className={`w-full text-left rounded-xl p-3.5 border transition cursor-pointer ${
              step === item.id ? 'bg-emerald-800 text-white border-emerald-900' : 'bg-white border-slate-200 text-slate-900 hover:border-amber-400'
            }`}
          >
            <div className="flex justify-between items-center">
              <strong className="text-sm">{item.title}</strong>
              {item.badge && <span className="text-[11px] font-bold text-red-400">{item.badge}</span>}
            </div>
            <span className={`text-[11px] block mt-0.5 ${step === item.id ? 'text-emerald-100' : 'text-slate-500'}`}>
              {item.sub}
            </span>
          </button>
        ))}
      </div>

      {/* Right Content Area */}
      <div className="md:col-span-8">
        {feedback && (
          <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
            {feedback}
          </div>
        )}

        {step === 'classes' && (
          <Card className="space-y-4">
            <h3 className="font-bold text-lg">School Classes</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                await addControlPanelItemAction('class', {
                  name: String(fd.get('name') ?? ''),
                  secondary: String(fd.get('section') ?? 'Primary School (Basic 1–6)'),
                });
                window.location.reload();
              }}
              className="flex flex-wrap gap-2"
            >
              <input name="name" placeholder="New Class Name (e.g., Nursery 3)" className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              <select name="section" className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="Early Years / Montessori">Early Years / Montessori</option>
                <option value="Primary School (Basic 1–6)">Primary School (Basic 1–6)</option>
                <option value="Secondary College">Secondary College</option>
              </select>
              <Button type="submit">Add Class</Button>
            </form>
            <div className="grid gap-2 sm:grid-cols-2">
              {classes.map((c) => (
                <div key={c.id} className="rounded-lg border border-slate-200 px-3 py-2.5 flex justify-between items-center text-sm">
                  <strong>{c.name}</strong>
                  <span className="text-[11px] text-slate-500">{c.section}</span>
                </div>
              ))}
            </div>
          </Card>
        )}

        {step === 'subjects' && (
          <Card className="space-y-4">
            <h3 className="font-bold text-lg">Subjects Catalog</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                await addControlPanelItemAction('subject', {
                  name: String(fd.get('name') ?? ''),
                  secondary: String(fd.get('code') ?? ''),
                });
                window.location.reload();
              }}
              className="flex flex-wrap gap-2"
            >
              <input name="name" placeholder="Subject Name (e.g., Agricultural Science)" className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              <input name="code" placeholder="Code (e.g., AGR)" className="w-28 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <Button type="submit">Add Subject</Button>
            </form>
            <div className="flex flex-wrap gap-2">
              {subjects.map((s) => (
                <Badge key={s.id} variant="neutral">{s.name} ({s.code})</Badge>
              ))}
            </div>
          </Card>
        )}

        {step === 'teachers' && (
          <Card className="space-y-4">
            <h3 className="font-bold text-lg">Manage Teacher Access</h3>
            <div className="space-y-3">
              {staffProfiles.map((sp) => (
                <div key={sp.id} className="rounded-xl border border-slate-200 p-4 space-y-2">
                  <div className="flex justify-between items-center">
                    <strong>{sp.full_name}</strong>
                    <Badge variant="gold">{sp.role_title}</Badge>
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs">
                    {(['can_process_results', 'can_create_cbt', 'can_mark_attendance', 'can_post_timeline'] as const).map((perm) => (
                      <label key={perm} className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          defaultChecked={Boolean(sp.permissions?.[perm])}
                          onChange={async (e) => {
                            await updateTeacherPermissionsAction(sp.id, {
                              ...sp.permissions,
                              [perm]: e.target.checked,
                            });
                            setFeedback(`Updated permissions for ${sp.full_name}.`);
                          }}
                        />
                        <span>{perm.replace(/^can_/, '').replace(/_/g, ' ')}</span>
                      </label>
                    ))}
                  </div>
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
                    <label className="font-semibold text-slate-600">Date of Birth:</label>
                    <input
                      type="date"
                      defaultValue={sp.date_of_birth ?? ''}
                      onChange={async (e) => {
                        const res = await updateStaffBirthdayAction(sp.id, e.target.value || null);
                        setFeedback(
                          res.ok
                            ? `Saved date of birth for ${sp.full_name}.`
                            : res.error.message
                        );
                      }}
                      className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs bg-white"
                    />
                    <span className="text-[11px] text-slate-500">Used for school birthday celebrations</span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {step === 'profile' && (
          <Card className="space-y-4">
            <h3 className="font-bold text-lg">Update School Profile &amp; Payment Settings</h3>
            <p className="text-xs text-slate-600">
              Update your school identity, vision, mission, contact details, and Paystack subaccount directly — changes go live immediately on your public website and receipts.
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const secVal = String(fd.get('secondary_name') ?? '').trim();
                const res = await updateSchoolSettingsAction({
                  schoolName: String(fd.get('school_name') ?? ''),
                  secondaryName: secVal || undefined,
                  motto: String(fd.get('motto') ?? ''),
                  tagline: String(fd.get('tagline') ?? ''),
                  vision: String(fd.get('vision') ?? ''),
                  mission: String(fd.get('mission') ?? ''),
                  whatsappNumber: String(fd.get('whatsapp_number') ?? ''),
                  campusAddress: String(fd.get('campus_address') ?? ''),
                  phonePrimary: String(fd.get('phone_primary') ?? ''),
                  contactEmail: String(fd.get('contact_email') ?? ''),
                  leadershipEmail: String(fd.get('leadership_email') ?? ''),
                  schoolCode: String(fd.get('school_code') ?? ''),
                  paystackSubaccountCode: String(fd.get('paystack_subaccount_code') ?? ''),
                  bankPaymentInstructions: String(fd.get('bank_payment_instructions') ?? ''),
                  currencyCode: (String(fd.get('currency_code') ?? 'NGN') as 'NGN' | 'GHS' | 'KES' | 'ZAR' | 'GBP' | 'USD'),
                });
                setFeedback(res.ok ? 'School Profile updated and live!' : res.error.message);
              }}
              className="grid gap-3 sm:grid-cols-2"
            >
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Primary School Name</label>
                <input name="school_name" defaultValue={schoolName} placeholder="School Name" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Secondary / College Name (optional)</label>
                <input name="secondary_name" placeholder="e.g., Your School College" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">School Motto</label>
                <input name="motto" defaultValue={settings.motto} placeholder="School Motto" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Hero Tagline</label>
                <input name="tagline" defaultValue={settings.tagline} placeholder="Short tagline shown on your website" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Vision Statement</label>
                <textarea name="vision" defaultValue={settings.vision} rows={2} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Mission Statement</label>
                <textarea name="mission" defaultValue={settings.mission} rows={2} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <input name="campus_address" defaultValue={settings.campus_address} placeholder="School Address" className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input name="phone_primary" defaultValue={settings.phone_primary} placeholder="Contact Phone" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input name="whatsapp_number" defaultValue={settings.whatsapp_number} placeholder="WhatsApp Number (+234...)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input name="contact_email" defaultValue={settings.contact_email} placeholder="School Office Email" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input name="leadership_email" defaultValue={settings.leadership_email} placeholder="Proprietress / Owner Email" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input name="school_code" defaultValue={settings.school_code} placeholder="School Code" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <select name="currency_code" defaultValue={settings.portal_toggles?.currency_code ?? 'NGN'} className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
                <option value="NGN">Currency: NGN (₦)</option>
                <option value="USD">Currency: USD ($)</option>
                <option value="GBP">Currency: GBP (£)</option>
                <option value="GHS">Currency: GHS (GH₵)</option>
                <option value="KES">Currency: KES (KSh)</option>
                <option value="ZAR">Currency: ZAR (R)</option>
              </select>
              <input name="paystack_subaccount_code" defaultValue={settings.paystack_subaccount_code} placeholder="Paystack Subaccount (ACCT_...)" className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <textarea name="bank_payment_instructions" defaultValue={settings.bank_payment_instructions} rows={2} placeholder="Bank / Payment Instructions" className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <Button type="submit" className="sm:col-span-2">Save Profile</Button>
            </form>
          </Card>
        )}

        {step === 'branding' && (
          <Card className="space-y-4">
            <h3 className="font-bold text-lg">School Logo, Stamp &amp; Principal&apos;s Signature</h3>
            <p className="text-xs text-slate-600">
              Upload PNG, JPG, or WebP images (transparent PNG recommended for Stamp &amp; Signature). Assets appear automatically on Report Cards and Official Receipts.
            </p>
            <div className="grid gap-4 sm:grid-cols-3">
              {[
                { target: 'logo', label: 'School Logo', path: settings.logo_path, border: 'border-slate-200' },
                { target: 'stamp', label: 'School Stamp (Transparent PNG)', path: settings.stamp_path, border: 'border-red-300' },
                { target: 'signature', label: "Principal's Signature", path: settings.principal_signature_path, border: 'border-slate-300' },
              ].map((slot) => {
                const url = getPublicAssetUrl(slot.path ?? null);
                return (
                  <div key={slot.target} className={`rounded-xl border border-dashed ${slot.border} p-4 text-center space-y-3`}>
                    <strong className="text-xs block">{slot.label}</strong>
                    {url ? (
                      <img src={url} alt={slot.label} className="h-24 w-24 mx-auto rounded-lg object-contain border bg-white p-1" />
                    ) : (
                      <div className="h-24 w-24 mx-auto rounded-lg bg-slate-100 grid place-items-center text-[11px] text-slate-400">
                        Not uploaded
                      </div>
                    )}
                    <label className="inline-block rounded-lg bg-slate-950 px-3 py-1.5 text-xs font-semibold text-amber-300 cursor-pointer hover:bg-slate-800">
                      Upload Image
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setFeedback(`Uploading ${slot.label}...`);
                          const fd = new FormData();
                          fd.append('file', file);
                          fd.append('folder', 'branding');
                          fd.append('target', slot.target);
                          const res = await fetch('/api/admin/upload', { method: 'POST', body: fd });
                          const json = (await res.json()) as { ok: boolean; error?: { message: string } };
                          if (res.ok && json.ok) {
                            setFeedback(`${slot.label} uploaded!`);
                            window.location.reload();
                          } else {
                            setFeedback(json.error?.message || `Failed to upload ${slot.label}.`);
                          }
                        }}
                      />
                    </label>
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        {step === 'other' && (
          <Card className="space-y-4">
            <h3 className="font-bold text-lg">Other Settings &amp; Grading Split</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const res = await updatePortalTogglesAndBankAction({
                  bank_account_number: settings.bank_account_number ?? '',
                  bank_name: settings.bank_name ?? '',
                  ca1_max: Number(fd.get('ca1_max') ?? 20),
                  ca2_max: Number(fd.get('ca2_max') ?? 20),
                  exam_max: Number(fd.get('exam_max') ?? 60),
                  portal_toggles: {
                    limit_archives_to_admins: fd.get('limit_archives_to_admins') === 'on',
                    limit_timeline_to_admins: fd.get('limit_timeline_to_admins') === 'on',
                    only_admins_student_chart: fd.get('only_admins_student_chart') === 'on',
                    show_first_name_first: fd.get('show_first_name_first') === 'on',
                    restrict_cbt_to_creator: fd.get('restrict_cbt_to_creator') === 'on',
                    show_student_photos_on_reports: fd.get('show_student_photos_on_reports') === 'on',
                    enable_exam_api_access: fd.get('enable_exam_api_access') === 'on',
                  },
                });
                setFeedback(res.ok ? 'Portal & grading settings saved!' : res.error.message);
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">1st CA Max</label>
                  <input type="number" name="ca1_max" defaultValue={settings.ca1_max ?? 20} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">2nd CA Max</label>
                  <input type="number" name="ca2_max" defaultValue={settings.ca2_max ?? 20} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Exam Max</label>
                  <input type="number" name="exam_max" defaultValue={settings.exam_max ?? 60} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
              </div>

              <div className="space-y-2.5 text-sm">
                {[
                  { key: 'limit_archives_to_admins', label: 'Limit Archives to Admins Only' },
                  { key: 'limit_timeline_to_admins', label: 'Limit Timeline Posting to Admins Only' },
                  { key: 'only_admins_student_chart', label: 'Only Admins should view Student Count Chart' },
                  { key: 'show_first_name_first', label: "Show Student's First name first before Surname" },
                  { key: 'restrict_cbt_to_creator', label: 'Restrict CBT questions to only the teacher that created it and Admins' },
                  { key: 'show_student_photos_on_reports', label: 'Show Student Pictures in Report Cards' },
                  { key: 'enable_exam_api_access', label: 'Enable API access for your exam records', highlight: true },
                ].map((item) => (
                  <label key={item.key} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5 cursor-pointer">
                    <span className={item.highlight ? 'text-red-700 font-medium' : ''}>{item.label}</span>
                    <input
                      type="checkbox"
                      name={item.key}
                      defaultChecked={Boolean(defaultToggles[item.key as keyof PortalOtherToggles])}
                    />
                  </label>
                ))}
              </div>
              <Button type="submit" variant="dark" className="w-full">Save Settings</Button>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
