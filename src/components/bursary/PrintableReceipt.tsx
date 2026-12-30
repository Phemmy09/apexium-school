'use client';

import { Printer } from 'lucide-react';
import { formatNaira, formatLagosDate } from '@/lib/format';
import { printElementById } from '@/lib/print';
import { Button } from '@/components/ui/button';
import type { PrintableReceiptData } from '@/lib/ledger/types';

export function PrintableReceipt({ receipt }: { receipt: PrintableReceiptData }) {
  return (
    <div
      id="printable-fee-receipt"
      className="mx-auto max-w-xl my-8 bg-white border-2 border-amber-500 rounded-2xl p-8 shadow-lg print:shadow-none print:border print:my-0"
    >
      <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-5 mb-5">
        <div className="flex items-center gap-3">
          {receipt.school_logo_url && (
            <img
              src={receipt.school_logo_url}
              alt={receipt.school_name}
              className="h-16 w-16 rounded-xl object-cover border border-amber-500"
            />
          )}
          <div>
            <h1 className="font-serif text-xl font-bold text-slate-950">{receipt.school_name}</h1>
            {receipt.school_secondary_name && (
              <span className="text-xs font-semibold text-amber-800 block">&amp; {receipt.school_secondary_name}</span>
            )}
            <p className="text-xs text-slate-600">{receipt.school_address}</p>
            <p className="text-[11px] text-slate-500">{receipt.school_email} • {receipt.school_phone}</p>
          </div>
        </div>
        <div className="text-right">
          <span className="inline-block rounded-full bg-emerald-100 text-emerald-800 px-3 py-1 text-xs font-bold uppercase">
            Official Receipt
          </span>
          <div className="font-mono text-xs font-bold mt-2">{receipt.receipt_number}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 text-sm mb-6">
        <div>
          <span className="text-xs text-slate-500 block">Student Name</span>
          <strong>{receipt.student_name}</strong>
        </div>
        <div>
          <span className="text-xs text-slate-500 block">Class</span>
          <strong>{receipt.student_class}</strong>
        </div>
        <div>
          <span className="text-xs text-slate-500 block">Payer / Parent</span>
          <strong>{receipt.payer_name}</strong>
        </div>
        <div>
          <span className="text-xs text-slate-500 block">Payment Method</span>
          <strong className="uppercase">{receipt.payment_method}</strong>
        </div>
        <div>
          <span className="text-xs text-slate-500 block">Transaction Reference</span>
          <strong className="font-mono text-xs">{receipt.reference}</strong>
        </div>
        <div>
          <span className="text-xs text-slate-500 block">Date Paid (WAT)</span>
          <strong>{formatLagosDate(receipt.paid_at, true)}</strong>
        </div>
      </div>

      <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 flex items-center justify-between mb-6">
        <div>
          <span className="text-xs font-semibold text-amber-900 block">Amount Received</span>
          {receipt.invoice_number && (
            <span className="text-[11px] text-slate-600">Invoice: {receipt.invoice_number}</span>
          )}
        </div>
        <div className="text-right">
          <strong className="text-2xl font-bold text-slate-950">{formatNaira(receipt.amount_paid_kobo)}</strong>
          {receipt.invoice_balance_kobo !== null && (
            <span className="block text-xs text-slate-600">
              Remaining Balance: {formatNaira(receipt.invoice_balance_kobo)}
            </span>
          )}
        </div>
      </div>

      {(receipt.school_stamp_url || receipt.principal_signature_url) && (
        <div className="flex flex-wrap items-end justify-end gap-8 mb-5">
          {receipt.school_stamp_url && (
            <div className="text-center">
              <img src={receipt.school_stamp_url} alt="Official School Stamp" className="h-16 w-16 mx-auto object-contain" />
              <span className="text-[10px] uppercase tracking-wider text-slate-500">Official Stamp</span>
            </div>
          )}
          {receipt.principal_signature_url && (
            <div className="text-center">
              <img src={receipt.principal_signature_url} alt="Principal Signature" className="h-12 w-auto mx-auto object-contain" />
              <span className="block border-t border-slate-400 pt-1 text-[10px] uppercase tracking-wider text-slate-500">
                Authorized Signature
              </span>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 border-t border-slate-200 pt-4">
        <span>
          Verified by{' '}
          <a href="https://school.apexium.com.ng/onboard" className="text-amber-800 font-semibold hover:underline">
            Apexium School OS
          </a>
        </span>
        <Button
          type="button"
          size="sm"
          variant="dark"
          data-no-print
          className="no-print print:hidden"
          onClick={() => {
            void printElementById('printable-fee-receipt', {
              title: `Receipt ${receipt.receipt_number}`,
              pageStyle: 'document',
            });
          }}
        >
          <Printer className="h-3.5 w-3.5" /> Print / Save PDF
        </Button>
      </div>
    </div>
  );
}
