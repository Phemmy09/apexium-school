'use client';

import { useState } from 'react';
import { ShieldCheck, Bus, KeyRound, MessageCircle } from 'lucide-react';
import {
  registerAuthorizedPickupAction,
  verifyPickupOrBusEventAction,
} from '@/app/actions/portal-admin';
import { buildWhatsAppUrl, formatLagosDate } from '@/lib/format';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { StudentRow } from '@/lib/ledger/types';

export interface AuthorizedPickupView {
  id: string;
  student_id: string;
  guardian_name: string;
  relationship: string;
  phone: string;
  pickup_pin: string;
}

export interface BusTransitLogView {
  id: string;
  student_id: string;
  student_name: string;
  class_name: string;
  bus_route: string;
  event_type: string;
  pickup_person_name: string;
  logged_at: string;
}

export function PickupAndBusPanel({
  students,
  pickups,
  logs,
}: {
  students: StudentRow[];
  pickups: AuthorizedPickupView[];
  logs: BusTransitLogView[];
}) {
  const [selectedStudentId, setSelectedStudentId] = useState(students[0]?.id ?? '');
  const [busRoute, setBusRoute] = useState('School Gate');
  const [verifyPin, setVerifyPin] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const studentMap = new Map(students.map((s) => [s.id, `${s.first_name} ${s.last_name} (${s.class_name})`]));

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-300 p-3 text-sm text-emerald-900 font-medium">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl bg-red-50 border border-red-300 p-3 text-sm text-red-800 font-medium">
          {errorMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* 1. Register Authorized Pick-Up Guardian */}
        <Card className="space-y-4">
          <div>
            <Badge variant="gold">Child Safety</Badge>
            <h3 className="font-bold text-lg mt-1 flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-amber-700" /> Issue Authorized Pick-Up Pass
            </h3>
            <p className="text-xs text-slate-600">
              Generate a unique 6-digit PIN for an approved parent, driver, or relative.
            </p>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              setStatusMsg('');
              setErrorMsg('');
              setBusy(true);
              const fd = new FormData(form);
              const res = await registerAuthorizedPickupAction({
                student_id: String(fd.get('student_id') ?? ''),
                guardian_name: String(fd.get('guardian_name') ?? ''),
                relationship: String(fd.get('relationship') ?? 'Parent'),
                phone: String(fd.get('phone') ?? ''),
              });
              setBusy(false);
              if (res.ok) {
                form.reset();
                setStatusMsg(`Authorized Pick-Up Pass issued! Share PIN: ${res.data.pickup_pin}`);
              } else {
                setErrorMsg(res.error.message);
              }
            }}
            className="grid gap-3 sm:grid-cols-2"
          >
            <select name="student_id" className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm" required>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.first_name} {s.last_name} ({s.class_name})
                </option>
              ))}
            </select>
            <input name="guardian_name" placeholder="Authorized Person Full Name *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
            <input name="relationship" placeholder="Relationship (e.g. Driver / Aunt)" defaultValue="Parent" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input name="phone" placeholder="Phone Number" className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <Button type="submit" disabled={busy || students.length === 0} className="sm:col-span-2">
              Generate 6-Digit Pick-Up PIN
            </Button>
          </form>

          {pickups.length > 0 && (
            <div className="divide-y divide-slate-200 border rounded-xl text-xs max-h-48 overflow-y-auto">
              {pickups.map((p) => (
                <div key={p.id} className="flex items-center justify-between px-3 py-2 gap-2">
                  <div>
                    <strong>{p.guardian_name}</strong> ({p.relationship})
                    <span className="block text-slate-500">{studentMap.get(p.student_id) ?? 'Student'}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="gold">PIN: {p.pickup_pin}</Badge>
                    <a
                      href={buildWhatsAppUrl(
                        p.phone,
                        `Hello ${p.guardian_name}, your authorized pick-up PIN for ${studentMap.get(p.student_id) ?? 'your ward'} is ${p.pickup_pin}. Please show this PIN to school gate security.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-500"
                    >
                      <MessageCircle className="h-3 w-3" /> Share
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* 2. Gate PIN Verifier & Bus Check-In/Out */}
        <Card className="space-y-4">
          <div>
            <Badge variant="emerald">Live Gate &amp; Bus</Badge>
            <h3 className="font-bold text-lg mt-1 flex items-center gap-2">
              <Bus className="h-4 w-4 text-emerald-700" /> Verify Pick-Up &amp; Log Bus Boarding
            </h3>
            <p className="text-xs text-slate-600">
              Every action immediately emails the parent a timestamped safety alert.
            </p>
          </div>

          <div className="space-y-3">
            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.first_name} {s.last_name} ({s.class_name})
                </option>
              ))}
            </select>
            <input
              value={busRoute}
              onChange={(e) => setBusRoute(e.target.value)}
              placeholder="Bus Route or Gate Name (e.g. Bus A / Main Gate)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <input
                value={verifyPin}
                onChange={(e) => setVerifyPin(e.target.value)}
                placeholder="6-digit Pick-Up PIN"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
              <Button
                type="button"
                variant="dark"
                disabled={busy || !selectedStudentId}
                onClick={async () => {
                  setBusy(true);
                  setStatusMsg('');
                  setErrorMsg('');
                  const res = await verifyPickupOrBusEventAction({
                    student_id: selectedStudentId,
                    event_type: 'pickup_verified',
                    bus_route: busRoute,
                    pickup_pin: verifyPin,
                  });
                  setBusy(false);
                  if (res.ok) {
                    setVerifyPin('');
                    setStatusMsg(`VERIFIED RELEASE to ${res.data.pickup_person}!${res.data.parent_notified ? ' Parent emailed.' : ''}`);
                  } else {
                    setErrorMsg(res.error.message);
                  }
                }}
              >
                <ShieldCheck className="h-4 w-4 mr-1" /> Verify &amp; Release
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              {(
                [
                  { id: 'boarded_morning', label: 'Boarded Morning Bus' },
                  { id: 'arrived_school', label: 'Arrived School' },
                  { id: 'boarded_afternoon', label: 'Boarded Afternoon Bus' },
                  { id: 'dropped_off', label: 'Dropped Off Home' },
                ] as const
              ).map((evt) => (
                <Button
                  key={evt.id}
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy || !selectedStudentId}
                  onClick={async () => {
                    setBusy(true);
                    setStatusMsg('');
                    setErrorMsg('');
                    const res = await verifyPickupOrBusEventAction({
                      student_id: selectedStudentId,
                      event_type: evt.id,
                      bus_route: busRoute,
                    });
                    setBusy(false);
                    if (res.ok) {
                      setStatusMsg(`Logged: ${evt.label}.${res.data.parent_notified ? ' Parent emailed.' : ''}`);
                    } else {
                      setErrorMsg(res.error.message);
                    }
                  }}
                >
                  {evt.label}
                </Button>
              ))}
            </div>
          </div>
        </Card>
      </div>

      {/* Live Transit & Pick-Up Feed */}
      <Card className="space-y-3">
        <h4 className="font-bold text-base">Recent Bus &amp; Pick-Up Safety Log</h4>
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-100 text-xs uppercase">
              <tr>
                <th className="px-3 py-2">Student</th>
                <th className="px-3 py-2">Event</th>
                <th className="px-3 py-2">Route / Gate</th>
                <th className="px-3 py-2">Released To</th>
                <th className="px-3 py-2">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-4 text-center text-slate-500">
                    No bus or pick-up events recorded yet.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-3 py-2 font-medium">{l.student_name} <span className="text-[11px] text-slate-500">({l.class_name})</span></td>
                    <td className="px-3 py-2"><Badge variant="emerald">{l.event_type.replace(/_/g, ' ')}</Badge></td>
                    <td className="px-3 py-2">{l.bus_route}</td>
                    <td className="px-3 py-2">{l.pickup_person_name || '—'}</td>
                    <td className="px-3 py-2 text-xs">{formatLagosDate(l.logged_at, true)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
