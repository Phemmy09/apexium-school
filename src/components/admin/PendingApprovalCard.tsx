'use client';

import { useState } from 'react';
import { Clock, XCircle, KeyRound, LogOut } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/browser';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChangePasswordModal } from '@/components/auth/ChangePasswordModal';
import type { PendingStaffStatus } from '@/lib/auth/session';

export function PendingApprovalCard({ info }: { info: PendingStaffStatus }) {
  const [passwordOpen, setPasswordOpen] = useState(false);
  const rejected = info.status === 'rejected';

  async function handleSignOut() {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    window.location.reload();
  }

  return (
    <div className="max-w-lg mx-auto space-y-4">
      <Card className={`space-y-5 border-2 ${rejected ? 'border-red-300' : 'border-amber-400'}`}>
        <div className="flex items-start gap-3">
          {rejected ? (
            <XCircle className="h-8 w-8 text-red-600 shrink-0 mt-0.5" />
          ) : (
            <Clock className="h-8 w-8 text-amber-600 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1">
            <Badge variant={rejected ? 'urgent' : 'gold'}>
              {rejected ? 'Account Declined' : 'Pending Super Admin Approval'}
            </Badge>
            <h1 className="font-serif text-2xl font-bold text-slate-950">
              {rejected ? 'Access Request Declined' : 'Your Account Is Awaiting Approval'}
            </h1>
            <p className="text-sm text-slate-600">
              {rejected
                ? `Your staff access request for ${info.schoolName} was declined. Please contact the platform Super Admin or school proprietress if this was a mistake.`
                : `Thank you, ${info.fullName}. Your staff account for ${info.schoolName} (${info.roleTitle}) has been created and is waiting for Super Admin approval. Once approved, refresh this page to get full dashboard access.`}
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs space-y-1 text-slate-700">
          <div><strong>Email:</strong> {info.email}</div>
          <div><strong>School:</strong> {info.schoolName}</div>
          <div><strong>Role Title:</strong> {info.roleTitle}</div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="dark" onClick={() => window.location.reload()} className="flex-1">
            Check Approval Status
          </Button>
          <Button type="button" variant="outline" onClick={() => setPasswordOpen(true)}>
            <KeyRound className="h-4 w-4" /> Change Password
          </Button>
          <Button type="button" variant="outline" onClick={handleSignOut}>
            <LogOut className="h-4 w-4" /> Sign Out
          </Button>
        </div>
      </Card>

      <ChangePasswordModal open={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </div>
  );
}
