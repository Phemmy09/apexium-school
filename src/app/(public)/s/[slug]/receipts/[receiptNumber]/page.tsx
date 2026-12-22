import { notFound } from 'next/navigation';
import { getCurrentSchool } from '@/lib/tenant/resolve';
import { getLedgerService } from '@/lib/ledger';
import { PrintableReceipt } from '@/components/bursary/PrintableReceipt';

export const dynamic = 'force-dynamic';

export default async function SchoolReceiptPage({
  params,
}: {
  params: Promise<{ slug: string; receiptNumber: string }>;
}) {
  const { slug, receiptNumber } = await params;
  const ctx = await getCurrentSchool(slug);
  if (!ctx) notFound();

  const res = await getLedgerService().getPrintableReceipt(ctx.school.id, decodeURIComponent(receiptNumber));
  if (!res.ok) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <h1 className="font-serif text-2xl font-bold">Receipt Not Found</h1>
        <p className="text-sm text-slate-600 mt-2">
          No paid transaction matched receipt or reference <code>{decodeURIComponent(receiptNumber)}</code>.
        </p>
      </div>
    );
  }

  return (
    <div className="px-4 py-8">
      <PrintableReceipt
        receipt={{
          ...res.data,
          school_name: ctx.school.name,
          school_secondary_name: ctx.school.secondary_name,
        }}
      />
    </div>
  );
}
