import * as React from 'react';
import { cn } from '@/lib/utils';

export function Badge({
  className,
  variant = 'gold',
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  variant?: 'gold' | 'emerald' | 'urgent' | 'neutral';
}) {
  const styles: Record<string, string> = {
    gold: 'bg-[#F6F4EF] text-[#132238] border border-[#C4A56A]',
    emerald: 'bg-[#EEF4F1] text-[#1D4738] border border-[#BDD2C8]',
    urgent: 'bg-[#FBF1F3] text-[#9E2A4B] border border-[#E5C1CC]',
    neutral: 'bg-[#F6F4EF] text-[#4F5A69] border border-[#DDD7CC]',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-[2px] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em]',
        styles[variant],
        className
      )}
      {...props}
    />
  );
}
