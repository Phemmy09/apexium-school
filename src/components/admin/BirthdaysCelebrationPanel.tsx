'use client';

import { useState } from 'react';
import { Gift, Send, MessageCircle, CalendarDays } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  sendManualBirthdayGreetingAction,
  updateMyStaffBirthdayAction,
} from '@/app/actions/portal-admin';
import { buildWhatsAppUrl } from '@/lib/format';
import type { SchoolBirthdaysSummary } from '@/lib/birthdays';

export function BirthdaysCelebrationPanel({
  schoolName,
  birthdays,
  myDob,
  onNavigateTab,
}: {
  schoolName: string;
  birthdays: SchoolBirthdaysSummary;
  myDob?: string | null;
  onNavigateTab?: (tab: string) => void;
}) {
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [sentIds, setSentIds] = useState<Record<string, boolean>>({});
  const [dobInput, setDobInput] = useState(myDob ?? '');
  const [savingDob, setSavingDob] = useState(false);
  const [feedback, setFeedback] = useState('');

  async function handleSaveMyDob(e: React.FormEvent) {
    e.preventDefault();
    setSavingDob(true);
    setFeedback('');
    const res = await updateMyStaffBirthdayAction(dobInput || null);
    setSavingDob(false);
    setFeedback(
      res.ok
        ? 'Your date of birth is saved for automated school birthday celebrations.'
        : res.error.message
    );
  }

  return (
    <Card className="space-y-4 border-[#C4A56A]/60 bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="h-9 w-9 grid place-items-center bg-[#9E2A4B] text-white shrink-0">
            <Gift className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-serif text-xl text-[#132238]">
              School Birthdays &amp; Celebrations
            </h3>
            <p className="text-xs text-slate-600">
              Tracks birthdays across students, faculty, leadership &amp; parents with automated daily emails and live campus banners.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveMyDob} className="flex flex-wrap items-center gap-2 text-xs">
          <label className="font-semibold text-slate-600">My Birthday:</label>
          <input
            type="date"
            value={dobInput}
            onChange={(e) => setDobInput(e.target.value)}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
          />
          <Button type="submit" size="sm" variant="dark" disabled={savingDob}>
            {savingDob ? 'Saving...' : 'Save'}
          </Button>
        </form>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
          {feedback}
        </div>
      )}

      {/* Today's Celebrants */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-[#9E2A4B]">
            Celebrating Today ({birthdays.todayCelebrants.length})
          </span>
          {(birthdays.missingDobCounts.students > 0 || birthdays.missingDobCounts.staff > 0) && (
            <div className="flex flex-wrap gap-2 text-[11px] text-slate-600">
              {birthdays.missingDobCounts.students > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateTab?.('portal')}
                  className="underline hover:text-[#132238] cursor-pointer"
                >
                  {birthdays.missingDobCounts.students} student(s) missing DOB
                </button>
              )}
              {birthdays.missingDobCounts.staff > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigateTab?.('control')}
                  className="underline hover:text-[#132238] cursor-pointer"
                >
                  {birthdays.missingDobCounts.staff} staff missing DOB
                </button>
              )}
            </div>
          )}
        </div>

        {birthdays.todayCelebrants.length === 0 ? (
          <p className="text-xs text-slate-500 rounded-lg border border-dashed border-slate-200 px-3 py-2.5">
            No birthdays recorded for today yet. Automated birthday greetings run daily at 07:00 UTC across all tenants.
          </p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {birthdays.todayCelebrants.map((c) => {
              const roleLabel =
                c.personType === 'student'
                  ? `Student (${c.subtitle})`
                  : c.subtitle;
              const whatsappUrl = c.phone
                ? buildWhatsAppUrl(
                    c.phone,
                    `Happy Birthday, ${c.fullName}! Warmest wishes from everyone at ${schoolName}. Wishing you abundant joy, good health, and excellence in the year ahead!`
                  )
                : '';

              return (
                <div
                  key={c.id}
                  className="rounded-xl border border-[#C4A56A] bg-[#F6F4EF] p-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {c.photoUrl ? (
                      <img
                        src={c.photoUrl}
                        alt={c.fullName}
                        className="h-10 w-9 object-cover border border-[#C4A56A] shrink-0"
                      />
                    ) : (
                      <div className="h-10 w-9 grid place-items-center bg-[#132238] text-white font-serif text-xs shrink-0">
                        {c.fullName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-[#132238] truncate">
                        {c.fullName}
                      </div>
                      <div className="text-[11px] text-slate-600 truncate">
                        {roleLabel} &bull; {c.monthDayLabel}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {c.email && (
                      <Button
                        size="sm"
                        variant={sentIds[c.id] ? 'outline' : 'dark'}
                        disabled={sendingId === c.id || Boolean(sentIds[c.id])}
                        onClick={async () => {
                          setSendingId(c.id);
                          const res = await sendManualBirthdayGreetingAction({
                            recipientEmail: c.email,
                            celebrantName: c.fullName,
                            roleLabel,
                          });
                          setSendingId(null);
                          if (res.ok) {
                            setSentIds((prev) => ({ ...prev, [c.id]: true }));
                            setFeedback(`Birthday email sent to ${c.fullName}!`);
                          } else {
                            setFeedback(res.error.message);
                          }
                        }}
                      >
                        <Send className="h-3 w-3 mr-1" />
                        {sentIds[c.id] ? 'Sent' : sendingId === c.id ? '...' : 'Email'}
                      </Button>
                    )}
                    {whatsappUrl && (
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-600"
                      >
                        <MessageCircle className="h-3 w-3" />
                        <span>Wish</span>
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Upcoming Next 30 Days */}
      {birthdays.upcomingCelebrants.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
            <CalendarDays className="h-3.5 w-3.5" />
            <span>Upcoming (Next 30 Days)</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {birthdays.upcomingCelebrants.slice(0, 14).map((u) => (
              <div
                key={u.id}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] flex items-center gap-2"
              >
                <strong className="text-[#132238]">{u.fullName}</strong>
                <span className="text-slate-500">{u.subtitle}</span>
                <Badge variant="gold">
                  {u.monthDayLabel} ({u.daysUntil}d)
                </Badge>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
