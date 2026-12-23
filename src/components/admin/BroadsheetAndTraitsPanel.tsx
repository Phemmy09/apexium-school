'use client';

import { useState } from 'react';
import { Award, Download, Printer } from 'lucide-react';
import { saveStudentTraitsAction } from '@/app/actions/portal-admin';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { StudentRow } from '@/lib/ledger/types';

export interface ScoreMatrixRow {
  student_id: string;
  subject_id: string;
  ca1_score: number;
  ca2_score: number;
  exam_score: number;
  total_score: number | null;
}

function ordinal(rank: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = rank % 100;
  return `${rank}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

export function BroadsheetAndTraitsPanel({
  schoolName,
  students,
  subjects,
  allScores,
}: {
  schoolName: string;
  students: StudentRow[];
  subjects: Array<{ id: string; name: string; code: string }>;
  allScores: ScoreMatrixRow[];
}) {
  const classes = Array.from(new Set(students.map((s) => s.class_name))).sort();
  const [selectedClass, setSelectedClass] = useState(classes[0] ?? '');
  const [traitStudentId, setTraitStudentId] = useState(students[0]?.id ?? '');
  const [traits, setTraits] = useState({
    punctuality: 5,
    neatness: 5,
    leadership: 4,
    handwriting: 4,
    sports: 4,
    conduct: 5,
  });
  const [msg, setMsg] = useState('');

  const classStudents = students.filter((s) => !selectedClass || s.class_name === selectedClass);
  const scoreMap = new Map<string, number>();
  for (const sc of allScores) {
    const total = sc.total_score ?? Number(sc.ca1_score) + Number(sc.ca2_score) + Number(sc.exam_score);
    scoreMap.set(`${sc.student_id}:${sc.subject_id}`, total);
  }

  const activeSubjects = subjects.filter((sub) =>
    classStudents.some((st) => scoreMap.has(`${st.id}:${sub.id}`))
  );
  const displaySubjects = activeSubjects.length > 0 ? activeSubjects : subjects.slice(0, 6);

  const rankedRows = classStudents
    .map((st) => {
      const vals = displaySubjects.map((sub) => scoreMap.get(`${st.id}:${sub.id}`) ?? null);
      const present = vals.filter((v): v is number => v !== null);
      const total = present.reduce((a, b) => a + b, 0);
      const avg = present.length > 0 ? Math.round((total / present.length) * 10) / 10 : 0;
      return { student: st, vals, total, avg };
    })
    .sort((a, b) => b.total - a.total)
    .map((r, idx) => ({ ...r, position: ordinal(idx + 1) }));

  function exportCsv() {
    const header = [
      'Position',
      'Admission No',
      'Student Name',
      ...displaySubjects.map((s) => s.code || s.name),
      'Total',
      'Average',
    ];
    const lines = [
      header.join(','),
      ...rankedRows.map((r) =>
        [
          r.position,
          r.student.admission_number,
          `"${r.student.first_name} ${r.student.last_name}"`,
          ...r.vals.map((v) => (v === null ? '' : String(v))),
          String(r.total),
          String(r.avg),
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedClass || 'class'}-broadsheet.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* 1. Class Broadsheet Master Sheet */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Badge variant="gold">Executive Academic Report</Badge>
            <h3 className="font-serif text-2xl font-bold mt-1">
              {schoolName} — Class Broadsheet Master Sheet
            </h3>
          </div>
          <div className="flex flex-wrap gap-2 print:hidden">
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {classes.length === 0 && <option value="">All Classes</option>}
              {classes.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
            <Button type="button" variant="outline" onClick={exportCsv} disabled={rankedRows.length === 0}>
              <Download className="h-4 w-4 mr-1" /> CSV
            </Button>
            <Button type="button" variant="dark" onClick={() => window.print()}>
              <Printer className="h-4 w-4 mr-1" /> Print Broadsheet
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 text-amber-300 uppercase">
              <tr>
                <th className="px-3 py-2.5">Pos</th>
                <th className="px-3 py-2.5">Student</th>
                {displaySubjects.map((sub) => (
                  <th key={sub.id} className="px-2 py-2.5 text-center">
                    {sub.code || sub.name.slice(0, 4)}
                  </th>
                ))}
                <th className="px-3 py-2.5 text-center">Total</th>
                <th className="px-3 py-2.5 text-center">Avg %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {rankedRows.length === 0 ? (
                <tr>
                  <td colSpan={displaySubjects.length + 4} className="px-4 py-6 text-center text-slate-500">
                    No students found in this class yet.
                  </td>
                </tr>
              ) : (
                rankedRows.map((row) => (
                  <tr key={row.student.id}>
                    <td className="px-3 py-2 font-bold text-amber-800">{row.position}</td>
                    <td className="px-3 py-2 font-medium whitespace-nowrap">
                      {row.student.first_name} {row.student.last_name}
                    </td>
                    {row.vals.map((val, i) => (
                      <td key={i} className="px-2 py-2 text-center font-mono">
                        {val === null ? '—' : val}
                      </td>
                    ))}
                    <td className="px-3 py-2 text-center font-bold">{row.total}</td>
                    <td className="px-3 py-2 text-center font-bold text-emerald-700">{row.avg}%</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 2. Psychomotor & Affective Ratings */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-lg flex items-center gap-2">
              <Award className="h-5 w-5 text-amber-700" /> Psychomotor &amp; Affective Domain Ratings (1–5)
            </h3>
            <p className="text-xs text-slate-600">
              Saved ratings appear automatically on the student&apos;s printable Termly Report Card.
            </p>
          </div>
        </div>

        {msg && <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900">{msg}</div>}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={traitStudentId}
            onChange={(e) => setTraitStudentId(e.target.value)}
            className="sm:col-span-2 lg:col-span-4 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.first_name} {s.last_name} ({s.class_name} • {s.admission_number})
              </option>
            ))}
          </select>
          {(
            ['punctuality', 'neatness', 'leadership', 'handwriting', 'sports', 'conduct'] as const
          ).map((key) => (
            <label key={key} className="block text-xs font-semibold capitalize">
              {key} (1–5)
              <input
                type="number"
                min={1}
                max={5}
                value={traits[key]}
                onChange={(e) =>
                  setTraits((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </label>
          ))}
        </div>
        <Button
          type="button"
          variant="dark"
          disabled={!traitStudentId}
          onClick={async () => {
            setMsg('');
            const res = await saveStudentTraitsAction({
              student_id: traitStudentId,
              ...traits,
            });
            setMsg(
              res.ok
                ? 'Psychomotor & Affective ratings saved to student report card!'
                : res.error.message
            );
          }}
        >
          Save Ratings to Report Card
        </Button>
      </Card>
    </div>
  );
}
