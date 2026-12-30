'use client';

import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { TurnstileWidget } from '@/components/security/TurnstileWidget';

interface ProgramOption {
  slug: string;
  title: string;
  class_levels: string[];
}

interface SessionOption {
  id: string;
  name: string;
  application_fee_kobo: number;
}

export function AdmissionsClient({
  schoolSlug,
  schoolName,
  privacyNotice,
  sessions,
  programs,
}: {
  schoolSlug: string;
  schoolName: string;
  privacyNotice: string;
  sessions: SessionOption[];
  programs: ProgramOption[];
}) {
  const [selectedProgram, setSelectedProgram] = useState(programs[0]?.title ?? '');
  const activeLevels =
    programs.find((p) => p.title === selectedProgram)?.class_levels ?? [];

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileKey, setTurnstileKey] = useState(0);
  const [submittedApp, setSubmittedApp] = useState<{
    application_number: string;
    student_name: string;
    section: string;
    class_applying: string;
    parent_email?: string;
  } | null>(null);

  const [lookupNumber, setLookupNumber] = useState('');
  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupResult, setLookupResult] = useState<{
    application_number: string;
    status: string;
    section: string;
    class_applying: string;
    staff_notes: string;
  } | null>(null);
  const [lookupError, setLookupError] = useState('');

  // Campus Tour Booking state
  const [tourBusy, setTourBusy] = useState(false);
  const [tourMsg, setTourMsg] = useState('');
  const [tourError, setTourError] = useState('');
  const [tourTurnstileToken, setTourTurnstileToken] = useState('');
  const [tourTurnstileKey, setTourTurnstileKey] = useState(0);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setErrorMsg('');
    setSubmitting(true);

    const formData = new FormData(form);
    const parentEmail = String(formData.get('parent_email') ?? '');
    const payload = {
      school_slug: schoolSlug,
      session_id: String(formData.get('session_id') ?? ''),
      student_first_name: String(formData.get('student_first_name') ?? ''),
      student_last_name: String(formData.get('student_last_name') ?? ''),
      student_other_name: String(formData.get('student_other_name') ?? ''),
      date_of_birth: String(formData.get('date_of_birth') ?? ''),
      gender: String(formData.get('gender') ?? 'Female'),
      section: String(formData.get('section') ?? ''),
      class_applying: String(formData.get('class_applying') ?? ''),
      previous_school: String(formData.get('previous_school') ?? ''),
      parent_name: String(formData.get('parent_name') ?? ''),
      parent_relationship: String(formData.get('parent_relationship') ?? 'Parent / Guardian'),
      parent_phone: String(formData.get('parent_phone') ?? ''),
      parent_email: parentEmail,
      parent_date_of_birth: String(formData.get('parent_date_of_birth') ?? ''),
      home_address: String(formData.get('home_address') ?? ''),
      medical_notes: String(formData.get('medical_notes') ?? ''),
      consent_accepted: formData.get('consent_accepted') === 'on',
      honeypot: String(formData.get('website_url') ?? ''),
      turnstile_token: turnstileToken || String(formData.get('cf-turnstile-response') ?? ''),
    };

    try {
      const res = await fetch('/api/admissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: {
          application_number: string;
          student_name: string;
          section: string;
          class_applying: string;
        };
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error?.message || 'Unable to submit application.');
      }
      setSubmittedApp({ ...json.data, parent_email: parentEmail });
      form.reset();
      setTurnstileToken('');
      setTurnstileKey((k) => k + 1);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setLookupError('');
    setLookupResult(null);

    try {
      const res = await fetch('/api/admissions/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          school_slug: schoolSlug,
          application_number: lookupNumber,
          parent_phone: lookupPhone,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: {
          application_number: string;
          status: string;
          section: string;
          class_applying: string;
          staff_notes: string;
        };
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error?.message || 'Application not found.');
      }
      setLookupResult(json.data);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Lookup failed.');
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-12 items-start">
      <div className="lg:col-span-8">
        <Card>
          <h2 className="font-serif text-2xl font-bold mb-1">Online Admission Form</h2>
          <p className="text-sm text-slate-600 mb-6">
            Apply to {schoolName}. Your personal details are protected under the Nigeria Data Protection Act (NDPA).
          </p>

          {sessions.length === 0 ? (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900">
              No admission session is currently open. Please contact the school office.
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
              {/* Honeypot field for bot protection */}
              <input type="text" name="website_url" className="hidden" tabIndex={-1} autoComplete="off" />

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Admission Session *</label>
                <select name="session_id" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required>
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Student First Name *</label>
                <input name="student_first_name" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Student Surname *</label>
                <input name="student_last_name" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Other Name</label>
                <input name="student_other_name" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Date of Birth *</label>
                <input type="date" name="date_of_birth" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Gender *</label>
                <select name="gender" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Previous School</label>
                <input name="previous_school" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Academic Section *</label>
                <select
                  name="section"
                  value={selectedProgram}
                  onChange={(e) => setSelectedProgram(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                >
                  {programs.map((p) => (
                    <option key={p.slug} value={p.title}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Class Applying For *</label>
                <select name="class_applying" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required>
                  {activeLevels.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Parent / Guardian Name *</label>
                <input name="parent_name" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Relationship *</label>
                <select name="parent_relationship" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                  <option value="Mother">Mother</option>
                  <option value="Father">Father</option>
                  <option value="Guardian">Guardian</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Parent Phone (e.g. 080... or +234...) *</label>
                <input name="parent_phone" placeholder="+2348012345678" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Parent Email *</label>
                <input type="email" name="parent_email" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Parent / Guardian Date of Birth (Optional — for birthday wishes)</label>
                <input type="date" name="parent_date_of_birth" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Residential Address *</label>
                <input name="home_address" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Medical or Learning Notes (Optional)</label>
                <textarea name="medical_notes" rows={3} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>

              <div className="sm:col-span-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-700 border border-slate-200">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input type="checkbox" name="consent_accepted" required className="mt-0.5" />
                  <span>{privacyNotice}</span>
                </label>
              </div>

              <div className="sm:col-span-2">
                <TurnstileWidget onToken={setTurnstileToken} resetKey={turnstileKey} />
              </div>

              {errorMsg && (
                <div className="sm:col-span-2 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
                  {errorMsg}
                </div>
              )}

              <div className="sm:col-span-2">
                <Button type="submit" disabled={submitting} className="w-full">
                  {submitting ? 'Submitting Application...' : 'Submit Online Application'}
                </Button>
              </div>
            </form>
          )}

          {submittedApp && (
            <div className="mt-6 rounded-2xl border-2 border-emerald-300 bg-emerald-50 p-5 space-y-2">
              <Badge variant="emerald">Application Submitted</Badge>
              <h3 className="font-bold text-lg text-emerald-950">
                Reference Code: {submittedApp.application_number}
              </h3>
              <p className="text-sm text-emerald-900">
                Applicant: <strong>{submittedApp.student_name}</strong> ({submittedApp.section} —{' '}
                {submittedApp.class_applying})
              </p>
              <p className="text-xs text-emerald-800">
                A confirmation email with your reference code{' '}
                <strong>{submittedApp.application_number}</strong> has been sent to{' '}
                <strong>{submittedApp.parent_email || 'your registered email'}</strong>. Keep this code
                and your registered phone number to track your admission status.
              </p>
            </div>
          )}
        </Card>
      </div>

      <div className="lg:col-span-4 space-y-5">
        <Card>
          <h3 className="font-bold text-lg mb-1">Track Application Status</h3>
          <p className="text-xs text-slate-600 mb-4">
            Both your Reference Code and registered Phone Number are required to protect student privacy.
          </p>
          <form onSubmit={handleLookup} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Reference Code</label>
              <input
                value={lookupNumber}
                onChange={(e) => setLookupNumber(e.target.value)}
                placeholder="APP-2027-..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Parent Phone Number</label>
              <input
                value={lookupPhone}
                onChange={(e) => setLookupPhone(e.target.value)}
                placeholder="080... or +234..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </div>
            <Button type="submit" variant="dark" className="w-full">
              Check Status
            </Button>
          </form>

          {lookupError && (
            <div className="mt-3 rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700">
              {lookupError}
            </div>
          )}
          {lookupResult && (
            <div className="mt-4 rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm space-y-1">
              <div className="font-bold">{lookupResult.application_number}</div>
              <div>
                {lookupResult.section} — {lookupResult.class_applying}
              </div>
              <div>
                Status: <Badge variant="gold">{lookupResult.status.replace(/_/g, ' ')}</Badge>
              </div>
              {lookupResult.status === 'admitted' && (
                <a
                  href={`/s/${schoolSlug}/admissions/letter/${encodeURIComponent(lookupResult.application_number)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-block rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-600"
                >
                  View / Print Official Offer Letter →
                </a>
              )}
              {lookupResult.staff_notes && (
                <p className="text-xs text-slate-700 pt-1">Note: {lookupResult.staff_notes}</p>
              )}
            </div>
          )}
        </Card>

        <Card>
          <Badge variant="gold">Visit Us</Badge>
          <h3 className="font-bold text-lg mt-2 mb-1">Book a Campus Tour</h3>
          <p className="text-xs text-slate-600 mb-4">
            Schedule a guided visit to meet our educators and inspect our classrooms before enrolling.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              setTourBusy(true);
              setTourMsg('');
              setTourError('');
              const fd = new FormData(form);
              try {
                const res = await fetch('/api/admissions/tour', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    school_slug: schoolSlug,
                    parent_name: String(fd.get('parent_name') ?? ''),
                    parent_email: String(fd.get('parent_email') ?? ''),
                    parent_phone: String(fd.get('parent_phone') ?? ''),
                    preferred_date: String(fd.get('preferred_date') ?? ''),
                    preferred_time: String(fd.get('preferred_time') ?? '10:00 AM'),
                    section_interest: String(fd.get('section_interest') ?? ''),
                    notes: String(fd.get('notes') ?? ''),
                    turnstile_token: tourTurnstileToken,
                  }),
                });
                const json = (await res.json()) as { ok: boolean; error?: { message: string } };
                if (!res.ok || !json.ok) {
                  throw new Error(json.error?.message || 'Unable to book tour.');
                }
                form.reset();
                setTourTurnstileToken('');
                setTourTurnstileKey((k) => k + 1);
                setTourMsg('Campus tour booked! Confirmation emailed to you.');
              } catch (err) {
                setTourError(err instanceof Error ? err.message : 'Booking failed.');
              } finally {
                setTourBusy(false);
              }
            }}
            className="space-y-3"
          >
            <input name="parent_name" placeholder="Your Full Name *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
            <input type="email" name="parent_email" placeholder="Your Email *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
            <input name="parent_phone" placeholder="Phone Number *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
            <div className="grid grid-cols-2 gap-2">
              <input type="date" name="preferred_date" className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs" required />
              <select name="preferred_time" defaultValue="10:00 AM" className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs">
                <option value="09:00 AM">09:00 AM</option>
                <option value="10:00 AM">10:00 AM</option>
                <option value="12:00 PM">12:00 PM</option>
                <option value="02:00 PM">02:00 PM</option>
              </select>
            </div>
            <select name="section_interest" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="">Section of Interest (Optional)</option>
              {programs.map((p) => (
                <option key={p.slug} value={p.title}>{p.title}</option>
              ))}
            </select>
            <textarea name="notes" rows={2} placeholder="Any questions? (Optional)" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <TurnstileWidget onToken={setTourTurnstileToken} resetKey={tourTurnstileKey} />
            {tourMsg && <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-900">{tourMsg}</div>}
            {tourError && <div className="rounded-lg bg-red-50 border border-red-200 p-2.5 text-xs text-red-700">{tourError}</div>}
            <Button type="submit" disabled={tourBusy} className="w-full">
              {tourBusy ? 'Scheduling...' : 'Schedule Campus Tour'}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
