'use client';

import { useState } from 'react';
import { QrCode, ShieldCheck, Activity, Clock, UserX } from 'lucide-react';
import { recordAttendanceScanAction } from '@/app/actions/portal-admin';
import { formatLagosDate } from '@/lib/format';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { StudentRow } from '@/lib/ledger/types';

export interface StaffProfileView {
  id: string;
  full_name: string;
  role_title: string;
  phone: string;
  permissions: Record<string, boolean>;
  performance_rating: number;
}

export interface ClassroomView {
  id: string;
  name: string;
  qr_code_token: string;
  active_teacher_name: string;
  active_subject: string;
  last_scan_at: string | null;
}

export interface AttendanceLogView {
  id: string;
  person_type: 'staff' | 'student';
  person_id: string;
  person_name: string;
  class_name: string;
  attendance_date: string;
  time_in: string | null;
  time_out: string | null;
  status: 'on_time' | 'late' | 'absent' | 'early_leaver';
  method: string;
}

export function AttendanceReportsTab({
  schoolName,
  staffProfiles,
  students,
  classrooms,
  attendanceLogs,
}: {
  schoolName: string;
  staffProfiles: StaffProfileView[];
  students: StudentRow[];
  classrooms: ClassroomView[];
  attendanceLogs: AttendanceLogView[];
}) {
  const [audience, setAudience] = useState<'staff' | 'students'>('staff');
  const [reportView, setReportView] = useState<
    'health' | 'daily' | 'late' | 'early' | 'absent' | 'live_rooms' | 'rating' | 'qr'
  >('health');
  const [healthRange, setHealthRange] = useState<'Today' | 'This Week' | 'This Month'>('This Week');
  const [feedback, setFeedback] = useState('');

  const today = new Date().toISOString().slice(0, 10);
  const filteredLogs = attendanceLogs.filter((l) => l.person_type === audience);
  const lateLogs = filteredLogs.filter((l) => l.status === 'late');
  const earlyLeavers = filteredLogs.filter((l) => l.status === 'early_leaver');

  const presentIds = new Set(
    filteredLogs.filter((l) => l.attendance_date === today && l.status !== 'absent').map((l) => l.person_id)
  );
  const absentPeople =
    audience === 'staff'
      ? staffProfiles.filter((s) => !presentIds.has(s.id)).map((s) => ({ id: s.id, name: s.full_name, sub: s.role_title }))
      : students.filter((s) => !presentIds.has(s.id)).slice(0, 30).map((s) => ({ id: s.id, name: `${s.first_name} ${s.last_name}`, sub: s.class_name }));

  const onTimeCount = filteredLogs.filter((l) => l.status === 'on_time').length;
  const lateCount = lateLogs.length;

  async function handleQuickClockIn(personType: 'staff' | 'student', id: string, name: string, className: string, status: 'on_time' | 'late') {
    setFeedback('');
    const res = await recordAttendanceScanAction({
      person_type: personType,
      person_id: id,
      person_name: name,
      class_name: className,
      status,
      method: 'qr',
    });
    if (res.ok) {
      window.location.reload();
    }
  }

  return (
    <div className="space-y-6">
      {/* Staff / Students Segmented Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-300 bg-white p-1">
          <button
            type="button"
            onClick={() => setAudience('staff')}
            className={`rounded-lg px-4 py-2 text-xs font-bold cursor-pointer ${
              audience === 'staff' ? 'bg-sky-600 text-white' : 'text-slate-700'
            }`}
          >
            Staff Attendance
          </button>
          <button
            type="button"
            onClick={() => setAudience('students')}
            className={`rounded-lg px-4 py-2 text-xs font-bold cursor-pointer ${
              audience === 'students' ? 'bg-sky-600 text-white' : 'text-slate-700'
            }`}
          >
            Students Attendance
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'health', label: 'School Health Report' },
            { id: 'daily', label: 'Daily Attendance' },
            { id: 'late', label: `Late Comers (${lateLogs.length})` },
            { id: 'early', label: `Early Leavers (${earlyLeavers.length})` },
            { id: 'absent', label: `Absentee List (${absentPeople.length})` },
            { id: 'live_rooms', label: 'Live Classrooms' },
            { id: 'rating', label: 'Staff Rating' },
            { id: 'qr', label: 'School & Class QR Codes' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setReportView(item.id as typeof reportView)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                reportView === item.id ? 'bg-slate-950 text-amber-300' : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {feedback && <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900">{feedback}</div>}

      {/* 1. SCHOOL HEALTH REPORT */}
      {reportView === 'health' && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Badge variant="gold">School Health Report</Badge>
              <h2 className="font-serif text-2xl font-bold mt-1">{schoolName} — {healthRange} Attendance Summary</h2>
            </div>
            <div className="flex gap-1.5">
              {(['Today', 'This Week', 'This Month'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setHealthRange(r)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    healthRange === r ? 'bg-orange-600 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100 text-xs uppercase">
                <tr>
                  <th className="px-4 py-2.5">Metric ({audience})</th>
                  <th className="px-4 py-2.5">Mon</th>
                  <th className="px-4 py-2.5">Tue</th>
                  <th className="px-4 py-2.5">Wed</th>
                  <th className="px-4 py-2.5">Thu</th>
                  <th className="px-4 py-2.5">Fri (Today)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs sm:text-sm">
                <tr>
                  <td className="px-4 py-2.5 font-semibold">Total {audience === 'staff' ? 'Staff' : 'Students'}</td>
                  <td className="px-4 py-2.5">{audience === 'staff' ? staffProfiles.length : students.length}</td>
                  <td className="px-4 py-2.5">{audience === 'staff' ? staffProfiles.length : students.length}</td>
                  <td className="px-4 py-2.5">{audience === 'staff' ? staffProfiles.length : students.length}</td>
                  <td className="px-4 py-2.5">{audience === 'staff' ? staffProfiles.length : students.length}</td>
                  <td className="px-4 py-2.5">{audience === 'staff' ? staffProfiles.length : students.length}</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-semibold text-emerald-700">On time</td>
                  <td className="px-4 py-2.5">0</td><td className="px-4 py-2.5">0</td><td className="px-4 py-2.5">0</td><td className="px-4 py-2.5">0</td>
                  <td className="px-4 py-2.5 font-bold text-emerald-700">{onTimeCount}</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-semibold text-amber-700">Late to School</td>
                  <td className="px-4 py-2.5">0</td><td className="px-4 py-2.5">0</td><td className="px-4 py-2.5">0</td><td className="px-4 py-2.5">0</td>
                  <td className="px-4 py-2.5 font-bold text-amber-700">{lateCount}</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-semibold text-red-700">Absent</td>
                  <td className="px-4 py-2.5">—</td><td className="px-4 py-2.5">—</td><td className="px-4 py-2.5">—</td><td className="px-4 py-2.5">—</td>
                  <td className="px-4 py-2.5 font-bold text-red-700">{absentPeople.length}</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-semibold">Active Classrooms Scanned</td>
                  <td className="px-4 py-2.5" colSpan={5}>{classrooms.filter((c) => Boolean(c.last_scan_at)).length} / {classrooms.length}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <Button type="button" variant="dark" onClick={() => window.print()}>
            Share / Print Health Report
          </Button>
        </Card>
      )}

      {/* 2. DAILY / LATE / EARLY ATTENDANCE LOGS */}
      {(reportView === 'daily' || reportView === 'late' || reportView === 'early') && (
        <Card className="space-y-4">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-amber-700" />
            <h3 className="font-bold text-lg capitalize">{reportView} Attendance Records ({audience})</h3>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100 text-xs uppercase">
                <tr>
                  <th className="px-4 py-2.5">Name</th>
                  <th className="px-4 py-2.5">Class / Unit</th>
                  <th className="px-4 py-2.5">Time In</th>
                  <th className="px-4 py-2.5">Time Out</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {(reportView === 'late' ? lateLogs : reportView === 'early' ? earlyLeavers : filteredLogs).map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2.5 font-medium">{log.person_name}</td>
                    <td className="px-4 py-2.5">{log.class_name}</td>
                    <td className="px-4 py-2.5 text-xs">{log.time_in ? formatLagosDate(log.time_in, true) : '—'}</td>
                    <td className="px-4 py-2.5 text-xs">{log.time_out ? formatLagosDate(log.time_out, true) : '—'}</td>
                    <td className="px-4 py-2.5"><Badge variant={log.status === 'on_time' ? 'emerald' : 'urgent'}>{log.status.replace('_', ' ')}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 3. ABSENTEE LIST + QUICK QR CHECK-IN */}
      {reportView === 'absent' && (
        <Card className="space-y-4">
          <div className="flex items-center gap-2">
            <UserX className="h-5 w-5 text-red-700" />
            <h3 className="font-bold text-lg">Today&apos;s Absentee List ({audience}) — Mark Arrival</h3>
          </div>
          <div className="divide-y divide-slate-200 border rounded-xl">
            {absentPeople.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <div>
                  <strong>{p.name}</strong> <span className="text-xs text-slate-500">({p.sub})</span>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => handleQuickClockIn(audience === 'staff' ? 'staff' : 'student', p.id, p.name, p.sub, 'on_time')}>
                    Check In (On Time)
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => handleQuickClockIn(audience === 'staff' ? 'staff' : 'student', p.id, p.name, p.sub, 'late')}>
                    Mark Late
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* 4. LIVE CLASSROOM UPDATE */}
      {reportView === 'live_rooms' && (
        <Card className="space-y-4">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-emerald-700" />
            <h3 className="font-bold text-lg">Live Classroom Update (Class QR Status)</h3>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {classrooms.map((room) => (
              <div key={room.id} className="rounded-xl border border-slate-200 p-4 space-y-2">
                <div className="flex justify-between items-center">
                  <strong>{room.name}</strong>
                  <Badge variant={room.active_teacher_name ? 'emerald' : 'neutral'}>
                    {room.active_teacher_name ? 'Active' : 'Idle'}
                  </Badge>
                </div>
                <p className="text-xs text-slate-600">
                  Teacher: {room.active_teacher_name || 'No teacher scanned in'}<br />
                  Subject: {room.active_subject || '—'}
                </p>
                <span className="block font-mono text-[11px] text-slate-500">QR Token: {room.qr_code_token}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* 5. STAFF PERFORMANCE RATING */}
      {reportView === 'rating' && (
        <Card className="space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-amber-700" />
            <h3 className="font-bold text-lg">Staff Performance Rating</h3>
          </div>
          <div className="divide-y divide-slate-200 border rounded-xl">
            {staffProfiles.map((sp) => (
              <div key={sp.id} className="flex items-center justify-between px-4 py-3 text-sm">
                <div>
                  <strong>{sp.full_name}</strong>
                  <span className="text-xs text-slate-500 block">{sp.role_title}</span>
                </div>
                <Badge variant="emerald">{sp.performance_rating}%</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* 6. SCHOOL & CLASS QR CODES */}
      {reportView === 'qr' && (
        <Card className="space-y-4 text-center">
          <h3 className="font-serif text-2xl font-bold">{schoolName} — Gate &amp; Classroom QR Check-In Poster</h3>
          <p className="text-xs text-slate-600 max-w-lg mx-auto">
            Print and mount at the school gate or inside classrooms for staff &amp; student Smart Attendance check-in.
          </p>
          <div className="mx-auto max-w-xs rounded-2xl border-4 border-red-600 p-6 bg-white">
            <QrCode className="h-40 w-40 mx-auto text-slate-950" />
            <strong className="block mt-3 text-sm">{schoolName}</strong>
            <span className="text-xs text-slate-500">Smart Attendance &amp; Task Monitoring</span>
          </div>
          <Button type="button" variant="dark" onClick={() => window.print()}>Print School QR Poster</Button>
        </Card>
      )}
    </div>
  );
}
