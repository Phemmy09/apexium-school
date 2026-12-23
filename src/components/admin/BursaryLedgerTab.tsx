'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Wifi, WifiOff, RefreshCw, Printer } from 'lucide-react';
import {
  createFeeStructureAction,
  generateTermInvoicesAction,
  recordCashPaymentAction,
  recordExpenseAction,
  createRequisitionAction,
  reviewRequisitionAction,
  upsertInventoryAction,
  updatePortalTogglesAndBankAction,
} from '@/app/actions/portal-admin';
import {
  enqueueOfflineEntry,
  listOfflineEntries,
  removeSyncedEntry,
  type OfflineBursaryEntry,
} from '@/lib/offline/bursary-queue';
import { formatNaira, formatLagosDate } from '@/lib/format';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { PortalOtherToggles, SchoolSettings } from '@/types/database';
import type {
  BursarySummaryMetrics,
  ExpenseRow,
  FeeStructureRow,
  InventoryItemRow,
  InvoiceRow,
  LedgerPaymentRow,
  RequisitionRow,
  TermRow,
} from '@/lib/ledger/types';

const NIGERIAN_BANKS = [
  'Access Bank',
  'First Bank of Nigeria',
  'Guaranty Trust Bank (GTBank)',
  'Zenith Bank',
  'United Bank for Africa (UBA)',
  'Fidelity Bank',
  'Moniepoint MFB',
  'Opay',
  'Kuda MFB',
  'Wema Bank',
  'Sterling Bank',
];

export function BursaryLedgerTab({
  schoolId,
  schoolSlug,
  settings,
  summary,
  terms,
  classes,
  feeStructures,
  invoices,
  payments,
  expenses,
  requisitions,
  inventory,
}: {
  schoolId: string;
  schoolSlug: string;
  settings: SchoolSettings;
  summary: BursarySummaryMetrics;
  terms: TermRow[];
  classes: Array<{ id: string; name: string; section: string }>;
  feeStructures: FeeStructureRow[];
  invoices: InvoiceRow[];
  payments: LedgerPaymentRow[];
  expenses: ExpenseRow[];
  requisitions: RequisitionRow[];
  inventory: InventoryItemRow[];
}) {
  const [subTab, setSubTab] = useState<'overview' | 'fees' | 'invoices' | 'expenses' | 'requisitions' | 'inventory'>('overview');
  const isOnline = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener('online', onStoreChange);
      window.addEventListener('offline', onStoreChange);
      return () => {
        window.removeEventListener('online', onStoreChange);
        window.removeEventListener('offline', onStoreChange);
      };
    },
    () => navigator.onLine,
    () => true
  );
  const [offlineQueue, setOfflineQueue] = useState<OfflineBursaryEntry[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState('');

  const currentTermId = terms[0]?.id ?? '';

  async function refreshQueue() {
    const items = await listOfflineEntries(schoolId);
    setOfflineQueue(items);
  }

  async function syncPendingEntries() {
    const pending = await listOfflineEntries(schoolId);
    const toSync = pending.filter((e) => e.sync_status === 'pending_sync' || e.sync_status === 'failed');
    if (toSync.length === 0) return;

    setSyncing(true);
    try {
      const res = await fetch('/api/bursary/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entries: toSync.map((item) => ({
            kind: item.kind,
            client_uuid: item.client_uuid,
            ...item.payload,
          })),
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { results: Array<{ client_uuid: string; sync_status: string; message?: string }> };
      };
      if (json.ok && json.data) {
        for (const r of json.data.results) {
          if (r.sync_status === 'synced') {
            await removeSyncedEntry(r.client_uuid);
          } else {
            const orig = toSync.find((t) => t.client_uuid === r.client_uuid);
            if (orig) {
              await enqueueOfflineEntry({
                ...orig,
                sync_status: r.sync_status === 'conflict' ? 'conflict' : 'failed',
                error_message: r.message,
              });
            }
          }
        }
        await refreshQueue();
        setFeedback('Offline queue synced cleanly.');
      }
    } catch {
      setFeedback('Still offline — entries remain safely queued locally.');
    } finally {
      setSyncing(false);
    }
  }

  useEffect(() => {
    void listOfflineEntries(schoolId).then(setOfflineQueue);

    const handleOnline = () => {
      void syncPendingEntries();
    };

    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolId]);

  async function handleRecordCashPayment(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback('');
    const form = e.currentTarget;
    const fd = new FormData(form);
    const clientUuid = crypto.randomUUID();
    const invoiceId = String(fd.get('invoice_id') ?? '');
    const amountNaira = Number(fd.get('amount_naira') ?? 0);
    const payerName = String(fd.get('payer_name') ?? '');
    const payerPhone = String(fd.get('payer_phone') ?? '+2348000000000');
    const method = String(fd.get('payment_method') ?? 'cash') as 'cash' | 'bank_transfer' | 'pos';

    if (!navigator.onLine) {
      await enqueueOfflineEntry({
        client_uuid: clientUuid,
        school_id: schoolId,
        kind: 'cash_payment',
        payload: {
          invoice_id: invoiceId,
          amount_kobo: Math.round(amountNaira * 100),
          payer_name: payerName,
          payer_phone: payerPhone,
          payment_method: method,
        },
        sync_status: 'pending_sync',
        created_at_iso: new Date().toISOString(),
      });
      await refreshQueue();
      setFeedback(`Offline mode: Cash payment queued locally (${clientUuid}). Will sync when internet returns.`);
      form.reset();
      return;
    }

    const res = await recordCashPaymentAction({
      invoice_id: invoiceId,
      amount_naira: amountNaira,
      payer_name: payerName,
      payer_phone: payerPhone,
      payment_method: method,
      client_uuid: clientUuid,
    });
    if (res.ok) {
      window.location.reload();
    } else {
      setFeedback(res.error.message);
    }
  }

  async function handleRecordExpense(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setFeedback('');
    const fd = new FormData(form);
    const clientUuid = crypto.randomUUID();
    const payload = {
      category: String(fd.get('category') ?? 'Supplies') as ExpenseRow['category'],
      vendor_name: String(fd.get('vendor_name') ?? ''),
      description: String(fd.get('description') ?? ''),
      amount_naira: Number(fd.get('amount_naira') ?? 0),
      payment_method: String(fd.get('payment_method') ?? 'cash') as 'cash' | 'bank_transfer' | 'pos',
      expense_date: String(fd.get('expense_date') ?? new Date().toISOString().slice(0, 10)),
    };

    if (!navigator.onLine) {
      await enqueueOfflineEntry({
        client_uuid: clientUuid,
        school_id: schoolId,
        kind: 'expense',
        payload: {
          category: payload.category,
          vendor_name: payload.vendor_name,
          description: payload.description,
          amount_kobo: Math.round(payload.amount_naira * 100),
          payment_method: payload.payment_method,
          expense_date: payload.expense_date,
        },
        sync_status: 'pending_sync',
        created_at_iso: new Date().toISOString(),
      });
      await refreshQueue();
      setFeedback(`Offline mode: Expense queued locally (${clientUuid}).`);
      form.reset();
      return;
    }

    const res = await recordExpenseAction({ ...payload, client_uuid: clientUuid });
    if (res.ok) window.location.reload();
    else setFeedback(res.error.message);
  }

  return (
    <div className="space-y-6">
      {/* Online / Offline Sync Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
        <div className="flex items-center gap-2 text-xs font-semibold">
          {isOnline ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-700"><Wifi className="h-4 w-4" /> Online — Ledger Synced</span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-amber-700"><WifiOff className="h-4 w-4" /> Offline Mode — Queuing Cash &amp; Expenses Locally</span>
          )}
          {offlineQueue.length > 0 && (
            <Badge variant="urgent">{offlineQueue.length} Queued Offline</Badge>
          )}
        </div>
        {offlineQueue.length > 0 && (
          <Button size="sm" variant="dark" onClick={syncPendingEntries} disabled={syncing}>
            <RefreshCw className="h-3.5 w-3.5" /> {syncing ? 'Syncing...' : 'Sync Queue Now'}
          </Button>
        )}
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'overview', label: 'Summary & Bank Setup' },
          { id: 'fees', label: 'Class & Term Fee Structures' },
          { id: 'invoices', label: 'Invoices & Cash/Paystack Receipts' },
          { id: 'expenses', label: 'Expenses' },
          { id: 'requisitions', label: 'Requisitions' },
          { id: 'inventory', label: 'Stock & Inventory' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer ${
              subTab === t.id ? 'bg-slate-950 text-amber-300' : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          {feedback}
        </div>
      )}

      {/* 1. OVERVIEW & BANK ACCOUNT SETUP */}
      {subTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <span className="text-xs text-slate-500 font-semibold">Expected Term Fees</span>
              <strong className="block text-2xl mt-1">{formatNaira(summary.expected_kobo)}</strong>
            </Card>
            <Card>
              <span className="text-xs text-slate-500 font-semibold">Collected Revenue</span>
              <strong className="block text-2xl mt-1 text-emerald-700">{formatNaira(summary.collected_kobo)}</strong>
            </Card>
            <Card>
              <span className="text-xs text-slate-500 font-semibold">Outstanding Debtors</span>
              <strong className="block text-2xl mt-1 text-red-700">{formatNaira(summary.outstanding_kobo)}</strong>
              <span className="text-xs text-slate-500">{summary.open_invoices_count} unpaid/partial invoices</span>
            </Card>
            <Card>
              <span className="text-xs text-slate-500 font-semibold">Net Cash Position (After Expenses)</span>
              <strong className="block text-2xl mt-1">{formatNaira(summary.net_balance_kobo)}</strong>
              <span className="text-xs text-slate-500">Expenses: {formatNaira(summary.expenses_kobo)}</span>
            </Card>
          </div>

          <Card className="space-y-4">
            <Badge variant="gold">Bank Account Setup</Badge>
            <h3 className="font-bold text-lg">School Fee Settlement Bank Account</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const res = await updatePortalTogglesAndBankAction({
                  bank_account_number: String(fd.get('bank_account_number') ?? ''),
                  bank_name: String(fd.get('bank_name') ?? ''),
                  ca1_max: settings.ca1_max ?? 20,
                  ca2_max: settings.ca2_max ?? 20,
                  exam_max: settings.exam_max ?? 60,
                  portal_toggles: (settings.portal_toggles ?? {}) as PortalOtherToggles,
                });
                setFeedback(res.ok ? 'Bank account details saved.' : res.error.message);
              }}
              className="grid gap-3 sm:grid-cols-2"
            >
              <input
                name="bank_account_number"
                defaultValue={settings.bank_account_number}
                placeholder="Type Account Number Here (10 digits)"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                name="bank_name"
                defaultValue={settings.bank_name}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">No Bank Selected</option>
                {NIGERIAN_BANKS.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
              <div className="sm:col-span-2">
                <Button type="submit" variant="dark">Submit Account Details</Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* 2. CLASS & TERM FEE STRUCTURES */}
      {subTab === 'fees' && (
        <div className="space-y-6">
          <Card className="space-y-4">
            <h3 className="font-bold text-lg">Add / Update Class Fee Structure (Stored in Kobo)</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const clsName = String(fd.get('class_name') ?? 'Basic 1');
                const cls = classes.find((c) => c.name === clsName);
                const res = await createFeeStructureAction({
                  term_id: String(fd.get('term_id') ?? currentTermId),
                  section: cls?.section || 'Primary School (Basic 1–6)',
                  class_name: clsName,
                  title: String(fd.get('title') ?? 'Termly Tuition & Levy'),
                  tuition_naira: Number(fd.get('tuition_naira') ?? 0),
                  levy_naira: Number(fd.get('levy_naira') ?? 0),
                });
                if (res.ok) window.location.reload();
                else setFeedback(res.error.message);
              }}
              className="grid gap-3 sm:grid-cols-3"
            >
              <select name="term_id" className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                {terms.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <select name="class_name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                {classes.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
              <input name="title" defaultValue="First Term Tuition & Development Levy" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              <input type="number" name="tuition_naira" placeholder="Tuition (₦)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              <input type="number" name="levy_naira" placeholder="Levy (₦)" defaultValue={5000} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <Button type="submit">Save Fee Structure</Button>
            </form>
          </Card>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100 text-xs uppercase">
                <tr>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Tuition</th>
                  <th className="px-4 py-3">Levy</th>
                  <th className="px-4 py-3">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {feeStructures.map((f) => (
                  <tr key={f.id}>
                    <td className="px-4 py-3 font-semibold">{f.class_name}</td>
                    <td className="px-4 py-3">{f.title}</td>
                    <td className="px-4 py-3">{formatNaira(f.tuition_kobo)}</td>
                    <td className="px-4 py-3">{formatNaira(f.levy_kobo)}</td>
                    <td className="px-4 py-3 font-bold">{formatNaira(f.total_kobo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. INVOICES & CASH/ONLINE RECEIPTS */}
      {subTab === 'invoices' && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="space-y-3">
              <h3 className="font-bold text-lg">Batch Generate Term Invoices</h3>
              <p className="text-xs text-slate-600">
                Creates invoices automatically for every active student whose class has a Fee Structure for the selected term.
              </p>
              <Button
                type="button"
                onClick={async () => {
                  if (!currentTermId) return;
                  const res = await generateTermInvoicesAction(currentTermId);
                  if (res.ok) {
                    setFeedback(`Generated ${res.data.createdCount} new invoices.`);
                    window.location.reload();
                  }
                }}
              >
                Generate Missing Invoices for Current Term
              </Button>
            </Card>

            <Card className="space-y-3">
              <h3 className="font-bold text-lg">Record Cash / POS / Bank Transfer Payment</h3>
              <form onSubmit={handleRecordCashPayment} className="grid gap-2.5 sm:grid-cols-2">
                <select name="invoice_id" className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm" required>
                  {invoices.filter((i) => i.status !== 'paid').map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoice_number} — {inv.student_name} (Bal: {formatNaira(inv.balance_kobo)})
                    </option>
                  ))}
                </select>
                <input type="number" name="amount_naira" placeholder="Amount Paid (₦) *" min={100} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
                <select name="payment_method" className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                  <option value="cash">Cash (Bursary)</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="pos">POS Terminal</option>
                </select>
                <input name="payer_name" placeholder="Payer Name *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
                <input name="payer_phone" placeholder="Payer Phone (080...)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
                <Button type="submit" className="sm:col-span-2">Issue Official Receipt</Button>
              </form>
            </Card>
          </div>

          <Card className="space-y-3">
            <h3 className="font-bold text-lg">Student Invoices</h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-100 text-xs uppercase">
                  <tr>
                    <th className="px-3 py-2.5">Invoice #</th>
                    <th className="px-3 py-2.5">Student</th>
                    <th className="px-3 py-2.5">Total</th>
                    <th className="px-3 py-2.5">Paid</th>
                    <th className="px-3 py-2.5">Balance</th>
                    <th className="px-3 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-3 py-2.5 font-mono text-xs">{inv.invoice_number}</td>
                      <td className="px-3 py-2.5">{inv.student_name} ({inv.class_name})</td>
                      <td className="px-3 py-2.5">{formatNaira(inv.total_amount_kobo)}</td>
                      <td className="px-3 py-2.5 text-emerald-700">{formatNaira(inv.amount_paid_kobo)}</td>
                      <td className="px-3 py-2.5 font-bold">{formatNaira(inv.balance_kobo)}</td>
                      <td className="px-3 py-2.5"><Badge variant={inv.status === 'paid' ? 'emerald' : 'gold'}>{inv.status.replace('_', ' ')}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="space-y-3">
            <h3 className="font-bold text-lg">Official Receipts</h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-100 text-xs uppercase">
                  <tr>
                    <th className="px-3 py-2.5">Receipt #</th>
                    <th className="px-3 py-2.5">Student</th>
                    <th className="px-3 py-2.5">Method</th>
                    <th className="px-3 py-2.5">Amount</th>
                    <th className="px-3 py-2.5">Print</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {payments.filter((p) => p.status === 'paid').map((p) => (
                    <tr key={p.id}>
                      <td className="px-3 py-2.5 font-mono text-xs">{p.receipt_number || p.reference}</td>
                      <td className="px-3 py-2.5">{p.student_name}</td>
                      <td className="px-3 py-2.5 uppercase text-xs">{p.payment_method}</td>
                      <td className="px-3 py-2.5 font-bold">{formatNaira(p.paid_amount_kobo ?? p.expected_amount_kobo)}</td>
                      <td className="px-3 py-2.5">
                        <a
                          href={`/s/${schoolSlug}/receipts/${encodeURIComponent(p.receipt_number || p.reference)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-950 px-2.5 py-1 text-xs font-semibold text-amber-300"
                        >
                          <Printer className="h-3 w-3" /> Print Receipt
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* 4. EXPENSES */}
      {subTab === 'expenses' && (
        <div className="space-y-6">
          <Card className="space-y-3">
            <h3 className="font-bold text-lg">Record School Expense (Offline-Capable)</h3>
            <form onSubmit={handleRecordExpense} className="grid gap-3 sm:grid-cols-3">
              <select name="category" className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="Supplies">Supplies</option>
                <option value="Utilities">Utilities</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Salaries">Salaries</option>
                <option value="Transport">Transport</option>
                <option value="Other">Other</option>
              </select>
              <input name="vendor_name" placeholder="Vendor / Payee" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input type="number" name="amount_naira" placeholder="Amount (₦) *" min={50} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              <input name="description" placeholder="Description *" className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              <input type="date" name="expense_date" defaultValue={new Date().toISOString().slice(0, 10)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              <Button type="submit" className="sm:col-span-3">Record Expense</Button>
            </form>
          </Card>

          <Card>
            <div className="divide-y divide-slate-200">
              {expenses.map((ex) => (
                <div key={ex.id} className="py-3 flex justify-between items-center text-sm">
                  <div>
                    <strong>{ex.description}</strong>
                    <span className="text-xs text-slate-500 block">{ex.category} • {ex.vendor_name} • {formatLagosDate(ex.expense_date)}</span>
                  </div>
                  <strong className="text-red-700">{formatNaira(ex.amount_kobo)}</strong>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* 5. REQUISITIONS */}
      {subTab === 'requisitions' && (
        <div className="space-y-6">
          <Card className="space-y-3">
            <h3 className="font-bold text-lg">Submit Staff Requisition</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const res = await createRequisitionAction({
                  department: String(fd.get('department') ?? ''),
                  purpose: String(fd.get('purpose') ?? ''),
                  total_naira: Number(fd.get('total_naira') ?? 0),
                });
                if (res.ok) window.location.reload();
              }}
              className="grid gap-3 sm:grid-cols-3"
            >
              <input name="department" placeholder="Department (e.g., Science Lab) *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              <input name="purpose" placeholder="Purpose / Items Needed *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              <input type="number" name="total_naira" placeholder="Estimated Total (₦) *" min={100} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              <Button type="submit" className="sm:col-span-3">Submit Requisition</Button>
            </form>
          </Card>

          <div className="space-y-3">
            {requisitions.map((r) => (
              <Card key={r.id} className="flex flex-wrap justify-between items-center gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold">{r.requisition_number}</span>
                    <Badge variant={r.status === 'disbursed' ? 'emerald' : 'gold'}>{r.status}</Badge>
                  </div>
                  <strong className="block mt-1">{r.purpose}</strong>
                  <span className="text-xs text-slate-600">{r.department} • {formatNaira(r.total_amount_kobo)}</span>
                </div>
                {r.status !== 'disbursed' && r.status !== 'rejected' && (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={async () => { await reviewRequisitionAction(r.id, 'disbursed'); window.location.reload(); }}>
                      Approve &amp; Disburse
                    </Button>
                    <Button size="sm" variant="destructive" onClick={async () => { await reviewRequisitionAction(r.id, 'rejected'); window.location.reload(); }}>
                      Reject
                    </Button>
                  </div>
                )}
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* 6. STOCK & INVENTORY */}
      {subTab === 'inventory' && (
        <div className="space-y-6">
          <Card className="space-y-3">
            <h3 className="font-bold text-lg">Add / Restock School Inventory Item</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const res = await upsertInventoryAction({
                  sku: String(fd.get('sku') ?? ''),
                  name: String(fd.get('name') ?? ''),
                  category: String(fd.get('category') ?? 'Uniforms') as InventoryItemRow['category'],
                  unit_cost_naira: Number(fd.get('unit_cost_naira') ?? 0),
                  selling_price_naira: Number(fd.get('selling_price_naira') ?? 0),
                  quantity_on_hand: Number(fd.get('quantity_on_hand') ?? 0),
                  reorder_level: Number(fd.get('reorder_level') ?? 10),
                });
                if (res.ok) window.location.reload();
              }}
              className="grid gap-3 sm:grid-cols-3"
            >
              <input name="sku" placeholder="SKU (e.g. UNI-01) *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              <input name="name" placeholder="Item Name *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              <select name="category" className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="Uniforms">Uniforms</option>
                <option value="Books">Books</option>
                <option value="Stationery">Stationery</option>
                <option value="Lab">Lab</option>
                <option value="Other">Other</option>
              </select>
              <input type="number" name="unit_cost_naira" placeholder="Unit Cost (₦)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              <input type="number" name="selling_price_naira" placeholder="Selling Price (₦)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              <input type="number" name="quantity_on_hand" placeholder="Qty On Hand" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
              <Button type="submit" className="sm:col-span-3">Save Stock Item</Button>
            </form>
          </Card>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100 text-xs uppercase">
                <tr>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Selling Price</th>
                  <th className="px-4 py-3">Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {inventory.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3 font-mono text-xs">{item.sku}</td>
                    <td className="px-4 py-3 font-medium">{item.name}</td>
                    <td className="px-4 py-3">{item.category}</td>
                    <td className="px-4 py-3">{formatNaira(item.selling_price_kobo)}</td>
                    <td className="px-4 py-3">
                      <Badge variant={item.quantity_on_hand <= item.reorder_level ? 'urgent' : 'emerald'}>
                        {item.quantity_on_hand} in stock
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
