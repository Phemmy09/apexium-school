import { notFound } from 'next/navigation';
import { getCurrentSchool, getPublicAssetUrl } from '@/lib/tenant/resolve';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { formatLagosDate } from '@/lib/format';
import { isWhiteLabelTier } from '@/lib/billing/pricing';
import { PrintTriggerButton } from '@/components/ui/PrintTriggerButton';

export const dynamic = 'force-dynamic';

export default async function AdmissionOfferLetterPage({
  params,
}: {
  params: Promise<{ slug: string; applicationNumber: string }>;
}) {
  const { slug, applicationNumber } = await params;
  const ctx = await getCurrentSchool(slug);
  if (!ctx) notFound();

  const admin = createSupabaseAdminClient();
  const { data: app } = await admin
    .from('admission_applications')
    .select(
      'application_number, student_first_name, student_last_name, student_other_name, section, class_applying, parent_name, status, updated_at'
    )
    .eq('school_id', ctx.school.id)
    .eq('application_number', decodeURIComponent(applicationNumber))
    .is('deleted_at', null)
    .maybeSingle();

  if (!app || app.status !== 'admitted') {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-2">
        <h1 className="font-serif text-2xl font-bold">Offer Letter Not Available</h1>
        <p className="text-sm text-slate-600">
          An official admission offer letter is issued once application{' '}
          <code>{decodeURIComponent(applicationNumber)}</code> has been approved as{' '}
          <strong>Admitted</strong>.
        </p>
      </div>
    );
  }

  const logoUrl = getPublicAssetUrl(ctx.settings.logo_path ?? null);
  const stampUrl = getPublicAssetUrl(ctx.settings.stamp_path ?? null);
  const sigUrl = getPublicAssetUrl(ctx.settings.principal_signature_path ?? null);
  const studentFullName = [app.student_first_name, app.student_other_name, app.student_last_name]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 space-y-6">
      <div className="print:hidden flex justify-end">
        <PrintTriggerButton
          targetId="printable-offer-letter"
          label="Print / Save Offer Letter (PDF)"
          title={`Admission Offer Letter - ${String(app.application_number)}`}
        />
      </div>

      <article
        id="printable-offer-letter"
        className="rounded-2xl border-2 border-amber-500/60 bg-white p-8 sm:p-12 shadow-lg space-y-6 text-slate-900"
      >
        <header className="flex flex-wrap items-center gap-4 border-b-2 border-slate-900 pb-5">
          {logoUrl && (
            <img
              src={logoUrl}
              alt={ctx.school.name}
              className="h-20 w-20 rounded-xl object-contain border border-slate-200 p-1"
            />
          )}
          <div className="flex-1 min-w-[200px]">
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-slate-950">
              {ctx.school.name}
            </h1>
            {ctx.school.secondary_name && (
              <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
                &amp; {ctx.school.secondary_name}
              </p>
            )}
            <p className="text-xs italic text-slate-600 mt-0.5">{ctx.settings.motto}</p>
            <p className="text-[11px] text-slate-500 mt-1">
              {ctx.settings.campus_address} • {ctx.settings.phone_primary} • {ctx.settings.contact_email}
            </p>
          </div>
        </header>

        <div className="flex flex-wrap justify-between text-xs text-slate-600">
          <span>
            <strong>Reference:</strong>{' '}
            <code className="font-mono font-bold text-slate-900">{app.application_number}</code>
          </span>
          <span>
            <strong>Date Issued:</strong> {formatLagosDate(String(app.updated_at), false)}
          </span>
        </div>

        <h2 className="text-center font-serif text-xl font-bold underline underline-offset-4">
          OFFICIAL OFFER OF PROVISIONAL ADMISSION
        </h2>

        <div className="space-y-4 text-sm leading-relaxed">
          <p>Dear <strong>{String(app.parent_name || 'Parent / Guardian')}</strong>,</p>
          <p>
            We are pleased to congratulate you and formally offer{' '}
            <strong>{studentFullName}</strong> provisional admission into{' '}
            <strong>
              {String(app.section)} — {String(app.class_applying)}
            </strong>{' '}
            at <strong>{ctx.school.name}</strong>.
          </p>
          <p>
            This offer reflects our confidence that your ward will thrive academically, socially,
            and morally in our nurturing learning community. To complete enrollment, kindly visit
            the school office or log into the School Portal to review fee instructions, uniforms,
            and resumption dates.
          </p>
          {ctx.settings.bank_payment_instructions && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-950">
              <strong>Payment &amp; Resumption Notes:</strong>
              <p className="mt-1 whitespace-pre-wrap">{ctx.settings.bank_payment_instructions}</p>
            </div>
          )}
        </div>

        <footer className="pt-8 flex flex-wrap items-end justify-between gap-6">
          <div className="space-y-2">
            {sigUrl && (
              <img src={sigUrl} alt="Principal Signature" className="h-14 object-contain" />
            )}
            <div className="border-t border-slate-400 pt-1 text-xs">
              <strong>Head of School / Proprietress</strong>
              <div className="text-slate-500">{ctx.school.name}</div>
            </div>
          </div>
          {stampUrl && (
            <img
              src={stampUrl}
              alt="Official School Stamp"
              className="h-24 w-24 object-contain opacity-90"
            />
          )}
        </footer>
      </article>
      {!isWhiteLabelTier(ctx.settings.portal_toggles) && (
        <p className="text-center text-[11px] text-slate-500">
          Issued via{' '}
          <a href="https://school.apexium.com.ng/onboard" className="text-amber-800 font-semibold hover:underline">
            Apexium School OS
          </a>{' '}
          — Launch your school free for 90 days.
        </p>
      )}
    </div>
  );
}
