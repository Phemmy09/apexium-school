'use client';

import { useEffect, useState } from 'react';
import {
  ShieldCheck,
  FileText,
  Trash2,
  ExternalLink,
  LogOut,
  CheckCircle2,
  Gift,
  UserCheck,
} from 'lucide-react';
import { PassportPhotoUploader } from '@/components/students/PassportPhotoUploader';
import { StudentIdCard } from '@/components/students/StudentIdCard';
import {
  BLOOD_GROUPS,
  GENOTYPES,
  STUDENT_DOCUMENT_STANDARDS,
  formatFileSize,
  formatStudentFullName,
  getDocumentCategoryLabel,
} from '@/lib/students/standards';
import type { StudentDocumentItem, StudentRow } from '@/lib/ledger/types';

interface SchoolCardMeta {
  name: string;
  secondary_name?: string | null;
  motto?: string;
  address?: string;
  phone?: string;
  logo_url?: string | null;
}

export function StudentSelfPortalPanel({
  schoolSlug,
  schoolMetaFallback,
  initialAdmNo = '',
  onStudentChanged,
  onLoadMyResult,
}: {
  schoolSlug: string;
  schoolMetaFallback: SchoolCardMeta;
  initialAdmNo?: string;
  onStudentChanged?: (student: StudentRow | null) => void;
  onLoadMyResult: (admissionNumber: string) => void;
}) {
  const [authMode, setAuthMode] = useState<'login' | 'activate' | 'reset_password'>('login');
  const [loadingSession, setLoadingSession] = useState(true);
  const [student, setStudent] = useState<StudentRow | null>(null);
  const [schoolMeta, setSchoolMeta] = useState<SchoolCardMeta>(schoolMetaFallback);
  const [birthdayFlags, setBirthdayFlags] = useState<{
    isStudentBirthdayToday: boolean;
    isGuardianBirthdayToday: boolean;
  }>({ isStudentBirthdayToday: false, isGuardianBirthdayToday: false });

  // Auth form states
  const [admNo, setAdmNo] = useState(initialAdmNo);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [verificationContact, setVerificationContact] = useState('');
  const [verificationEmail, setVerificationEmail] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  // Logged-in tab & feedback
  const [subTab, setSubTab] = useState<'card' | 'profile' | 'documents'>('card');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileError, setProfileError] = useState('');

  // Profile form fields
  const [formState, setFormState] = useState({
    other_name: '',
    date_of_birth: '',
    blood_group: '',
    genotype: '',
    student_email: '',
    guardian_name: '',
    guardian_phone: '',
    guardian_email: '',
    guardian_date_of_birth: '',
    emergency_contact_phone: '',
    home_address: '',
    medical_notes: '',
  });

  // Document uploader state
  const [docLabel, setDocLabel] = useState('');
  const [docCategory, setDocCategory] = useState<string>('birth_certificate');
  const [docBusy, setDocBusy] = useState(false);
  const [docMsg, setDocMsg] = useState('');
  const [docError, setDocError] = useState('');

  function hydrateStudent(stu: StudentRow, meta?: SchoolCardMeta) {
    setStudent(stu);
    if (meta) setSchoolMeta(meta);
    setFormState({
      other_name: stu.other_name ?? '',
      date_of_birth: stu.date_of_birth ?? '',
      blood_group: stu.blood_group ?? '',
      genotype: stu.genotype ?? '',
      student_email: stu.student_email ?? '',
      guardian_name: stu.guardian_name ?? '',
      guardian_phone: stu.guardian_phone ?? '',
      guardian_email: stu.guardian_email ?? '',
      guardian_date_of_birth: stu.guardian_date_of_birth ?? '',
      emergency_contact_phone: stu.emergency_contact_phone ?? '',
      home_address: stu.home_address ?? '',
      medical_notes: stu.medical_notes ?? '',
    });
    onStudentChanged?.(stu);
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(
          `/api/portal/student/profile?school_slug=${encodeURIComponent(schoolSlug)}`,
          { cache: 'no-store' }
        );
        const json = (await res.json()) as {
          ok: boolean;
          data?: {
            student: StudentRow;
            school?: SchoolCardMeta;
            birthdays?: {
              isStudentBirthdayToday: boolean;
              isGuardianBirthdayToday: boolean;
            };
          } | null;
        };
        if (active && json.ok && json.data?.student) {
          hydrateStudent(json.data.student, json.data.school);
          if (json.data.birthdays) setBirthdayFlags(json.data.birthdays);
        }
      } catch {
        // Ignore silent restore error
      } finally {
        if (active) setLoadingSession(false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolSlug]);

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    if ((authMode === 'activate' || authMode === 'reset_password') && password !== confirmPassword) {
      setAuthError('Passwords do not match.');
      return;
    }

    setAuthBusy(true);
    try {
      const res = await fetch('/api/portal/student/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: authMode,
          school_slug: schoolSlug,
          admission_number: admNo.trim(),
          password,
          verification_contact: verificationContact.trim(),
          verification_email: verificationEmail.trim(),
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { student: StudentRow; school?: SchoolCardMeta };
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error?.message || 'Unable to access student portal.');
      }
      hydrateStudent(json.data.student, json.data.school);
      setPassword('');
      setConfirmPassword('');
      // Re-fetch signed doc URLs and birthday flags
      const profRes = await fetch(
        `/api/portal/student/profile?school_slug=${encodeURIComponent(schoolSlug)}`,
        { cache: 'no-store' }
      );
      const profJson = (await profRes.json()) as {
        ok: boolean;
        data?: {
          student: StudentRow;
          birthdays?: {
            isStudentBirthdayToday: boolean;
            isGuardianBirthdayToday: boolean;
          };
        } | null;
      };
      if (profJson.ok && profJson.data?.student) {
        hydrateStudent(profJson.data.student);
        if (profJson.data.birthdays) setBirthdayFlags(profJson.data.birthdays);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
    await fetch('/api/portal/student/auth', { method: 'DELETE' });
    setStudent(null);
    setProfileMsg('');
    setProfileError('');
    onStudentChanged?.(null);
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileMsg('');
    setProfileError('');
    setSavingProfile(true);
    try {
      const res = await fetch('/api/portal/student/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formState),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { student: StudentRow };
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error?.message || 'Could not save details.');
      }
      hydrateStudent(json.data.student);
      setProfileMsg(
        'Saved! Your updated details are now synchronized with your Digital ID Card, Report Card, and School Administration.'
      );
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleDocUpload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setDocMsg('');
    setDocError('');
    const form = e.currentTarget;
    const fileInput = form.elements.namedItem('doc_file') as HTMLInputElement | null;
    const file = fileInput?.files?.[0];
    if (!file) {
      setDocError('Select a PDF, JPEG, or PNG document to upload.');
      return;
    }
    if (file.size > STUDENT_DOCUMENT_STANDARDS.maxBytes) {
      setDocError('Document exceeds the 5 MB limit.');
      return;
    }

    setDocBusy(true);
    try {
      const fd = new FormData();
      fd.append('kind', 'document');
      fd.append('label', docLabel.trim() || file.name);
      fd.append('category', docCategory);
      fd.append('file', file);

      const res = await fetch('/api/portal/student/upload', {
        method: 'POST',
        body: fd,
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { documents: StudentDocumentItem[] };
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error?.message || 'Document upload failed.');
      }
      if (student) {
        const next = { ...student, documents: json.data.documents };
        setStudent(next);
        onStudentChanged?.(next);
      }
      setDocLabel('');
      form.reset();
      setDocMsg('Document verified and saved to your student record.');
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setDocBusy(false);
    }
  }

  async function handleRemoveDoc(docId: string) {
    setDocMsg('');
    setDocError('');
    try {
      const res = await fetch('/api/portal/student/upload', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ document_id: docId }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { documents: StudentDocumentItem[] };
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error?.message || 'Could not remove document.');
      }
      if (student) {
        const next = { ...student, documents: json.data.documents };
        setStudent(next);
        onStudentChanged?.(next);
      }
      setDocMsg('Document removed.');
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  if (loadingSession) {
    return (
      <div className="print:hidden bg-white border border-[#DDD7CC] p-6 text-sm text-[#4F5A69]">
        Loading Personal Student Portal...
      </div>
    );
  }

  if (!student) {
    return (
      <section className="print:hidden bg-white border border-[#DDD7CC] p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#DDD7CC] pb-5">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-[10px] uppercase tracking-[0.22em] text-[#9E2A4B]">
              Personal Student &amp; Family Account
            </p>
            <h2 className="font-serif font-normal text-2xl sm:text-3xl text-[#132238]">
              My Student Portal, Smart ID Card &amp; Records
            </h2>
            <p className="text-sm text-[#4F5A69] leading-relaxed">
              Create your personal portal once using your Admission Number and registered
              guardian contact. Any passport photograph, date of birth, bio-data, or compliant
              document you update here automatically syncs to your ID card, report card, and
              School Administration dashboard.
            </p>
          </div>
          <div className="inline-flex border border-[#CFC8BC] text-[11px] uppercase tracking-[0.14em] shrink-0">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setAuthError('');
              }}
              className={`px-3.5 py-2 cursor-pointer transition-colors ${
                authMode === 'login' ? 'bg-[#132238] text-white' : 'bg-white text-[#4F5A69]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('activate');
                setAuthError('');
              }}
              className={`px-3.5 py-2 cursor-pointer transition-colors ${
                authMode === 'activate' ? 'bg-[#132238] text-white' : 'bg-white text-[#4F5A69]'
              }`}
            >
              Create My Portal
            </button>
          </div>
        </div>

        <form onSubmit={handleAuthSubmit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 items-end">
          <div>
            <label className="block text-[11px] uppercase tracking-[0.14em] text-[#4F5A69] mb-1.5">
              Admission Number *
            </label>
            <input
              value={admNo}
              onChange={(e) => setAdmNo(e.target.value)}
              placeholder="e.g. GT-2026-001"
              className="w-full border border-[#CFC8BC] bg-white px-3.5 py-2.5 text-sm text-[#1D2430]"
              required
            />
          </div>

          {(authMode === 'activate' || authMode === 'reset_password') && (
            <div>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#4F5A69] mb-1.5">
                {authMode === 'reset_password'
                  ? 'Registered Guardian Phone *'
                  : 'Guardian Phone or Email *'}
              </label>
              <input
                value={verificationContact}
                onChange={(e) => setVerificationContact(e.target.value)}
                placeholder="080... or parent@email.com"
                className="w-full border border-[#CFC8BC] bg-white px-3.5 py-2.5 text-sm text-[#1D2430]"
                required
              />
            </div>
          )}

          {authMode === 'reset_password' && (
            <div>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#4F5A69] mb-1.5">
                Registered Guardian Email
              </label>
              <input
                type="email"
                value={verificationEmail}
                onChange={(e) => setVerificationEmail(e.target.value)}
                placeholder="parent@email.com (if on file)"
                className="w-full border border-[#CFC8BC] bg-white px-3.5 py-2.5 text-sm text-[#1D2430]"
              />
            </div>
          )}

          <div>
            <label className="block text-[11px] uppercase tracking-[0.14em] text-[#4F5A69] mb-1.5">
              {authMode === 'login' ? 'Portal Password *' : 'Create Password (min. 8 chars) *'}
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              className="w-full border border-[#CFC8BC] bg-white px-3.5 py-2.5 text-sm text-[#1D2430]"
              required
            />
          </div>

          {(authMode === 'activate' || authMode === 'reset_password') && (
            <div>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#4F5A69] mb-1.5">
                Confirm Password *
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                minLength={8}
                className="w-full border border-[#CFC8BC] bg-white px-3.5 py-2.5 text-sm text-[#1D2430]"
                required
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={authBusy}
              className="bg-[#132238] px-6 py-2.5 text-[11px] uppercase tracking-[0.16em] font-semibold text-white hover:bg-[#1E3354] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {authBusy
                ? 'Please wait...'
                : authMode === 'login'
                  ? 'Sign In'
                  : authMode === 'activate'
                    ? 'Activate My Portal'
                    : 'Reset & Sign In'}
            </button>
            {authMode === 'login' && (
              <button
                type="button"
                onClick={() => {
                  setAuthMode('reset_password');
                  setAuthError('');
                }}
                className="text-xs text-[#9E2A4B] underline cursor-pointer"
              >
                Forgot password?
              </button>
            )}
          </div>
        </form>

        {authError && (
          <div className="border border-red-300 bg-red-50 px-4 py-2.5 text-sm text-red-800">
            {authError}
          </div>
        )}
      </section>
    );
  }

  const fullName = formatStudentFullName(student);

  return (
    <section className="print:hidden bg-white border border-[#132238]/25 overflow-hidden">
      {/* Birthday Celebration Banner when today is student's or guardian's birthday */}
      {(birthdayFlags.isStudentBirthdayToday || birthdayFlags.isGuardianBirthdayToday) && (
        <div className="bg-[#9E2A4B] text-white px-6 py-3 flex items-center gap-2.5 text-sm border-b border-[#C4A56A]">
          <Gift className="h-4 w-4 text-[#F2E3C2] shrink-0" />
          <span className="font-serif italic text-base">
            Happy Birthday,{' '}
            {birthdayFlags.isStudentBirthdayToday ? fullName : student.guardian_name || 'Parent'}!
            Warmest wishes from everyone at {schoolMeta.name}.
          </span>
        </div>
      )}

      {/* Logged-in Header Bar */}
      <div className="bg-[#132238] text-white px-6 py-5 flex flex-wrap items-center justify-between gap-4 border-b-[3px] border-[#C4A56A]">
        <div className="flex items-center gap-4 min-w-0">
          {student.photo_url ? (
            <img
              src={student.photo_url}
              alt={fullName}
              className="h-16 w-14 object-cover border-2 border-[#C4A56A] bg-white shrink-0"
            />
          ) : (
            <div className="h-16 w-14 grid place-items-center border-2 border-[#C4A56A] bg-white/10 font-serif text-lg shrink-0">
              {student.first_name.charAt(0)}
              {student.last_name.charAt(0)}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.18em] text-[#E6D6B8]">
                <UserCheck className="h-3.5 w-3.5" /> Personal Student Portal
              </span>
            </div>
            <h2 className="font-serif font-normal text-2xl text-white truncate">{fullName}</h2>
            <p className="text-xs text-white/80">
              {student.admission_number} &bull; {student.class_name} ({student.arm_name})
              {student.blood_group ? ` • Blood Group: ${student.blood_group}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onLoadMyResult(student.admission_number)}
            className="bg-[#C4A56A] px-4 py-2 text-[11px] uppercase tracking-[0.14em] font-semibold text-[#132238] hover:bg-[#D5B97F] transition-colors cursor-pointer"
          >
            Load My Report Card
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 border border-white/50 px-3.5 py-2 text-[11px] uppercase tracking-[0.14em] text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap border-b border-[#DDD7CC] bg-[#F6F4EF] px-6">
        {[
          { id: 'card', label: 'Photo & Smart ID Card' },
          { id: 'profile', label: 'My Profile & Birthdays' },
          { id: 'documents', label: `Compliant Documents (${student.documents?.length ?? 0})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`px-4 py-3 text-[11px] uppercase tracking-[0.14em] font-semibold border-b-2 transition-colors cursor-pointer ${
              subTab === t.id
                ? 'border-[#9E2A4B] text-[#132238] bg-white'
                : 'border-transparent text-[#4F5A69] hover:text-[#132238]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="p-6">
        {subTab === 'card' && (
          <div className="grid gap-8 lg:grid-cols-12 items-start">
            <div className="lg:col-span-7 space-y-4">
              <PassportPhotoUploader
                currentPhotoUrl={student.photo_url}
                studentName={fullName}
                onUploaded={(photoUrl, photoPath) => {
                  const next = { ...student, photo_url: photoUrl, photo_path: photoPath };
                  setStudent(next);
                  onStudentChanged?.(next);
                }}
              />
              <div className="border border-[#DDD7CC] bg-[#F6F4EF]/50 p-4 text-xs text-[#4F5A69] space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-[#132238]">
                  <ShieldCheck className="h-4 w-4 text-emerald-700" />
                  <span>Automatic Platform-Wide Synchronization</span>
                </div>
                <p>
                  Uploading a compliant passport photograph here updates your official ID card,
                  termly report card, campus attendance pass, and Staff Admin roster immediately.
                </p>
              </div>
            </div>

            <div className="lg:col-span-5 flex justify-center">
              <StudentIdCard
                printId="printable-student-portal-id-card"
                student={student}
                schoolName={schoolMeta.name}
                schoolMotto={schoolMeta.motto}
                schoolLogoUrl={schoolMeta.logo_url}
                schoolAddress={schoolMeta.address}
                schoolPhone={schoolMeta.phone}
              />
            </div>
          </div>
        )}

        {subTab === 'profile' && (
          <form onSubmit={handleSaveProfile} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-[#4F5A69] mb-1">
                  Other / Middle Name
                </label>
                <input
                  value={formState.other_name}
                  onChange={(e) => setFormState((s) => ({ ...s, other_name: e.target.value }))}
                  className="w-full border border-[#CFC8BC] px-3 py-2 text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-[#4F5A69] mb-1">
                  Student Date of Birth
                </label>
                <input
                  type="date"
                  value={formState.date_of_birth}
                  onChange={(e) => setFormState((s) => ({ ...s, date_of_birth: e.target.value }))}
                  className="w-full border border-[#CFC8BC] px-3 py-2 text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-[#4F5A69] mb-1">
                  Student Email (Optional)
                </label>
                <input
                  type="email"
                  value={formState.student_email}
                  onChange={(e) => setFormState((s) => ({ ...s, student_email: e.target.value }))}
                  className="w-full border border-[#CFC8BC] px-3 py-2 text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-[#4F5A69] mb-1">
                  Blood Group
                </label>
                <select
                  value={formState.blood_group}
                  onChange={(e) => setFormState((s) => ({ ...s, blood_group: e.target.value }))}
                  className="w-full border border-[#CFC8BC] px-3 py-2 text-sm bg-white"
                >
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg || 'none'} value={bg}>
                      {bg || 'Not specified'}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-[#4F5A69] mb-1">
                  Genotype
                </label>
                <select
                  value={formState.genotype}
                  onChange={(e) => setFormState((s) => ({ ...s, genotype: e.target.value }))}
                  className="w-full border border-[#CFC8BC] px-3 py-2 text-sm bg-white"
                >
                  {GENOTYPES.map((gt) => (
                    <option key={gt || 'none'} value={gt}>
                      {gt || 'Not specified'}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-[#4F5A69] mb-1">
                  Emergency Phone
                </label>
                <input
                  value={formState.emergency_contact_phone}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, emergency_contact_phone: e.target.value }))
                  }
                  placeholder="+234..."
                  className="w-full border border-[#CFC8BC] px-3 py-2 text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-[#4F5A69] mb-1">
                  Parent / Guardian Name
                </label>
                <input
                  value={formState.guardian_name}
                  onChange={(e) => setFormState((s) => ({ ...s, guardian_name: e.target.value }))}
                  className="w-full border border-[#CFC8BC] px-3 py-2 text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-[#4F5A69] mb-1">
                  Parent / Guardian Phone
                </label>
                <input
                  value={formState.guardian_phone}
                  onChange={(e) => setFormState((s) => ({ ...s, guardian_phone: e.target.value }))}
                  className="w-full border border-[#CFC8BC] px-3 py-2 text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-[#4F5A69] mb-1">
                  Parent / Guardian Email
                </label>
                <input
                  type="email"
                  value={formState.guardian_email}
                  onChange={(e) => setFormState((s) => ({ ...s, guardian_email: e.target.value }))}
                  className="w-full border border-[#CFC8BC] px-3 py-2 text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-[#4F5A69] mb-1">
                  Parent / Guardian Date of Birth
                </label>
                <input
                  type="date"
                  value={formState.guardian_date_of_birth}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, guardian_date_of_birth: e.target.value }))
                  }
                  className="w-full border border-[#CFC8BC] px-3 py-2 text-sm bg-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] uppercase tracking-[0.12em] text-[#4F5A69] mb-1">
                  Residential Address
                </label>
                <input
                  value={formState.home_address}
                  onChange={(e) => setFormState((s) => ({ ...s, home_address: e.target.value }))}
                  className="w-full border border-[#CFC8BC] px-3 py-2 text-sm bg-white"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-[11px] uppercase tracking-[0.12em] text-[#4F5A69] mb-1">
                  Medical / Allergy Notes (Visible to School Administration)
                </label>
                <textarea
                  rows={2}
                  value={formState.medical_notes}
                  onChange={(e) => setFormState((s) => ({ ...s, medical_notes: e.target.value }))}
                  className="w-full border border-[#CFC8BC] px-3 py-2 text-sm bg-white"
                />
              </div>
            </div>

            {profileMsg && (
              <p className="flex items-center gap-1.5 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{profileMsg}</span>
              </p>
            )}
            {profileError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2">
                {profileError}
              </p>
            )}

            <button
              type="submit"
              disabled={savingProfile}
              className="bg-[#132238] px-6 py-2.5 text-[11px] uppercase tracking-[0.16em] font-semibold text-white hover:bg-[#1E3354] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {savingProfile ? 'Saving & Syncing...' : 'Save My Details Everywhere'}
            </button>
          </form>
        )}

        {subTab === 'documents' && (
          <div className="space-y-6">
            <form
              onSubmit={handleDocUpload}
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end border border-[#DDD7CC] bg-[#F6F4EF]/70 p-4"
            >
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-[#4F5A69] mb-1">
                  Document Title *
                </label>
                <input
                  value={docLabel}
                  onChange={(e) => setDocLabel(e.target.value)}
                  placeholder="e.g. Birth Certificate"
                  className="w-full border border-[#CFC8BC] bg-white px-3 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-[#4F5A69] mb-1">
                  Category
                </label>
                <select
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value)}
                  className="w-full border border-[#CFC8BC] bg-white px-3 py-2 text-sm"
                >
                  {STUDENT_DOCUMENT_STANDARDS.categories.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-[0.12em] text-[#4F5A69] mb-1">
                  File (PDF, JPG, PNG &le; 5 MB)
                </label>
                <input
                  name="doc_file"
                  type="file"
                  accept="application/pdf,image/jpeg,image/png"
                  className="w-full text-xs"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={docBusy}
                className="bg-[#132238] px-4 py-2.5 text-[11px] uppercase tracking-[0.14em] font-semibold text-white hover:bg-[#1E3354] disabled:opacity-60 cursor-pointer"
              >
                {docBusy ? 'Verifying...' : 'Upload Document'}
              </button>
            </form>

            {docMsg && <p className="text-xs text-emerald-800">{docMsg}</p>}
            {docError && <p className="text-xs text-red-700">{docError}</p>}

            {(student.documents ?? []).length === 0 ? (
              <p className="text-sm text-[#4F5A69]">
                No supporting documents uploaded yet. Upload a compliant Birth Certificate,
                Immunization/Medical Card, or previous Academic Transcript above.
              </p>
            ) : (
              <div className="divide-y divide-[#DDD7CC] border border-[#DDD7CC]">
                {(student.documents ?? []).map((doc) => (
                  <div
                    key={doc.id}
                    className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <FileText className="h-4 w-4 text-[#9E2A4B] shrink-0" />
                      <div className="min-w-0">
                        <strong className="block text-[#132238] truncate">{doc.label}</strong>
                        <span className="text-[11px] text-[#4F5A69]">
                          {getDocumentCategoryLabel(doc.category)} &bull; {formatFileSize(doc.size_bytes)} &bull; Uploaded by {doc.uploaded_by}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {doc.signed_url && (
                        <a
                          href={doc.signed_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 border border-[#132238] px-3 py-1 text-[11px] uppercase tracking-[0.12em] font-semibold text-[#132238] hover:bg-[#F6F4EF]"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>View</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveDoc(doc.id)}
                        className="inline-flex items-center gap-1 text-xs text-red-700 hover:underline cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
