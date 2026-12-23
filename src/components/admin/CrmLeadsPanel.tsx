'use client';

import { useState } from 'react';
import { Users, Send, Download, Tag } from 'lucide-react';
import { sendSegmentedCampaignAction } from '@/app/actions/admin';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export interface CrmLeadView {
  id: string;
  email: string;
  full_name: string;
  phone: string;
  segment: string;
  tags: string[];
  stage: string;
  source: string;
  last_activity_at: string;
}

const SEGMENT_LABELS: Record<string, string> = {
  prospective_parent_admission: 'Admissions Applicants',
  prospective_parent_tour: 'Campus Tour Leads',
  enrolled_parent: 'Enrolled Parents',
  website_inquiry: 'Website Inquiries',
  staff_lead: 'Staff Leads',
  school_owner: 'School Owners',
};

export function CrmLeadsPanel({ leads }: { leads: CrmLeadView[] }) {
  const [segmentFilter, setSegmentFilter] = useState('all');
  const [tagFilter, setTagFilter] = useState('all');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const allSegments = Array.from(new Set(leads.map((l) => l.segment))).sort();
  const allTags = Array.from(new Set(leads.flatMap((l) => l.tags ?? []))).sort();

  const filtered = leads.filter((l) => {
    if (segmentFilter !== 'all' && l.segment !== segmentFilter) return false;
    if (tagFilter !== 'all' && !(l.tags ?? []).includes(tagFilter)) return false;
    return true;
  });

  function exportCsv() {
    const header = ['Name', 'Email', 'Phone', 'Segment', 'Stage', 'Tags', 'Source'];
    const lines = [
      header.join(','),
      ...filtered.map((l) =>
        [
          `"${(l.full_name || '').replace(/"/g, '""')}"`,
          l.email,
          l.phone,
          l.segment,
          l.stage,
          `"${(l.tags ?? []).join(' ')}"`,
          l.source,
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `crm-leads-${segmentFilter}-${tagFilter}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Card className="space-y-5 border-amber-300/80">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Badge variant="gold">Segmented CRM &amp; Targeted Email</Badge>
          <h2 className="font-bold text-lg mt-1 flex items-center gap-2">
            <Users className="h-5 w-5 text-amber-800" /> Leads &amp; Audience Segments ({leads.length})
          </h2>
          <p className="text-xs text-slate-600">
            Every admission form, campus tour, inquiry, enrollment, and staff signup is
            automatically segmented &amp; tagged in Supabase for targeted email campaigns.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={exportCsv} disabled={filtered.length === 0}>
          <Download className="h-4 w-4 mr-1" /> Export Filtered CSV ({filtered.length})
        </Button>
      </div>

      {/* Segment Count Chips */}
      <div className="flex flex-wrap gap-2 text-xs">
        <button
          type="button"
          onClick={() => setSegmentFilter('all')}
          className={`rounded-full px-3 py-1.5 font-bold cursor-pointer border ${
            segmentFilter === 'all' ? 'bg-slate-950 text-amber-300 border-slate-950' : 'bg-white border-slate-200 text-slate-700'
          }`}
        >
          All ({leads.length})
        </button>
        {allSegments.map((seg) => {
          const count = leads.filter((l) => l.segment === seg).length;
          return (
            <button
              key={seg}
              type="button"
              onClick={() => setSegmentFilter(seg)}
              className={`rounded-full px-3 py-1.5 font-bold cursor-pointer border ${
                segmentFilter === seg ? 'bg-slate-950 text-amber-300 border-slate-950' : 'bg-white border-slate-200 text-slate-700'
              }`}
            >
              {SEGMENT_LABELS[seg] ?? seg} ({count})
            </button>
          );
        })}
      </div>

      {/* Tag Filter + Targeted Email Campaign Composer */}
      <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Tag className="h-3.5 w-3.5 text-amber-700" /> Filter by Tag:
          </div>
          <select
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium"
          >
            <option value="all">All Tags</option>
            {allTags.map((t) => (
              <option key={t} value={t}>
                #{t}
              </option>
            ))}
          </select>
          <Badge variant="emerald">Target Audience: {filtered.length} recipient(s)</Badge>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSending(true);
            setFeedback('');
            setErrorMsg('');
            const res = await sendSegmentedCampaignAction({
              segment: segmentFilter,
              tag: tagFilter,
              subject,
              message,
            });
            setSending(false);
            if (res.ok) {
              setFeedback(
                `Campaign sent to ${res.data.sent} of ${res.data.matched} matching lead(s) from noreply@apexium.com.ng!`
              );
              setSubject('');
              setMessage('');
            } else {
              setErrorMsg(res.error.message);
            }
          }}
          className="grid gap-2.5"
        >
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Campaign Email Subject *"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            required
          />
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={3}
            placeholder="Write your targeted announcement or follow-up message..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            required
          />
          {feedback && <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-900">{feedback}</div>}
          {errorMsg && <div className="rounded-lg bg-red-50 border border-red-200 p-2.5 text-xs text-red-700">{errorMsg}</div>}
          <Button type="submit" variant="dark" disabled={sending || filtered.length === 0}>
            <Send className="h-4 w-4 mr-1.5" />
            {sending
              ? 'Sending Targeted Emails...'
              : `Send Email to ${filtered.length} Filtered Lead(s)`}
          </Button>
        </form>
      </div>

      {/* Leads Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead className="bg-slate-100 text-xs uppercase">
            <tr>
              <th className="px-3 py-2.5">Name / Email</th>
              <th className="px-3 py-2.5">Segment</th>
              <th className="px-3 py-2.5">Stage</th>
              <th className="px-3 py-2.5">Tags</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-slate-500">
                  No leads match the selected segment/tag filter yet.
                </td>
              </tr>
            ) : (
              filtered.map((l) => (
                <tr key={l.id}>
                  <td className="px-3 py-2.5">
                    <strong className="block">{l.full_name || 'Contact'}</strong>
                    <span className="text-[11px] text-slate-500">
                      {l.email}
                      {l.phone ? ` • ${l.phone}` : ''}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <Badge variant="neutral">{SEGMENT_LABELS[l.segment] ?? l.segment}</Badge>
                  </td>
                  <td className="px-3 py-2.5">
                    <Badge
                      variant={
                        l.stage === 'converted'
                          ? 'emerald'
                          : l.stage === 'qualified'
                            ? 'gold'
                            : 'neutral'
                      }
                    >
                      {l.stage}
                    </Badge>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {(l.tags ?? []).map((t) => (
                        <span
                          key={t}
                          className="rounded bg-amber-100 text-amber-900 px-1.5 py-0.5 font-mono text-[10px]"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
