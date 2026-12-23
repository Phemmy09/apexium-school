import Link from 'next/link';
import {
  Globe,
  Award,
  MonitorPlay,
  QrCode,
  Wallet,
  Sparkles,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

const CAPABILITIES = [
  {
    icon: Globe,
    title: 'Branded School Websites',
    body: 'Custom domain or subdomain sites with dedicated Early Years, Primary, and Secondary pages, daily notices, and event galleries.',
  },
  {
    icon: Award,
    title: 'Result Checker & Report Cards',
    body: 'Automated CA/Exam grading splits, teacher & principal auto-comments, scratch-card PIN protection, and stamped printable reports.',
  },
  {
    icon: MonitorPlay,
    title: 'CBT Exams & e-Learning',
    body: 'Timed online quizzes, assignments with instant scoring, and PIN-protected digital lessons tracked per student.',
  },
  {
    icon: QrCode,
    title: 'Smart Attendance & QR IDs',
    body: 'Staff and student clock-in feeds, printable gate & classroom QR posters, health reports, and digital ID cards.',
  },
  {
    icon: Wallet,
    title: 'Bursary, Payments & Receipts',
    body: 'Fee structures, termly invoices, Paystack & Monnify online fees, offline cash/POS sync, expenses, requisitions, and official receipts.',
  },
  {
    icon: Sparkles,
    title: 'AI Teaching Assistant',
    body: 'Generate curriculum-aligned lesson notes and CBT question banks directly inside the staff dashboard in seconds.',
  },
];

export default function PlatformRootPage() {
  return (
    <div className="min-h-screen bg-[#0D1017] text-slate-100">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:py-24 space-y-16">
        {/* Hero */}
        <header className="space-y-6 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="gold" className="bg-amber-400/15 text-amber-300 border-amber-400/40">
              Apexium School OS
            </Badge>
            <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400 font-medium">
              <ShieldCheck className="h-4 w-4" /> NDPA-Ready &amp; Multi-School Isolated
            </span>
          </div>
          <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-bold text-white leading-[1.08]">
            The Complete Digital School Website, Portal &amp; Bursary Suite
          </h1>
          <p className="text-slate-300 text-base sm:text-lg leading-relaxed">
            Built for discerning schools across Nigeria — unify online admissions, fee payments with official receipts,
            verified report cards, CBT exams, attendance, and parent communication under one polished platform.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/s/golden-triumphant"
              className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-6 py-3 text-sm font-bold text-slate-950 shadow-lg hover:bg-amber-300 transition"
            >
              Visit Golden Triumphant School <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/admin"
              className="inline-flex items-center gap-2 rounded-xl border border-amber-400/40 bg-white/5 px-6 py-3 text-sm font-semibold text-amber-200 hover:bg-white/10 transition"
            >
              Staff Admin Login
            </Link>
            <Link
              href="/super-admin"
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-6 py-3 text-sm font-semibold text-slate-200 hover:bg-white/10 transition"
            >
              Super Admin Console
            </Link>
          </div>
        </header>

        {/* Capabilities Grid */}
        <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {CAPABILITIES.map((cap) => {
            const Icon = cap.icon;
            return (
              <Card
                key={cap.title}
                className="bg-slate-900/80 border-amber-500/20 text-slate-100 space-y-3 hover:border-amber-400/50 transition"
              >
                <div className="h-10 w-10 rounded-xl bg-amber-400/15 text-amber-300 grid place-items-center">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="font-serif text-xl font-bold text-white">{cap.title}</h2>
                <p className="text-sm text-slate-300 leading-relaxed">{cap.body}</p>
              </Card>
            );
          })}
        </section>

        {/* Featured School Card */}
        <section className="rounded-2xl border border-amber-500/30 bg-gradient-to-r from-amber-500/10 via-slate-900/90 to-emerald-900/20 p-6 sm:p-8 flex flex-wrap items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Featured Flagship Campus
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-white">
              Golden Triumphant Montessori School &amp; College
            </h2>
            <p className="text-sm text-slate-300">
              Early Years / Montessori, Primary School (Basic 1–6), and Secondary College (JSS1–S.S III) on one unified campus in Papalanto, Ewekoro, Ogun State.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/s/golden-triumphant/admissions"
              className="rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300"
            >
              Apply for Sept 2027
            </Link>
            <Link
              href="/s/golden-triumphant/portal"
              className="rounded-xl border border-white/25 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10"
            >
              Open Portal &amp; Fees
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
