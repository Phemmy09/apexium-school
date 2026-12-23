'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  Circle,
  ClipboardCheck,
  FileSpreadsheet,
  MonitorPlay,
  Sparkles,
  Users,
  Wallet,
  MessageCircle,
  CalendarClock,
} from 'lucide-react';
import { buildWhatsAppUrl, formatNaira } from '@/lib/format';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { SchoolRole, SchoolSettings } from '@/types/database';

export function ExecutiveBriefAndChecklist({
  role,
  isSuperAdmin,
  schoolName,
  schoolSlug,
  settings,
  studentsCount,
  staffCount,
  todayCheckIns,
  collectedKobo,
  outstandingKobo,
  pendingAdmissions,
  scheduledTours,
  hasFeeStructures,
  onNavigateTab,
}: {
  role: SchoolRole;
  isSuperAdmin: boolean;
  schoolName: string;
  schoolSlug: string;
  settings: SchoolSettings;
  studentsCount: number;
  staffCount: number;
  todayCheckIns: number;
  collectedKobo: number;
  outstandingKobo: number;
  pendingAdmissions: number;
  scheduledTours: number;
  hasFeeStructures: boolean;
  onNavigateTab: (tab: string) => void;
}) {
  const [sharedClicked, setSharedClicked] = useState(false);
  const [hideChecklist, setHideChecklist] = useState(false);

  const isExecutive = role === 'owner' || isSuperAdmin;
  const isTeacher = role === 'editor';

  const hasBranding = Boolean(settings.logo_path && settings.stamp_path);
  const hasGps = Boolean(settings.portal_toggles?.attendance_config?.campus_lat);

  const steps = [
    {
      label: 'Upload School Logo & Stamp',
      done: hasBranding,
      tab: 'control',
    },
    {
      label: 'Add or Import Students',
      done: studentsCount > 0,
      tab: 'portal',
    },
    {
      label: 'Set Termly Fee Structures',
      done: hasFeeStructures,
      tab: 'bursary',
    },
    {
      label: 'Capture Campus GPS Pin (Anti-Cheat QR)',
      done: hasGps,
      tab: 'attendance',
    },
    {
      label: 'Share Website & Portal on WhatsApp',
      done: sharedClicked,
      tab: 'share',
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const shareUrl = `https://school.apexium.com.ng/s/${schoolSlug}`;
  const whatsappShare = buildWhatsAppUrl(
    '',
    `Welcome to ${schoolName}! Visit our official website, admissions & parent portal here: ${shareUrl}`
  );

  if (isTeacher) {
    return (
      <Card className="bg-slate-900 text-white border-amber-500/30 space-y-3">
        <div className="flex items-center justify-between">
          <strong className="text-sm text-amber-300">Teacher Quick Actions</strong>
          <Badge variant="gold">Calm Workspace</Badge>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: '1-Tap Class Roll Call', icon: ClipboardCheck, tab: 'attendance' },
            { label: 'Enter Student Scores', icon: FileSpreadsheet, tab: 'results' },
            { label: 'Create CBT / Lesson', icon: MonitorPlay, tab: 'cbt' },
            { label: 'AI Lesson Helper', icon: Sparkles, tab: 'ai' },
          ].map((a) => {
            const Icon = a.icon;
            return (
              <button
                key={a.label}
                type="button"
                onClick={() => onNavigateTab(a.tab)}
                className="flex items-center gap-2.5 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-left text-xs font-bold hover:border-amber-400 hover:bg-white/10 transition cursor-pointer"
              >
                <Icon className="h-4 w-4 text-amber-300 shrink-0" />
                <span>{a.label}</span>
              </button>
            );
          })}
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {isExecutive && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex items-start justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase text-slate-500">Enrolled</span>
              <div className="text-2xl font-bold text-slate-950 mt-0.5">{studentsCount}</div>
              <span className="text-[11px] text-slate-500">{staffCount} active staff</span>
            </div>
            <Users className="h-5 w-5 text-amber-700" />
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex items-start justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase text-slate-500">Today&apos;s Check-Ins</span>
              <div className="text-2xl font-bold text-emerald-700 mt-0.5">{todayCheckIns}</div>
              <span className="text-[11px] text-slate-500">Staff &amp; pupils verified</span>
            </div>
            <ClipboardCheck className="h-5 w-5 text-emerald-700" />
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex items-start justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase text-slate-500">Fees Collected</span>
              <div className="text-xl font-bold text-slate-950 mt-0.5">{formatNaira(collectedKobo)}</div>
              <span className="text-[11px] text-amber-800">
                Outstanding: {formatNaira(outstandingKobo)}
              </span>
            </div>
            <Wallet className="h-5 w-5 text-amber-700" />
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex items-start justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase text-slate-500">CRM Pipeline</span>
              <div className="text-2xl font-bold text-slate-950 mt-0.5">{pendingAdmissions}</div>
              <span className="text-[11px] text-slate-500">
                Pending • {scheduledTours} tour(s) booked
              </span>
            </div>
            <CalendarClock className="h-5 w-5 text-sky-700" />
          </div>
        </div>
      )}

      {isExecutive && doneCount < steps.length && !hideChecklist && (
        <Card className="border-amber-300 bg-amber-50/60 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge variant="gold">
                Launch Checklist: {doneCount}/{steps.length}
              </Badge>
              <strong className="text-sm text-slate-900">10-Minute Setup Guide</strong>
            </div>
            <button
              type="button"
              onClick={() => setHideChecklist(true)}
              className="text-xs text-slate-500 hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
          <div className="h-2 rounded-full bg-amber-200 overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all"
              style={{ width: `${Math.round((doneCount / steps.length) * 100)}%` }}
            />
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {steps.map((step) =>
              step.tab === 'share' ? (
                <a
                  key={step.label}
                  href={whatsappShare}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setSharedClicked(true)}
                  className="flex items-center gap-2 rounded-lg border border-emerald-400 bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" />
                  <span className="truncate">Share on WhatsApp</span>
                </a>
              ) : (
                <button
                  key={step.label}
                  type="button"
                  onClick={() => onNavigateTab(step.tab)}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium cursor-pointer transition ${
                    step.done
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                      : 'border-slate-200 bg-white text-slate-800 hover:border-amber-400'
                  }`}
                >
                  {step.done ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Circle className="h-4 w-4 text-slate-400 shrink-0" />
                  )}
                  <span className="leading-tight">{step.label}</span>
                </button>
              )
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
