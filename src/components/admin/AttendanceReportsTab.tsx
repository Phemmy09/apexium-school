'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import jsQR from 'jsqr';
import {
  ShieldCheck,
  Activity,
  Clock,
  UserX,
  Camera,
  CameraOff,
  MapPin,
  Smartphone,
  CheckSquare,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import {
  recordAttendanceScanAction,
  saveAttendanceSecurityConfigAction,
  resetStaffBoundDeviceAction,
  bulkMarkStudentAttendanceAction,
} from '@/app/actions/portal-admin';
import { QrCodeImage } from '@/components/attendance/QrCodeImage';
import { formatLagosDate } from '@/lib/format';
import { printElementById } from '@/lib/print';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { StudentRow } from '@/lib/ledger/types';
import type { SchoolSettings } from '@/types/database';

export interface StaffProfileView {
  id: string;
  full_name: string;
  role_title: string;
  phone: string;
  permissions: Record<string, unknown>;
  performance_rating: number;
  date_of_birth?: string | null;
  email?: string;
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

interface ScanFeedItem {
  student_name: string;
  admission_number: string;
  class_name: string;
  status: string;
  time_label: string;
  already_marked: boolean;
  parent_notified: boolean;
}

export function AttendanceReportsTab({
  schoolName,
  schoolSlug = '',
  settings,
  staffProfiles,
  students,
  classrooms,
  attendanceLogs,
}: {
  schoolName: string;
  schoolSlug?: string;
  settings?: SchoolSettings;
  staffProfiles: StaffProfileView[];
  students: StudentRow[];
  classrooms: ClassroomView[];
  attendanceLogs: AttendanceLogView[];
}) {
  const [audience, setAudience] = useState<'staff' | 'students'>('staff');
  const [reportView, setReportView] = useState<
    | 'health'
    | 'daily'
    | 'late'
    | 'early'
    | 'absent'
    | 'live_rooms'
    | 'rating'
    | 'qr'
    | 'gate_scanner'
    | 'roll_call'
    | 'security'
  >('health');
  const [healthRange, setHealthRange] = useState<'Today' | 'This Week' | 'This Month'>('This Week');
  const [feedback, setFeedback] = useState('');
  const [origin, setOrigin] = useState('https://school.apexium.com.ng');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const id = window.setTimeout(() => setOrigin(window.location.origin), 0);
      return () => window.clearTimeout(id);
    }
  }, []);

  // Gate Student Scanner state (camera + manual ID entry)
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastCodeRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const [scannerActive, setScannerActive] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [scanningBusy, setScanningBusy] = useState(false);
  const [scanFeed, setScanFeed] = useState<ScanFeedItem[]>([]);
  const [scanError, setScanError] = useState('');

  // 1-Tap Roll Call state
  const uniqueClasses = Array.from(new Set(students.map((s) => s.class_name))).sort();
  const [rollClass, setRollClass] = useState(uniqueClasses[0] ?? '');
  const [rollStatuses, setRollStatuses] = useState<Record<string, 'on_time' | 'late' | 'absent'>>({});
  const [savingRoll, setSavingRoll] = useState(false);

  // Anti-Cheat Security Config state
  const existingSec = settings?.portal_toggles?.attendance_config;
  const [campusLat, setCampusLat] = useState<string>(
    existingSec?.campus_lat != null ? String(existingSec.campus_lat) : ''
  );
  const [campusLng, setCampusLng] = useState<string>(
    existingSec?.campus_lng != null ? String(existingSec.campus_lng) : ''
  );
  const [geofenceRadius, setGeofenceRadius] = useState<number>(
    existingSec?.geofence_radius_m ?? 150
  );
  const [cutoffTime, setCutoffTime] = useState<string>(existingSec?.cutoff_time_lagos ?? '08:00');
  const [enforceGeofence, setEnforceGeofence] = useState<boolean>(
    existingSec?.enforce_geofence ?? false
  );
  const [enforceDeviceLock, setEnforceDeviceLock] = useState<boolean>(
    existingSec?.enforce_device_lock ?? true
  );
  const [requireRotatingQr, setRequireRotatingQr] = useState<boolean>(
    existingSec?.require_rotating_qr ?? false
  );
  const [notifyParents, setNotifyParents] = useState<boolean>(
    existingSec?.notify_parents_on_arrival ?? true
  );
  const [savingSecurity, setSavingSecurity] = useState(false);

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

  async function handleQuickClockIn(
    personType: 'staff' | 'student',
    id: string,
    name: string,
    className: string,
    status: 'on_time' | 'late'
  ) {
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

  const processStudentScan = useCallback(async (rawCode: string) => {
    const code = rawCode.trim();
    if (!code) return;
    setScanError('');
    setScanningBusy(true);
    try {
      const res = await fetch('/api/attendance/scan-student', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qr_token_or_adm: code }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: ScanFeedItem;
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        setScanError(json.error?.message || `No student matched "${code}".`);
        return;
      }
      setScanFeed((prev) => [json.data!, ...prev.slice(0, 19)]);
      setManualCode('');
    } catch {
      setScanError('Network error while scanning student ID.');
    } finally {
      setScanningBusy(false);
    }
  }, []);

  // Camera stream loop for Gate Student ID QR Scanner
  useEffect(() => {
    if (!scannerActive || reportView !== 'gate_scanner') return;

    let stream: MediaStream | null = null;
    let rafId = 0;
    let cancelled = false;

    async function startCamera() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

        const tick = () => {
          if (cancelled || !videoRef.current || !canvasRef.current) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth > 0) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            const ctx = c.getContext('2d');
            if (ctx) {
              ctx.drawImage(v, 0, 0, c.width, c.height);
              const imgData = ctx.getImageData(0, 0, c.width, c.height);
              const decoded = jsQR(imgData.data, imgData.width, imgData.height);
              if (decoded?.data) {
                const now = Date.now();
                if (
                  decoded.data !== lastCodeRef.current.code ||
                  now - lastCodeRef.current.at > 4000
                ) {
                  lastCodeRef.current = { code: decoded.data, at: now };
                  void processStudentScan(decoded.data);
                }
              }
            }
          }
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      } catch {
        if (!cancelled) {
          setScanError(
            'Camera permission denied or unavailable. You can still type the Admission Number or QR code below.'
          );
          setScannerActive(false);
        }
      }
    }

    void startCamera();
    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [processStudentScan, reportView, scannerActive]);

  const classStudents = students.filter((s) => !rollClass || s.class_name === rollClass);
  const gateCheckInUrl = schoolSlug
    ? `${origin}/s/${schoolSlug}/check-in?mode=gate`
    : `${origin}/admin`;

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
            { id: 'gate_scanner', label: 'Gate Student Scanner' },
            { id: 'roll_call', label: '1-Tap Class Roll Call' },
            { id: 'qr', label: 'School & Class QR Codes' },
            { id: 'security', label: 'Anti-Cheat Security' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setReportView(item.id as typeof reportView)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                reportView === item.id
                  ? 'bg-slate-950 text-amber-300'
                  : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900">
          {feedback}
        </div>
      )}

      {/* 1. SCHOOL HEALTH REPORT */}
      {reportView === 'health' && (
        <Card id="printable-health-report" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Badge variant="gold">School Health Report</Badge>
              <h2 className="font-serif text-2xl font-bold mt-1">
                {schoolName} — {healthRange} Attendance Summary
              </h2>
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
                  <td className="px-4 py-2.5 font-semibold">
                    Total {audience === 'staff' ? 'Staff' : 'Students'}
                  </td>
                  <td className="px-4 py-2.5">
                    {audience === 'staff' ? staffProfiles.length : students.length}
                  </td>
                  <td className="px-4 py-2.5">
                    {audience === 'staff' ? staffProfiles.length : students.length}
                  </td>
                  <td className="px-4 py-2.5">
                    {audience === 'staff' ? staffProfiles.length : students.length}
                  </td>
                  <td className="px-4 py-2.5">
                    {audience === 'staff' ? staffProfiles.length : students.length}
                  </td>
                  <td className="px-4 py-2.5">
                    {audience === 'staff' ? staffProfiles.length : students.length}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-semibold text-emerald-700">On time</td>
                  <td className="px-4 py-2.5">0</td>
                  <td className="px-4 py-2.5">0</td>
                  <td className="px-4 py-2.5">0</td>
                  <td className="px-4 py-2.5">0</td>
                  <td className="px-4 py-2.5 font-bold text-emerald-700">{onTimeCount}</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-semibold text-amber-700">Late to School</td>
                  <td className="px-4 py-2.5">0</td>
                  <td className="px-4 py-2.5">0</td>
                  <td className="px-4 py-2.5">0</td>
                  <td className="px-4 py-2.5">0</td>
                  <td className="px-4 py-2.5 font-bold text-amber-700">{lateCount}</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-semibold text-red-700">Absent</td>
                  <td className="px-4 py-2.5">—</td>
                  <td className="px-4 py-2.5">—</td>
                  <td className="px-4 py-2.5">—</td>
                  <td className="px-4 py-2.5">—</td>
                  <td className="px-4 py-2.5 font-bold text-red-700">{absentPeople.length}</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-semibold">Active Classrooms Scanned</td>
                  <td className="px-4 py-2.5" colSpan={5}>
                    {classrooms.filter((c) => Boolean(c.last_scan_at)).length} / {classrooms.length}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <Button
            type="button"
            variant="dark"
            data-no-print
            className="no-print"
            onClick={() => {
              void printElementById('printable-health-report', {
                title: `${schoolName} Attendance Health Report`,
                pageStyle: 'document',
              });
            }}
          >
            Share / Print Health Report
          </Button>
        </Card>
      )}

      {/* 2. DAILY / LATE / EARLY ATTENDANCE LOGS */}
      {(reportView === 'daily' || reportView === 'late' || reportView === 'early') && (
        <Card className="space-y-4">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-amber-700" />
            <h3 className="font-bold text-lg capitalize">
              {reportView} Attendance Records ({audience})
            </h3>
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
                {(reportView === 'late'
                  ? lateLogs
                  : reportView === 'early'
                    ? earlyLeavers
                    : filteredLogs
                ).map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2.5 font-medium">{log.person_name}</td>
                    <td className="px-4 py-2.5">{log.class_name}</td>
                    <td className="px-4 py-2.5 text-xs">
                      {log.time_in ? formatLagosDate(log.time_in, true) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      {log.time_out ? formatLagosDate(log.time_out, true) : '—'}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant={log.status === 'on_time' ? 'emerald' : 'urgent'}>
                        {log.status.replace('_', ' ')}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* 3. ABSENTEE LIST */}
      {reportView === 'absent' && (
        <Card className="space-y-4">
          <div className="flex items-center gap-2">
            <UserX className="h-5 w-5 text-red-700" />
            <h3 className="font-bold text-lg">
              Today&apos;s Absentee List ({audience}) — Mark Arrival
            </h3>
          </div>
          <div className="divide-y divide-slate-200 border rounded-xl">
            {absentPeople.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
              >
                <div>
                  <strong>{p.name}</strong> <span className="text-xs text-slate-500">({p.sub})</span>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() =>
                      handleQuickClockIn(
                        audience === 'staff' ? 'staff' : 'student',
                        p.id,
                        p.name,
                        p.sub,
                        'on_time'
                      )
                    }
                  >
                    Check In (On Time)
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      handleQuickClockIn(
                        audience === 'staff' ? 'staff' : 'student',
                        p.id,
                        p.name,
                        p.sub,
                        'late'
                      )
                    }
                  >
                    Mark Late
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* 4. LIVE CLASSROOMS */}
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
                  Teacher: {room.active_teacher_name || 'No teacher scanned in'}
                  <br />
                  Subject: {room.active_subject || '—'}
                </p>
                <span className="block font-mono text-[11px] text-slate-500">
                  QR Token: {room.qr_code_token}
                </span>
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

      {/* 6. GATE STUDENT ID QR SCANNER (FOR PUPILS WITHOUT PHONES) */}
      {reportView === 'gate_scanner' && (
        <Card className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Badge variant="gold">No Phone Needed for Pupils</Badge>
              <h3 className="font-serif text-2xl font-bold mt-1">Gate Student ID QR Scanner</h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Duty teacher or gate guard scans each trekking pupil&apos;s printed Student ID card.
                Automatically marks Present and emails the parent safe-arrival confirmation.
              </p>
            </div>
            <Button
              type="button"
              variant={scannerActive ? 'outline' : 'dark'}
              onClick={() => setScannerActive((v) => !v)}
            >
              {scannerActive ? (
                <>
                  <CameraOff className="h-4 w-4 mr-1.5" /> Stop Camera
                </>
              ) : (
                <>
                  <Camera className="h-4 w-4 mr-1.5" /> Start Camera Scanner
                </>
              )}
            </Button>
          </div>

          {scannerActive && (
            <div className="relative mx-auto max-w-md overflow-hidden rounded-2xl border-4 border-amber-400 bg-black">
              <video ref={videoRef} playsInline muted className="w-full aspect-square object-cover" />
              <canvas ref={canvasRef} className="hidden" />
            </div>
          )}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await processStudentScan(manualCode);
            }}
            className="flex flex-wrap gap-2 max-w-lg"
          >
            <input
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Or type Student QR Token / Admission No (e.g. GTS-2027-001)"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <Button type="submit" disabled={scanningBusy || !manualCode.trim()}>
              {scanningBusy ? 'Checking...' : 'Mark Arrival'}
            </Button>
          </form>

          {scanError && (
            <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700">
              {scanError}
            </div>
          )}

          {scanFeed.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase text-slate-600">Recent Gate Check-Ins</h4>
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
                {scanFeed.map((item, idx) => (
                  <div
                    key={`${item.admission_number}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                  >
                    <div>
                      <strong>{item.student_name}</strong>{' '}
                      <span className="text-xs text-slate-500">
                        ({item.class_name} • {item.admission_number})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Badge variant={item.status === 'on_time' ? 'emerald' : 'gold'}>
                        {item.already_marked
                          ? 'Already Checked In'
                          : item.status === 'on_time'
                            ? 'On Time'
                            : 'Late'}
                      </Badge>
                      <span className="text-slate-500">{item.time_label}</span>
                      {item.parent_notified && (
                        <Badge variant="neutral">Parent Emailed</Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}

      {/* 7. 1-TAP CLASS ROLL CALL (FALLBACK FOR FORGOTTEN ID CARDS) */}
      {reportView === 'roll_call' && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-serif text-2xl font-bold flex items-center gap-2">
                <CheckSquare className="h-5 w-5 text-emerald-700" /> 1-Tap Class Roll Call
              </h3>
              <p className="text-xs text-slate-600">
                Fast attendance for pupils without phones or forgotten ID cards.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                value={rollClass}
                onChange={(e) => setRollClass(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {uniqueClasses.length === 0 && <option value="">No classes yet</option>}
                {uniqueClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  const next: Record<string, 'on_time' | 'late' | 'absent'> = {};
                  for (const s of classStudents) next[s.id] = 'on_time';
                  setRollStatuses(next);
                }}
              >
                Mark All Present
              </Button>
            </div>
          </div>

          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
            {classStudents.length === 0 ? (
              <p className="p-4 text-xs text-slate-500">No students enrolled in this class yet.</p>
            ) : (
              classStudents.map((s) => {
                const st = rollStatuses[s.id] ?? 'on_time';
                return (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                  >
                    <div>
                      <strong>
                        {s.first_name} {s.last_name}
                      </strong>{' '}
                      <span className="font-mono text-[11px] text-slate-500">
                        {s.admission_number}
                      </span>
                    </div>
                    <div className="flex gap-1.5">
                      {(['on_time', 'late', 'absent'] as const).map((choice) => (
                        <button
                          key={choice}
                          type="button"
                          onClick={() => setRollStatuses((prev) => ({ ...prev, [s.id]: choice }))}
                          className={`rounded-lg px-3 py-1 text-xs font-bold cursor-pointer border ${
                            st === choice
                              ? choice === 'on_time'
                                ? 'bg-emerald-600 text-white border-emerald-700'
                                : choice === 'late'
                                  ? 'bg-amber-500 text-slate-950 border-amber-600'
                                  : 'bg-red-600 text-white border-red-700'
                              : 'bg-white text-slate-600 border-slate-200'
                          }`}
                        >
                          {choice === 'on_time' ? 'Present' : choice === 'late' ? 'Late' : 'Absent'}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {classStudents.length > 0 && (
            <Button
              type="button"
              variant="dark"
              disabled={savingRoll}
              onClick={async () => {
                setSavingRoll(true);
                setFeedback('');
                const res = await bulkMarkStudentAttendanceAction(
                  classStudents.map((s) => ({
                    student_id: s.id,
                    student_name: `${s.first_name} ${s.last_name}`.trim(),
                    class_name: s.class_name,
                    guardian_email: s.guardian_email ?? '',
                    status: rollStatuses[s.id] ?? 'on_time',
                  }))
                );
                setSavingRoll(false);
                if (res.ok) {
                  setFeedback(
                    `Saved attendance for ${res.data.savedCount} pupil(s). Safe-arrival emails sent: ${res.data.notifiedCount}.`
                  );
                } else {
                  setFeedback(res.error.message);
                }
              }}
            >
              {savingRoll ? 'Saving Roll Call...' : `Save Roll Call (${classStudents.length} Pupils)`}
            </Button>
          )}
        </Card>
      )}

      {/* 8. SCHOOL & CLASS QR CODES (REAL SCANNABLE QR + LIVE KIOSK LAUNCH) */}
      {reportView === 'qr' && (
        <div className="space-y-6">
          <Card className="space-y-4 text-center">
            <Badge variant="gold">Anti-Cheat Live Gate Screen</Badge>
            <h3 className="font-serif text-2xl font-bold">
              {schoolName} — Gate &amp; Classroom QR Check-In
            </h3>
            <p className="text-xs text-slate-600 max-w-xl mx-auto">
              For maximum security against screenshots sent on WhatsApp, keep the{' '}
              <strong>Live Rotating Gate Kiosk</strong> open on a school tablet/laptop at reception
              (rotates every 45s). Printed posters below are protected by GPS geofencing &amp;
              1-device lock.
            </p>
            {schoolSlug && (
              <div className="flex flex-wrap justify-center gap-3">
                <Link
                  href={`/s/${schoolSlug}/kiosk`}
                  target="_blank"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-600"
                >
                  <RefreshCw className="h-4 w-4" /> Launch Live Rotating Gate Kiosk
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}

            <div id="printable-gate-qr-poster" className="mx-auto max-w-xs rounded-2xl border-4 border-red-600 p-6 bg-white space-y-2 text-center">
              <QrCodeImage
                value={gateCheckInUrl}
                size={200}
                className="mx-auto"
                alt={`Gate Check-In QR for ${schoolName}`}
              />
              <strong className="block text-sm">{schoolName}</strong>
              <span className="text-xs text-slate-500 block">
                Printed Gate Poster (Auto-Checks GPS + Device)
              </span>
            </div>
            <Button
              type="button"
              variant="dark"
              onClick={() => {
                void printElementById('printable-gate-qr-poster', {
                  title: `${schoolName} Gate Check-In QR`,
                  pageStyle: 'card',
                });
              }}
            >
              Print School QR Poster Only
            </Button>
          </Card>

          {classrooms.length > 0 && schoolSlug && (
            <Card className="space-y-4">
              <h4 className="font-bold text-lg">Classroom QR Posters</h4>
              <div className="grid gap-4 sm:grid-cols-3">
                {classrooms.map((room) => (
                  <div
                    key={room.id}
                    id={`printable-classroom-qr-${room.id}`}
                    className="rounded-xl border border-slate-200 p-4 text-center space-y-2 bg-white"
                  >
                    <QrCodeImage
                      value={`${origin}/s/${schoolSlug}/check-in?mode=room&room=${encodeURIComponent(room.id)}`}
                      size={140}
                      className="mx-auto"
                      alt={`QR for ${room.name}`}
                    />
                    <strong className="block text-sm">{room.name}</strong>
                    <span className="block font-mono text-[10px] text-slate-400">
                      {room.qr_code_token}
                    </span>
                    <button
                      type="button"
                      data-no-print
                      onClick={() => {
                        void printElementById(`printable-classroom-qr-${room.id}`, {
                          title: `${room.name} QR Poster`,
                          pageStyle: 'card',
                        });
                      }}
                      className="no-print text-[11px] font-bold text-[#132238] underline cursor-pointer"
                    >
                      Print Poster Only
                    </button>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* 9. ANTI-CHEAT SECURITY & BOUND DEVICES */}
      {reportView === 'security' && (
        <div className="space-y-6">
          <Card className="space-y-5">
            <div>
              <Badge variant="gold">Anti-Cheat Controls</Badge>
              <h3 className="font-serif text-2xl font-bold mt-1">
                Attendance Geofence, Cutoff &amp; Device Rules
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                Configure these once while standing inside the school compound to stop remote
                scanning and second-phone buddy clock-ins.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold mb-1">Campus Latitude</label>
                <input
                  value={campusLat}
                  onChange={(e) => setCampusLat(e.target.value)}
                  placeholder="e.g. 6.892410"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Campus Longitude</label>
                <input
                  value={campusLng}
                  onChange={(e) => setCampusLng(e.target.value)}
                  placeholder="e.g. 3.214590"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    if (!navigator.geolocation) {
                      setFeedback('GPS is not supported in this browser.');
                      return;
                    }
                    setFeedback('Capturing current GPS coordinates...');
                    navigator.geolocation.getCurrentPosition(
                      (pos) => {
                        setCampusLat(pos.coords.latitude.toFixed(6));
                        setCampusLng(pos.coords.longitude.toFixed(6));
                        setEnforceGeofence(true);
                        setFeedback(
                          `Captured campus GPS (±${Math.round(pos.coords.accuracy)}m accuracy). Click Save Security Rules below!`
                        );
                      },
                      () => setFeedback('Location permission denied. Allow GPS and try again.'),
                      { enableHighAccuracy: true, timeout: 10000 }
                    );
                  }}
                >
                  <MapPin className="h-4 w-4 mr-1.5" /> Capture My Current Campus GPS Location
                </Button>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Allowed Radius (meters: 30 – 2000)
                </label>
                <input
                  type="number"
                  min={30}
                  max={2000}
                  value={geofenceRadius}
                  onChange={(e) => setGeofenceRadius(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Late Cutoff Time (Africa/Lagos)
                </label>
                <input
                  type="time"
                  value={cutoffTime}
                  onChange={(e) => setCutoffTime(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="space-y-2.5 text-sm">
              {[
                {
                  checked: enforceGeofence,
                  set: setEnforceGeofence,
                  label: 'Enforce GPS Campus Geofence (block scanning from home)',
                },
                {
                  checked: enforceDeviceLock,
                  set: setEnforceDeviceLock,
                  label: 'Enforce 1-Phone Device Lock (block second phone & buddy scanning)',
                },
                {
                  checked: requireRotatingQr,
                  set: setRequireRotatingQr,
                  label: 'Require Live Rotating Gate Kiosk QR (disable static printed posters)',
                },
                {
                  checked: notifyParents,
                  set: setNotifyParents,
                  label: 'Email Parents Immediately on Safe Pupil Arrival',
                },
              ].map((t) => (
                <label
                  key={t.label}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5 cursor-pointer"
                >
                  <span>{t.label}</span>
                  <input
                    type="checkbox"
                    checked={t.checked}
                    onChange={(e) => t.set(e.target.checked)}
                  />
                </label>
              ))}
            </div>

            <Button
              type="button"
              variant="dark"
              disabled={savingSecurity}
              onClick={async () => {
                setSavingSecurity(true);
                setFeedback('');
                const latNum = campusLat.trim() ? Number(campusLat) : null;
                const lngNum = campusLng.trim() ? Number(campusLng) : null;
                const res = await saveAttendanceSecurityConfigAction({
                  campus_lat: latNum !== null && Number.isFinite(latNum) ? latNum : null,
                  campus_lng: lngNum !== null && Number.isFinite(lngNum) ? lngNum : null,
                  geofence_radius_m: geofenceRadius,
                  cutoff_time_lagos: cutoffTime,
                  enforce_geofence: enforceGeofence,
                  enforce_device_lock: enforceDeviceLock,
                  require_rotating_qr: requireRotatingQr,
                  notify_parents_on_arrival: notifyParents,
                });
                setSavingSecurity(false);
                setFeedback(
                  res.ok
                    ? 'Attendance anti-cheat security rules saved!'
                    : res.error.message
                );
              }}
            >
              {savingSecurity ? 'Saving...' : 'Save Security Rules'}
            </Button>
          </Card>

          <Card className="space-y-4">
            <h4 className="font-bold text-lg flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-amber-700" /> Bound Staff Phones
            </h4>
            <p className="text-xs text-slate-600">
              Each staff member is locked to the first phone they use to clock in. Click{' '}
              <strong>Reset Device</strong> only when a teacher replaces their phone.
            </p>
            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
              {staffProfiles.map((sp) => {
                const perms = sp.permissions ?? {};
                const isBound = typeof perms.bound_device_id === 'string';
                const label =
                  typeof perms.bound_device_label === 'string'
                    ? perms.bound_device_label
                    : 'Registered Phone';
                return (
                  <div
                    key={sp.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                  >
                    <div>
                      <strong>{sp.full_name}</strong>
                      <span className="text-xs text-slate-500 block">{sp.role_title}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {isBound ? (
                        <>
                          <Badge variant="emerald">{label}</Badge>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              const res = await resetStaffBoundDeviceAction(sp.id);
                              if (res.ok) {
                                setFeedback(`Reset bound phone for ${sp.full_name}.`);
                                window.location.reload();
                              } else {
                                setFeedback(res.error.message);
                              }
                            }}
                          >
                            Reset Device
                          </Button>
                        </>
                      ) : (
                        <Badge variant="neutral">Not Bound Yet</Badge>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
