import * as React from 'react';
import { cn } from '@/lib/utils';

export function Badge({
  className,
  variant = 'gold',
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { variant?: 'gold' | 'emerald' | 'urgent' | 'neutral' }) {
  const styles: Record<string, string> = {
    gold: 'bg-amber-500/15 text-amber-800 border border-amber-500/35',
    emerald: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
    urgent: 'bg-red-50 text-red-700 border border-red-200',
    neutral: 'bg-slate-100 text-slate-700 border border-slate-200',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-3 py-0.5 text-xs font-bold uppercase tracking-wide',
        styles[variant],
        className
      )}
      {...props}
    />
  );
}
