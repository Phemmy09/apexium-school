'use client';

import { Printer } from 'lucide-react';
import { printElementById } from '@/lib/print';

export function PrintTriggerButton({
  targetId,
  label = 'Print Document',
  title,
  pageStyle = 'document',
  className = '',
}: {
  targetId: string;
  label?: string;
  title?: string;
  pageStyle?: 'card' | 'document';
  className?: string;
}) {
  return (
    <button
      type="button"
      data-no-print
      onClick={() => {
        void printElementById(targetId, { title, pageStyle });
      }}
      className={
        className ||
        'inline-flex items-center gap-2 bg-[#132238] px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-white hover:bg-[#1E3354] transition-colors cursor-pointer'
      }
    >
      <Printer className="h-3.5 w-3.5" />
      <span>{label}</span>
    </button>
  );
}
