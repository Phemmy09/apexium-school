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
import { QrCodeImage } from '@/components/attendance/QrCodeImage';
import type { StudentRow } from '@/lib/ledger/types';

export interface ClassSpec {
  id: string;
  name: string;
  section: string;
}

const BAR_COLORS = ['#22c55e', '#eab308', '#ef4444', '#3b82f6'];

export function SchoolPortalTab({
  schoolName,
  schoolSlug,
  classes,
  students,
  onNavigateTab,
}: {
  schoolName: string;
  schoolSlug: string;
  classes: ClassSpec[];
  students: StudentRow[];
  onNavigateTab: (tab: string) => void;
}) {
  const [selectedClass, setSelectedClass] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [showImportForm, setShowImportForm] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [editingStudent, setEditingStudent] = useState<StudentRow | null>(null);
  const [idCardStudent, setIdCardStudent] = useState<StudentRow | null>(null);
  const [feedback, setFeedback] = useState('');

  const classCounts = classes.map((cls, idx) => ({
    name: cls.name,
    count: students.filter((s) => s.class_name === cls.name).length,
    color: BAR_COLORS[idx % BAR_COLORS.length]!,
  }));
  const maxCount = Math.max(15, ...classCounts.map((c) => c.count));

  const filteredStudents = students.filter((s) => {
    const matchClass = selectedClass === 'All' || s.class_name === selectedClass;
    const term = search.trim().toLowerCase();
    const matchSearch =
      !term ||
      `${s.first_name} ${s.last_name} ${s.admission_number} ${s.class_name}`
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
      last_name: String(fd.get('last_name') ?? ''),
      gender: (String(fd.get('gender') ?? 'Female') as 'Female' | 'Male'),
      class_name: className,
      section: matchedClass?.section || 'Primary School (Basic 1–6)',
      arm_name: String(fd.get('arm_name') ?? 'A'),
      guardian_name: String(fd.get('guardian_name') ?? ''),
      guardian_phone: String(fd.get('guardian_phone') ?? ''),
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
            <input name="guardian_name" placeholder="Parent / Guardian Name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" />
            <input name="guardian_phone" placeholder="Parent Phone (080...)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" />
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
            <option value="All">All Classes ({students.length})</option>
            {classes.map((c) => (
              <option key={c.id} value={c.name}>{c.name}</option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100 text-xs uppercase text-slate-700">
              <tr>
                <th className="px-4 py-2.5">Adm No</th>
                <th className="px-4 py-2.5">Student Name</th>
                <th className="px-4 py-2.5">Class</th>
                <th className="px-4 py-2.5">Restrict Attendance</th>
                <th className="px-4 py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredStudents.slice(0, 30).map((stu) => (
                <tr key={stu.id}>
                  <td className="px-4 py-2.5 font-mono text-xs">{stu.admission_number}</td>
                  <td className="px-4 py-2.5 font-medium">{stu.first_name} {stu.last_name}</td>
                  <td className="px-4 py-2.5"><Badge variant="neutral">{stu.class_name}</Badge></td>
                  <td className="px-4 py-2.5">
                    <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        defaultChecked={stu.attendance_restricted}
                        onChange={async (e) => {
                          await toggleStudentAttendanceRestrictionAction(stu.id, e.target.checked);
                        }}
                      />
                      <span>{stu.attendance_restricted ? 'Restricted' : 'Active'}</span>
                    </label>
                  </td>
                  <td className="px-4 py-2.5 flex flex-wrap gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => setEditingStudent(stu)}>
                      Edit
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => setIdCardStudent(stu)}>
                      Digital ID Card
                    </Button>
                    <a
                      href={`/s/${schoolSlug}/portal?adm=${encodeURIComponent(stu.admission_number)}#results`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-amber-400 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900"
                    >
                      Report Card ↗
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Edit Student Modal */}
      {editingStudent && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <Card className="max-w-lg w-full space-y-4">
            <div className="flex justify-between items-center">
              <Badge variant="gold">Edit Student — {editingStudent.admission_number}</Badge>
              <button type="button" onClick={() => setEditingStudent(null)} className="text-sm font-bold cursor-pointer">
                ✕ Close
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const clsName = String(fd.get('class_name') ?? editingStudent.class_name);
                const matched = classes.find((c) => c.name === clsName);
                const res = await updateStudentAction({
                  student_id: editingStudent.id,
                  first_name: String(fd.get('first_name') ?? ''),
                  last_name: String(fd.get('last_name') ?? ''),
                  gender: (String(fd.get('gender') ?? 'Female') as 'Female' | 'Male'),
                  class_name: clsName,
                  section: matched?.section || editingStudent.section,
                  arm_name: String(fd.get('arm_name') ?? 'A'),
                  guardian_name: String(fd.get('guardian_name') ?? ''),
                  guardian_phone: String(fd.get('guardian_phone') ?? ''),
                  status: (String(fd.get('status') ?? 'active') as 'active' | 'graduated' | 'withdrawn'),
                });
                if (res.ok) window.location.reload();
                else setFeedback(res.error.message);
              }}
              className="grid gap-3 sm:grid-cols-2"
            >
              <input name="first_name" defaultValue={editingStudent.first_name} placeholder="First Name *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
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
              <input name="arm_name" defaultValue={editingStudent.arm_name || 'A'} placeholder="Arm (e.g. A)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <select name="status" defaultValue={editingStudent.status} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="active">active</option>
                <option value="graduated">graduated</option>
                <option value="withdrawn">withdrawn</option>
              </select>
              <input name="guardian_name" defaultValue={editingStudent.guardian_name} placeholder="Guardian Name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input name="guardian_phone" defaultValue={editingStudent.guardian_phone} placeholder="Guardian Phone" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <div className="sm:col-span-2 flex gap-2 pt-1">
                <Button type="submit" className="flex-1">Save Changes</Button>
                <Button type="button" variant="outline" onClick={() => setEditingStudent(null)}>Cancel</Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Digital ID Card Preview Modal */}
      {idCardStudent && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <Card className="max-w-md w-full space-y-4">
            <div className="flex justify-between items-center">
              <Badge variant="gold">Digital Smart ID Card</Badge>
              <button type="button" onClick={() => setIdCardStudent(null)} className="text-sm font-bold cursor-pointer">
                ✕ Close
              </button>
            </div>
            <div className="rounded-2xl border-2 border-amber-500 bg-gradient-to-br from-slate-950 to-slate-900 text-white p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-white/15 pb-3">
                <div>
                  <strong className="text-amber-300 text-sm block">{schoolName}</strong>
                  <span className="text-[11px] text-slate-300">Smart Attendance &amp; Result Access Card</span>
                </div>
                <Badge variant="gold">{idCardStudent.class_name}</Badge>
              </div>
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-lg font-bold">{idCardStudent.first_name} {idCardStudent.last_name}</div>
                  <div className="text-xs font-mono text-amber-300">{idCardStudent.admission_number}</div>
                  <div className="text-xs text-slate-300">Guardian: {idCardStudent.guardian_name || 'Registered Parent'}</div>
                </div>
                <div className="bg-white text-slate-950 p-2 rounded-lg text-center shrink-0">
                  <QrCodeImage
                    value={idCardStudent.qr_token}
                    size={88}
                    className="mx-auto"
                    alt={`ID QR for ${idCardStudent.first_name} ${idCardStudent.last_name}`}
                  />
                  <span className="text-[9px] font-mono block mt-1">{idCardStudent.qr_token}</span>
                </div>
              </div>
            </div>
            <Button type="button" variant="dark" className="w-full" onClick={() => window.print()}>
              Print Digital ID Card
            </Button>
          </Card>
        </div>
      )}
    </div>
  );
}
