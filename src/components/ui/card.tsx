import * as React from 'react';
import { cn } from '@/lib/utils';

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-[2px] border border-[#DDD7CC] bg-white text-[#1D2430] p-6',
        className
      )}
      {...props}
    />
  );
}
