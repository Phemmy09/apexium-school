'use client';

import { useState } from 'react';
import {
  Users,
  Award,
  FileEdit,
  MonitorPlay,
  QrCode,
  Archive,
  SlidersHorizontal,
  Plus,
  Search,
  FileText,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import {
  addStudentAction,
  updateStudentAction,
  importStudentsCsvAction,
  toggleStudentAttendanceRestrictionAction,
} from '@/app/actions/portal-admin';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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

export interface ClassSpec {
  id: string;
  name: string;
  section: string;
}

const BAR_COLORS = ['#22c55e', '#eab308', '#ef4444', '#3b82f6'];

export function SchoolPortalTab({
  schoolName,
  schoolSlug,
  schoolMotto = '',
  schoolLogoUrl = null,
  schoolAddress = '',
  schoolPhone = '',
  classes,
  students,
  onNavigateTab,
}: {
  schoolName: string;
  schoolSlug: string;
  schoolMotto?: string;
  schoolLogoUrl?: string | null;
  schoolAddress?: string;
  schoolPhone?: string;
  classes: ClassSpec[];
  students: StudentRow[];
  onNavigateTab: (tab: string) => void;
}) {
  const [localPatches, setLocalPatches] = useState<Record<string, Partial<StudentRow>>>({});
  const studentRows: StudentRow[] = students.map((s) =>
    localPatches[s.id] ? { ...s, ...localPatches[s.id] } : s
  );

  const [selectedClass, setSelectedClass] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [showImportForm, setShowImportForm] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [editingStudent, setEditingStudent] = useState<StudentRow | null>(null);
  const [idCardStudent, setIdCardStudent] = useState<StudentRow | null>(null);
  const [feedback, setFeedback] = useState('');

  // Admin document upload inside Edit Student Modal
  const [docLabel, setDocLabel] = useState('');
  const [docCategory, setDocCategory] = useState<string>('birth_certificate');
  const [docBusy, setDocBusy] = useState(false);
  const [docMsg, setDocMsg] = useState('');

  function patchLocalStudent(studentId: string, patch: Partial<StudentRow>) {
    setLocalPatches((prev) => ({
      ...prev,
      [studentId]: { ...(prev[studentId] ?? {}), ...patch },
    }));
    setEditingStudent((prev) =>
      prev && prev.id === studentId ? { ...prev, ...patch } : prev
    );
    setIdCardStudent((prev) =>
      prev && prev.id === studentId ? { ...prev, ...patch } : prev
    );
  }

  const classCounts = classes.map((cls, idx) => ({
    name: cls.name,
    count: studentRows.filter((s) => s.class_name === cls.name).length,
    color: BAR_COLORS[idx % BAR_COLORS.length]!,
  }));
  const maxCount = Math.max(15, ...classCounts.map((c) => c.count));

  const filteredStudents = studentRows.filter((s) => {
    const matchClass = selectedClass === 'All' || s.class_name === selectedClass;
    const term = search.trim().toLowerCase();
    const matchSearch =
      !term ||
      `${s.first_name} ${s.other_name ?? ''} ${s.last_name} ${s.admission_number} ${s.class_name}`
        .toLowerCase()
        .includes(term);
    return matchClass && matchSearch;
  });

  async function handleAddStudent(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback('');
    const fd = new FormData(e.currentTarget);
    const className = String(fd.get('class_name') ?? 'Basic 1');
    const matchedClass = classes.find((c) => c.name === className);
    const res = await addStudentAction({
      first_name: String(fd.get('first_name') ?? ''),
      other_name: String(fd.get('other_name') ?? ''),
      last_name: String(fd.get('last_name') ?? ''),
      gender: (String(fd.get('gender') ?? 'Female') as 'Female' | 'Male'),
      class_name: className,
      section: matchedClass?.section || 'Primary School (Basic 1–6)',
      arm_name: String(fd.get('arm_name') ?? 'A'),
      date_of_birth: String(fd.get('date_of_birth') ?? '') || null,
      blood_group: String(fd.get('blood_group') ?? ''),
      genotype: String(fd.get('genotype') ?? ''),
      student_email: String(fd.get('student_email') ?? ''),
      guardian_name: String(fd.get('guardian_name') ?? ''),
      guardian_phone: String(fd.get('guardian_phone') ?? ''),
      guardian_email: String(fd.get('guardian_email') ?? ''),
      guardian_date_of_birth: String(fd.get('guardian_date_of_birth') ?? '') || null,
      emergency_contact_phone: String(fd.get('emergency_contact_phone') ?? ''),
      home_address: String(fd.get('home_address') ?? ''),
      medical_notes: String(fd.get('medical_notes') ?? ''),
    });
    if (!res.ok) {
      setFeedback(res.error.message);
      return;
    }
    window.location.reload();
  }

  return (
    <div className="space-y-6">
      {/* School Portal Highlights Banner */}
      <div className="rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="rounded bg-red-600 px-2 py-0.5 font-bold text-white">New</span>
          <span className="font-medium text-slate-800">
            Start creating content for your students. Track lessons watched by each student and lock lesson access with PINs.
          </span>
        </div>
        <button
          type="button"
          onClick={() => onNavigateTab('cbt')}
          className="font-bold text-amber-800 underline cursor-pointer"
        >
          Open e-Learning →
        </button>
      </div>

      {/* Class Distribution Chart */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="font-serif text-2xl font-bold">School Portal — Class Distribution</h2>
            <p className="text-xs text-slate-600">
              Total Active Students: <strong>{students.length}</strong> across {classes.length} classes
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-500" />
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-yellow-500" />
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-red-500" />
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-blue-500" />
            <span className="text-slate-600 font-medium">Class distribution</span>
          </div>
        </div>

        <div className="overflow-x-auto pb-2">
          <div className="min-w-[680px] h-56 flex items-end gap-2 border-b border-l border-slate-300 px-3 pt-6">
            {classCounts.map((c) => {
              const pct = Math.max(4, Math.round((c.count / maxCount) * 100));
              return (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => setSelectedClass(c.name)}
                  className="flex-1 flex flex-col items-center justify-end h-full group cursor-pointer"
                  title={`${c.name}: ${c.count} students`}
                >
                  <span className="text-[11px] font-bold text-slate-700 mb-1">{c.count}</span>
                  <div
                    className="w-full rounded-t transition-opacity group-hover:opacity-80"
                    style={{
                      height: c.count === 0 ? '2px' : `${Math.min(82, pct)}%`,
                      backgroundColor: c.count === 0 ? '#cbd5e1' : c.color,
                    }}
                  />
                  <span className="mt-2 text-[10px] font-medium text-slate-700 -rotate-35 origin-top-left whitespace-nowrap">
                    {c.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Quick Action Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          { label: 'Student List', icon: Users, action: () => setSelectedClass('All') },
          { label: 'Process Results', icon: Award, action: () => onNavigateTab('results') },
          { label: 'Assignments & CBT', icon: FileEdit, action: () => onNavigateTab('cbt') },
          { label: 'e-Learning Portal', icon: MonitorPlay, badge: 'New', action: () => onNavigateTab('cbt') },
          { label: 'Student Attendance', icon: QrCode, action: () => onNavigateTab('attendance') },
          { label: 'Archives', icon: Archive, action: () => onNavigateTab('control') },
          { label: 'Control Panel', icon: SlidersHorizontal, action: () => onNavigateTab('control') },
        ].map((tile) => {
          const Icon = tile.icon;
          return (
            <button
              key={tile.label}
              type="button"
              onClick={tile.action}
              className="relative rounded-2xl border border-slate-200 bg-white p-4 flex flex-col items-center justify-center gap-2 text-center hover:border-amber-400 hover:shadow-sm transition cursor-pointer"
            >
              {tile.badge && (
                <span className="absolute -top-2 right-2 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {tile.badge}
                </span>
              )}
              <Icon className="h-6 w-6 text-slate-800" />
              <span className="text-xs font-semibold text-slate-800">{tile.label}</span>
            </button>
          );
        })}
      </div>

      {/* Student Roster, Attendance Restriction & Digital ID Cards */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-lg">Student List &amp; Digital ID Cards</h3>
            <p className="text-xs text-slate-600">
              View students by class, toggle attendance restriction, or issue QR Digital ID Cards.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setShowImportForm((v) => !v)}>
              Bulk Import CSV
            </Button>
            <Button size="sm" onClick={() => setShowAddForm((v) => !v)}>
              <Plus className="h-4 w-4" /> Add Student
            </Button>
          </div>
        </div>

        {showImportForm && (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <div>
              <strong className="text-sm block">Bulk Import Students (CSV)</strong>
              <p className="text-xs text-slate-600">
                One student per line: <code>FirstName,LastName,Gender,Class,GuardianName,GuardianPhone</code>
              </p>
            </div>
            <input
              type="file"
              accept=".csv,text/csv"
              className="text-xs"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) setCsvText(await f.text());
              }}
            />
            <textarea
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              rows={4}
              placeholder={'Ada,Okafor,Female,Basic 3,Mrs Okafor,08031234567\nTunde,Bello,Male,JSS1,Mr Bello,08051234567'}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
            />
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                onClick={async () => {
                  setFeedback('');
                  const parsedRows = csvText
                    .split(/\r?\n/)
                    .map((l) => l.trim())
                    .filter((l) => l && !l.toLowerCase().startsWith('firstname'))
                    .map((line) => {
                      const [first_name = '', last_name = '', gender = 'Female', class_name = 'Basic 1', guardian_name = '', guardian_phone = ''] = line.split(',').map((s) => s.trim());
                      const matched = classes.find((c) => c.name.toLowerCase() === class_name.toLowerCase());
                      return {
                        first_name,
                        last_name,
                        gender: (gender.toLowerCase().startsWith('m') ? 'Male' : 'Female') as 'Male' | 'Female',
                        class_name: matched?.name || class_name,
                        section: matched?.section || 'Primary School (Basic 1–6)',
                        guardian_name,
                        guardian_phone,
                      };
                    });
                  const res = await importStudentsCsvAction(parsedRows);
                  if (res.ok) {
                    window.location.reload();
                  } else {
                    setFeedback(res.error.message);
                  }
                }}
              >
                Import Students
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setShowImportForm(false)}>
                Cancel
              </Button>
            </div>
            {feedback && <p className="text-xs text-red-600">{feedback}</p>}
          </div>
        )}

        {showAddForm && (
          <form onSubmit={handleAddStudent} className="grid gap-3 sm:grid-cols-3 rounded-xl bg-slate-50 p-4 border border-slate-200">
            <input name="first_name" placeholder="First Name *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" required />
            <input name="other_name" placeholder="Other / Middle Name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" />
            <input name="last_name" placeholder="Surname *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" required />
            <select name="gender" className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
              <option value="Female">Female</option>
              <option value="Male">Male</option>
            </select>
            <select name="class_name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
              {classes.map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>
            <input name="arm_name" defaultValue="A" placeholder="Arm (e.g. A)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" />
            <div>
              <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-0.5">Student Date of Birth</label>
              <input type="date" name="date_of_birth" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" />
            </div>
            <select name="blood_group" className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg || 'none'} value={bg}>{bg ? `Blood Group: ${bg}` : 'Blood Group (optional)'}</option>
              ))}
            </select>
            <select name="genotype" className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
              {GENOTYPES.map((gt) => (
                <option key={gt || 'none'} value={gt}>{gt ? `Genotype: ${gt}` : 'Genotype (optional)'}</option>
              ))}
            </select>
            <input name="guardian_name" placeholder="Parent / Guardian Name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" />
            <input name="guardian_phone" placeholder="Parent Phone (080...)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" />
            <input type="email" name="guardian_email" placeholder="Parent Email" className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" />
            <div>
              <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-0.5">Parent Date of Birth</label>
              <input type="date" name="guardian_date_of_birth" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" />
            </div>
            <input name="emergency_contact_phone" placeholder="Emergency Phone" className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" />
            <input type="email" name="student_email" placeholder="Student Email (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" />
            <input name="home_address" placeholder="Home Address" className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" />
            <input name="medical_notes" placeholder="Medical / Allergy Notes" className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" />
            <p className="sm:col-span-3 text-[11px] text-slate-600">
              After saving, click <strong>Edit Profile</strong> on the student row to upload a compliant 5:6 passport photograph and supporting PDF/image documents.
            </p>
            {feedback && <p className="sm:col-span-3 text-xs text-red-600">{feedback}</p>}
            <div className="sm:col-span-3 flex gap-2">
              <Button type="submit" size="sm">Save Student</Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setShowAddForm(false)}>Cancel</Button>
            </div>
          </form>
        )}

        <div className="flex flex-wrap gap-3 items-center">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student name or admission number..."
              className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm"
            />
          </div>
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="All">All Classes ({studentRows.length})</option>
            {classes.map((c) => (
              <option key={c.id} value={c.name}>{c.name}</option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100 text-xs uppercase text-slate-700">
              <tr>
                <th className="px-4 py-2.5">Student</th>
                <th className="px-4 py-2.5">Adm No</th>
                <th className="px-4 py-2.5">Class</th>
                <th className="px-4 py-2.5">Profile &amp; Portal</th>
                <th className="px-4 py-2.5">Restrict</th>
                <th className="px-4 py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredStudents.slice(0, 50).map((stu) => {
                const fullName = formatStudentFullName(stu);
                const docCount = stu.documents?.length ?? 0;
                return (
                <tr key={stu.id}>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2.5">
                      {stu.photo_url ? (
                        <img
                          src={stu.photo_url}
                          alt={fullName}
                          className="h-10 w-8 object-cover border border-[#C4A56A] bg-white shrink-0"
                        />
                      ) : (
                        <div className="h-10 w-8 grid place-items-center bg-slate-100 border border-slate-300 text-[10px] font-bold text-slate-600 shrink-0">
                          {stu.first_name.charAt(0)}{stu.last_name.charAt(0)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 truncate">{fullName}</div>
                        <div className="text-[11px] text-slate-500">
                          {stu.date_of_birth ? `DOB: ${stu.date_of_birth}` : 'DOB missing'}
                          {stu.blood_group ? ` • ${stu.blood_group}` : ''}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs">{stu.admission_number}</td>
                  <td className="px-4 py-2.5"><Badge variant="neutral">{stu.class_name}</Badge></td>
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {stu.has_portal_account ? (
                        <Badge variant="emerald">Portal Active</Badge>
                      ) : (
                        <Badge variant="neutral">No Portal</Badge>
                      )}
                      {docCount > 0 && <Badge variant="gold">{docCount} Doc{docCount === 1 ? '' : 's'}</Badge>}
                    </div>
                  </td>
                  <td className="px-4 py-2.5">
                    <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        defaultChecked={stu.attendance_restricted}
                        onChange={async (e) => {
                          await toggleStudentAttendanceRestrictionAction(stu.id, e.target.checked);
                        }}
                      />
                      <span>{stu.attendance_restricted ? 'Yes' : 'No'}</span>
                    </label>
                  </td>
                  <td className="px-4 py-2.5 flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setDocMsg('');
                        setEditingStudent(stu);
                      }}
                    >
                      Edit / Photo
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => setIdCardStudent(stu)}>
                      ID Card
                    </Button>
                    <a
                      href={`/s/${schoolSlug}/portal?adm=${encodeURIComponent(stu.admission_number)}#results`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-amber-400 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900"
                    >
                      Report ↗
                    </a>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Edit Student Profile, Photo & Compliance Documents Modal */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 overflow-y-auto">
          <Card className="max-w-3xl w-full space-y-5 my-8 max-h-[92vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Badge variant="gold">Edit Student — {editingStudent.admission_number}</Badge>
                {editingStudent.has_portal_account && (
                  <Badge variant="emerald">Self-Portal Active</Badge>
                )}
              </div>
              <button type="button" onClick={() => setEditingStudent(null)} className="text-sm font-bold cursor-pointer">
                ✕ Close
              </button>
            </div>

            <PassportPhotoUploader
              studentId={editingStudent.id}
              currentPhotoUrl={editingStudent.photo_url}
              studentName={formatStudentFullName(editingStudent)}
              onUploaded={(photoUrl, photoPath) => {
                patchLocalStudent(editingStudent.id, { photo_url: photoUrl, photo_path: photoPath });
              }}
            />

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const clsName = String(fd.get('class_name') ?? editingStudent.class_name);
                const matched = classes.find((c) => c.name === clsName);
                const res = await updateStudentAction({
                  student_id: editingStudent.id,
                  first_name: String(fd.get('first_name') ?? ''),
                  other_name: String(fd.get('other_name') ?? ''),
                  last_name: String(fd.get('last_name') ?? ''),
                  gender: (String(fd.get('gender') ?? 'Female') as 'Female' | 'Male'),
                  class_name: clsName,
                  section: matched?.section || editingStudent.section,
                  arm_name: String(fd.get('arm_name') ?? 'A'),
                  date_of_birth: String(fd.get('date_of_birth') ?? '') || null,
                  blood_group: String(fd.get('blood_group') ?? ''),
                  genotype: String(fd.get('genotype') ?? ''),
                  student_email: String(fd.get('student_email') ?? ''),
                  guardian_name: String(fd.get('guardian_name') ?? ''),
                  guardian_phone: String(fd.get('guardian_phone') ?? ''),
                  guardian_email: String(fd.get('guardian_email') ?? ''),
                  guardian_date_of_birth: String(fd.get('guardian_date_of_birth') ?? '') || null,
                  emergency_contact_phone: String(fd.get('emergency_contact_phone') ?? ''),
                  home_address: String(fd.get('home_address') ?? ''),
                  medical_notes: String(fd.get('medical_notes') ?? ''),
                  status: (String(fd.get('status') ?? 'active') as 'active' | 'graduated' | 'withdrawn'),
                });
                if (res.ok) window.location.reload();
                else setFeedback(res.error.message);
              }}
              className="grid gap-3 sm:grid-cols-3"
            >
              <input name="first_name" defaultValue={editingStudent.first_name} placeholder="First Name *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              <input name="other_name" defaultValue={editingStudent.other_name} placeholder="Other Name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input name="last_name" defaultValue={editingStudent.last_name} placeholder="Surname *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              <select name="gender" defaultValue={editingStudent.gender} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="Female">Female</option>
                <option value="Male">Male</option>
              </select>
              <select name="class_name" defaultValue={editingStudent.class_name} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                {classes.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
              <div className="flex gap-2">
                <input name="arm_name" defaultValue={editingStudent.arm_name || 'A'} placeholder="Arm" className="w-1/2 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                <select name="status" defaultValue={editingStudent.status} className="w-1/2 rounded-lg border border-slate-300 px-2 py-2 text-sm">
                  <option value="active">active</option>
                  <option value="graduated">graduated</option>
                  <option value="withdrawn">withdrawn</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-0.5">Student Date of Birth</label>
                <input type="date" name="date_of_birth" defaultValue={editingStudent.date_of_birth ?? ''} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <select name="blood_group" defaultValue={editingStudent.blood_group ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg || 'none'} value={bg}>{bg ? `Blood: ${bg}` : 'Blood Group'}</option>
                ))}
              </select>
              <select name="genotype" defaultValue={editingStudent.genotype ?? ''} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                {GENOTYPES.map((gt) => (
                  <option key={gt || 'none'} value={gt}>{gt ? `Genotype: ${gt}` : 'Genotype'}</option>
                ))}
              </select>
              <input name="guardian_name" defaultValue={editingStudent.guardian_name} placeholder="Guardian Name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input name="guardian_phone" defaultValue={editingStudent.guardian_phone} placeholder="Guardian Phone" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input type="email" name="guardian_email" defaultValue={editingStudent.guardian_email} placeholder="Guardian Email" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-0.5">Parent Date of Birth</label>
                <input type="date" name="guardian_date_of_birth" defaultValue={editingStudent.guardian_date_of_birth ?? ''} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <input name="emergency_contact_phone" defaultValue={editingStudent.emergency_contact_phone ?? ''} placeholder="Emergency Phone" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input type="email" name="student_email" defaultValue={editingStudent.student_email ?? ''} placeholder="Student Email" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input name="home_address" defaultValue={editingStudent.home_address ?? ''} placeholder="Home Address" className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input name="medical_notes" defaultValue={editingStudent.medical_notes ?? ''} placeholder="Medical / Allergy Notes" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <div className="sm:col-span-3 flex gap-2 pt-1">
                <Button type="submit" className="flex-1">Save &amp; Sync Everywhere</Button>
                <Button type="button" variant="outline" onClick={() => setEditingStudent(null)}>Close</Button>
              </div>
            </form>

            {/* Compliant Supporting Documents */}
            <div className="border-t border-slate-200 pt-4 space-y-3">
              <strong className="text-sm block">Compliant Supporting Documents ({editingStudent.documents?.length ?? 0}/10)</strong>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setDocMsg('');
                  const form = e.currentTarget;
                  const fileInput = form.elements.namedItem('admin_doc_file') as HTMLInputElement | null;
                  const file = fileInput?.files?.[0];
                  if (!file) return;
                  setDocBusy(true);
                  try {
                    const fd = new FormData();
                    fd.append('kind', 'document');
                    fd.append('student_id', editingStudent.id);
                    fd.append('label', docLabel.trim() || file.name);
                    fd.append('category', docCategory);
                    fd.append('file', file);
                    const res = await fetch('/api/portal/student/upload', { method: 'POST', body: fd });
                    const json = (await res.json()) as { ok: boolean; data?: { documents: StudentDocumentItem[] }; error?: { message: string } };
                    if (!res.ok || !json.ok || !json.data) throw new Error(json.error?.message || 'Upload failed.');
                    patchLocalStudent(editingStudent.id, { documents: json.data.documents });
                    setDocLabel('');
                    form.reset();
                    setDocMsg('Document verified and attached.');
                  } catch (err) {
                    setDocMsg(err instanceof Error ? err.message : 'Upload failed.');
                  } finally {
                    setDocBusy(false);
                  }
                }}
                className="grid gap-2 sm:grid-cols-4 items-end bg-slate-50 border border-slate-200 rounded-lg p-3"
              >
                <input value={docLabel} onChange={(e) => setDocLabel(e.target.value)} placeholder="Document Title *" className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white" required />
                <select value={docCategory} onChange={(e) => setDocCategory(e.target.value)} className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white">
                  {STUDENT_DOCUMENT_STANDARDS.categories.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
                <input name="admin_doc_file" type="file" accept="application/pdf,image/jpeg,image/png" className="text-[11px]" required />
                <Button type="submit" size="sm" disabled={docBusy}>{docBusy ? 'Uploading...' : 'Upload'}</Button>
              </form>
              {docMsg && <p className="text-xs text-slate-700">{docMsg}</p>}
              {(editingStudent.documents ?? []).length > 0 && (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                  {(editingStudent.documents ?? []).map((doc) => (
                    <div key={doc.id} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="h-3.5 w-3.5 text-[#9E2A4B] shrink-0" />
                        <span className="font-medium truncate">{doc.label}</span>
                        <span className="text-slate-500 shrink-0">{getDocumentCategoryLabel(doc.category)} • {formatFileSize(doc.size_bytes)}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await fetch(`/api/portal/student/upload?student_id=${encodeURIComponent(editingStudent.id)}&document_id=${encodeURIComponent(doc.id)}`);
                            const json = (await res.json()) as { ok: boolean; data?: { signed_url?: string | null } };
                            if (json.ok && json.data?.signed_url) {
                              window.open(json.data.signed_url, '_blank', 'noopener,noreferrer');
                            }
                          }}
                          className="inline-flex items-center gap-1 text-[#132238] font-semibold hover:underline cursor-pointer"
                        >
                          <ExternalLink className="h-3 w-3" /> View
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await fetch('/api/portal/student/upload', {
                              method: 'DELETE',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ student_id: editingStudent.id, document_id: doc.id }),
                            });
                            const json = (await res.json()) as { ok: boolean; data?: { documents: StudentDocumentItem[] } };
                            if (json.ok && json.data) {
                              patchLocalStudent(editingStudent.id, { documents: json.data.documents });
                            }
                          }}
                          className="text-red-700 hover:underline cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* Digital ID Card Preview Modal (Prints ONLY the card via #apexium-print-root) */}
      {idCardStudent && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <Card className="max-w-md w-full space-y-4">
            <div className="flex justify-between items-center">
              <Badge variant="gold">Official Digital Student ID Card</Badge>
              <button type="button" onClick={() => setIdCardStudent(null)} className="text-sm font-bold cursor-pointer">
                ✕ Close
              </button>
            </div>
            <StudentIdCard
              printId="printable-admin-student-id-card"
              student={idCardStudent}
              schoolName={schoolName}
              schoolMotto={schoolMotto}
              schoolLogoUrl={schoolLogoUrl}
              schoolAddress={schoolAddress}
              schoolPhone={schoolPhone}
            />
          </Card>
        </div>
      )}
    </div>
  );
}
