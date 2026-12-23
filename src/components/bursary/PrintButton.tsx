'use client';

import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function PrintButton({ label = 'Print' }: { label?: string }) {
  return (
    <Button type="button" variant="dark" onClick={() => window.print()}>
      <Printer className="h-4 w-4 mr-1.5" /> {label}
    </Button>
  );
}
