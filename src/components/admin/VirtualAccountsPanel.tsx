'use client';

import { useState } from 'react';
import { Landmark, Mail } from 'lucide-react';
import { sendFeeRemindersAction } from '@/app/actions/portal-admin';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { StudentRow } from '@/lib/ledger/types';

export interface VirtualAccountView {
  id: string;
  student_id: string;
  bank_name: string;
  account_number: string;
  account_name: string;
  provider: string;
}

export function VirtualAccountsPanel({
  students,
  virtualAccounts,
}: {
  students: StudentRow[];
  virtualAccounts: VirtualAccountView[];
}) {
  const [selectedStudentId, setSelectedStudentId] = useState(students[0]?.id ?? '');
  const [manualBank, setManualBank] = useState('');
  const [manualAcct, setManualAcct] = useState('');
  const [manualName, setManualName] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const studentMap = new Map(
    students.map((s) => [s.id, `${s.first_name} ${s.last_name} (${s.admission_number})`])
  );

  async function assignDva(useManual: boolean) {
    setBusy(true);
    setFeedback('');
    setErrorMsg('');
    try {
      const res = await fetch('/api/bursary/dva', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: selectedStudentId,
          ...(useManual
            ? {
                manual_bank_name: manualBank,
                manual_account_number: manualAcct,
                manual_account_name: manualName,
              }
            : {}),
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { bank_name: string; account_number: string };
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(json.error?.message || 'Could not assign virtual account.');
      }
      setFeedback(`Assigned ${json.data.bank_name} • ${json.data.account_number}!`);
      setManualBank('');
      setManualAcct('');
      setManualName('');
      window.location.reload();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-5 border-amber-300 bg-amber-50/40">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Badge variant="gold">Auto-Reconciling Payments</Badge>
          <h3 className="font-bold text-lg mt-1 flex items-center gap-2">
            <Landmark className="h-4 w-4 text-amber-800" /> Dedicated Student Bank Accounts &amp; Fee Reminders
          </h3>
          <p className="text-xs text-slate-600">
            Parents transfer directly to their child&apos;s permanent account number and receipts auto-issue via webhook.
          </p>
        </div>
        <Button
          type="button"
          variant="dark"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setFeedback('');
            setErrorMsg('');
            const res = await sendFeeRemindersAction();
            setBusy(false);
            if (res.ok) {
              setFeedback(`Sent ${res.data.sent} fee balance reminder email(s) to owing parents!`);
            } else {
              setErrorMsg(res.error.message);
            }
          }}
        >
          <Mail className="h-4 w-4 mr-1.5" /> Email Fee Reminders Now
        </Button>
      </div>

      {feedback && <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900">{feedback}</div>}
      {errorMsg && <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700">{errorMsg}</div>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-semibold mb-1">Select Student</label>
          <select
            value={selectedStudentId}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.first_name} {s.last_name} ({s.class_name})
              </option>
            ))}
          </select>
        </div>
        <Button type="button" disabled={busy || !selectedStudentId} onClick={() => void assignDva(false)} className="sm:col-span-2">
          1-Click Provision Paystack DVA
        </Button>
        <input value={manualBank} onChange={(e) => setManualBank(e.target.value)} placeholder="Or Manual Bank (e.g. Wema Bank)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
        <input value={manualAcct} onChange={(e) => setManualAcct(e.target.value)} placeholder="Account Number (10 digits)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono" />
        <input value={manualName} onChange={(e) => setManualName(e.target.value)} placeholder="Account Name (optional)" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs" />
        <Button type="button" variant="outline" disabled={busy || !manualBank || !manualAcct} onClick={() => void assignDva(true)}>
          Assign Manually
        </Button>
      </div>

      {virtualAccounts.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-100 text-xs uppercase">
              <tr>
                <th className="px-3 py-2">Student</th>
                <th className="px-3 py-2">Bank</th>
                <th className="px-3 py-2">Account Number</th>
                <th className="px-3 py-2">Account Name</th>
                <th className="px-3 py-2">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {virtualAccounts.map((v) => (
                <tr key={v.id}>
                  <td className="px-3 py-2 font-medium">{studentMap.get(v.student_id) ?? 'Student'}</td>
                  <td className="px-3 py-2">{v.bank_name}</td>
                  <td className="px-3 py-2 font-mono font-bold">{v.account_number}</td>
                  <td className="px-3 py-2">{v.account_name}</td>
                  <td className="px-3 py-2"><Badge variant="neutral">{v.provider}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
