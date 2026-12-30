import { notFound } from 'next/navigation';
import { getCurrentSchool, getPublicAssetUrl } from '@/lib/tenant/resolve';
import { getDbForSchool } from '@/lib/tenant/db';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isLocalPreviewMode } from '@/lib/tenant/local-preview';
import { PortalClient } from '@/components/school/PortalClient';
import { CampusBirthdayBanner } from '@/components/school/CampusBirthdayBanner';

export const revalidate = 60;

export default async function SchoolPortalPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ payment_ref?: string; adm?: string }>;
}) {
  const { slug } = await params;
  const { payment_ref: paymentRef, adm: initialAdmNo } = await searchParams;
  const ctx = await getCurrentSchool(slug);
  if (!ctx) notFound();

  const localPreview = isLocalPreviewMode();
  const schoolId = ctx.school.id;
  // Use service-role on live Supabase strictly filtered by school_id and projecting only public-safe columns
  // (never exposing cbt_questions.correct_index or elearning_lessons.access_pin/content_body to anon visitors).
  const client = localPreview ? (await getDbForSchool(schoolId)).client : createSupabaseAdminClient();
  const [feeRes, cbtRes, questionsRes, lessonsRes, coursesRes] = await Promise.all([
    client
      .from('fee_items')
      .select('id, section, class_group, title, amount_kobo, levy_kobo, notes')
      .eq('school_id', schoolId)
      .eq('is_active', true)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true })
      .limit(50),
    client
      .from('cbt_assessments')
      .select('id, title, kind, class_name, subject_name, duration_minutes')
      .eq('school_id', schoolId)
      .eq('status', 'published')
      .is('deleted_at', null)
      .limit(20),
    client
      .from('cbt_questions')
      .select('id, assessment_id, prompt, options')
      .eq('school_id', schoolId)
      .order('sort_order', { ascending: true })
      .limit(200),
    client
      .from('elearning_lessons')
      .select('id, title, class_name, subject_name, access_pin, watch_count')
      .eq('school_id', schoolId)
      .eq('status', 'published')
      .is('deleted_at', null)
      .limit(30),
    client
      .from('subjects')
      .select('id, name, code, section')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .order('name', { ascending: true })
      .limit(80),
  ]);

  const questionsByAssessment = new Map<string, Array<{ id: string; prompt: string; options: string[] }>>();
  for (const q of (questionsRes.data ?? []) as Array<{
    id: string;
    assessment_id: string;
    prompt: string;
    options: string[];
  }>) {
    const arr = questionsByAssessment.get(q.assessment_id) ?? [];
    arr.push({ id: q.id, prompt: q.prompt, options: Array.isArray(q.options) ? q.options : [] });
    questionsByAssessment.set(q.assessment_id, arr);
  }

  const cbtAssessments = ((cbtRes.data ?? []) as Array<{
    id: string;
    title: string;
    kind: string;
    class_name: string;
    subject_name: string;
    duration_minutes: number;
  }>).map((a) => ({
    ...a,
    questions: questionsByAssessment.get(a.id) ?? [],
  }));

  const elearningLessons = ((lessonsRes.data ?? []) as Array<{
    id: string;
    title: string;
    class_name: string;
    subject_name: string;
    access_pin: string;
    watch_count: number;
  }>).map((l) => ({
    id: l.id,
    title: l.title,
    class_name: l.class_name,
    subject_name: l.subject_name,
    has_pin: Boolean(l.access_pin),
    watch_count: Number(l.watch_count ?? 0),
  }));

  return (
    <div className="bg-[#F6F4EF] text-[#1D2430]">
      <CampusBirthdayBanner
        schoolId={ctx.school.id}
        schoolName={ctx.school.name}
        timezone={ctx.school.timezone}
      />
      <section className="print:hidden bg-[#132238] text-white py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 space-y-3">
          <h1 className="font-serif font-normal text-4xl sm:text-5xl text-white">
            Parent &amp; Student Portal
          </h1>
          <p className="text-base text-white/80 max-w-2xl">
            Academic reports, examinations, learning resources, and school fees for {ctx.school.name}.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-14 sm:py-16">
        <PortalClient
        schoolSlug={ctx.school.slug}
        schoolName={ctx.school.name}
        schoolMotto={ctx.settings.motto}
        schoolLogoUrl={getPublicAssetUrl(ctx.settings.logo_path)}
        schoolAddress={ctx.settings.campus_address}
        schoolPhone={ctx.settings.phone_primary}
        schoolCode={ctx.settings.school_code}
        paystackEnabled={Boolean(ctx.settings.feature_flags?.paystack_enabled)}
        useResultPins={Boolean(ctx.settings.use_result_pins)}
        bankInstructions={ctx.settings.bank_payment_instructions}
        bankAccountNumber={ctx.settings.bank_account_number ?? ''}
        bankName={ctx.settings.bank_name ?? ''}
        feeItems={feeRes.data ?? []}
        cbtAssessments={cbtAssessments}
        elearningLessons={elearningLessons}
        courses={(coursesRes.data ?? []) as Array<{ id: string; name: string; code: string; section: string }>}
        isLocalPreview={localPreview}
        paymentRef={paymentRef ?? ''}
        initialAdmNo={initialAdmNo ?? ''}
      />
      </div>
    </div>
  );
}
