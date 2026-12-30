import 'server-only';
import { Resend } from 'resend';
import { getServerEnv } from '@/lib/env';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createLocalPreviewClient, isLocalPreviewMode } from '@/lib/tenant/local-preview';
import { logEvent } from '@/lib/security/logger';

export interface EnqueueNotificationInput {
  schoolId: string;
  channel: 'email' | 'sms';
  recipient: string;
  template: string;
  payload: Record<string, string | number>;
  idempotencyKey: string;
  sendNow?: boolean;
}

export interface BrandedEmailInput {
  to: string;
  subject: string;
  heading: string;
  bodyHtml: string;
  bodyText: string;
  ctaLabel?: string;
  ctaUrl?: string;
  fromName?: string;
  replyTo?: string;
}

const DAILY_SMS_CAP_DEFAULT = 500;
const MAX_OUTBOX_ATTEMPTS = 5;
const SUPER_ADMIN_ALERT_EMAIL = 'izzy.marketing.hub@gmail.com';
const PLATFORM_INFO_EMAIL = 'info@apexium.com.ng';

export function getPlatformSiteUrl(): string {
  const env = getServerEnv();
  const base = env.NEXT_PUBLIC_SITE_URL || 'https://school.apexium.com.ng';
  return base.replace(/\/+$/, '');
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildEmailHtml(opts: BrandedEmailInput): string {
  const brand = escapeHtml(opts.fromName || 'Apexium School');
  const heading = escapeHtml(opts.heading);
  const ctaBlock =
    opts.ctaLabel && opts.ctaUrl
      ? `<div style="margin:24px 0;">
          <a href="${escapeHtml(opts.ctaUrl)}" style="display:inline-block;background:#F59E0B;color:#0D1017;text-decoration:none;font-weight:700;font-size:14px;padding:12px 24px;border-radius:10px;">
            ${escapeHtml(opts.ctaLabel)}
          </a>
        </div>`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
  <head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
  <body style="margin:0;padding:0;background:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:#F1F5F9;padding:24px 12px;">
      <tr>
        <td align="center">
          <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width:560px;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E2E8F0;">
            <tr>
              <td style="background:#0D1017;padding:20px 28px;border-bottom:3px solid #F59E0B;">
                <div style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#FBBF24;font-weight:700;">Apexium School OS</div>
                <div style="font-size:20px;font-weight:700;color:#FFFFFF;margin-top:4px;">${brand}</div>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;font-size:14px;line-height:1.65;color:#1E293B;">
                <h1 style="margin:0 0 14px 0;font-size:20px;color:#0F172A;">${heading}</h1>
                ${opts.bodyHtml}
                ${ctaBlock}
              </td>
            </tr>
            <tr>
              <td style="background:#F8FAFC;padding:16px 28px;border-top:1px solid #E2E8F0;font-size:12px;color:#64748B;">
                Sent securely from ${brand} via Apexium School OS (${escapeHtml(getPlatformSiteUrl())}). If you did not expect this email, you can safely ignore it.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export async function sendBrandedEmail(opts: BrandedEmailInput): Promise<void> {
  const env = getServerEnv();
  if (!env.RESEND_API_KEY) {
    throw new Error('RESEND_API_KEY not configured');
  }
  const cleanFromName = (opts.fromName || 'Apexium School').replace(/[<>"]/g, '').trim();
  const fromHeader = env.EMAIL_FROM.includes('<')
    ? env.EMAIL_FROM
    : `${cleanFromName} <${env.EMAIL_FROM}>`;

  const resend = new Resend(env.RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: fromHeader,
    to: opts.to,
    subject: opts.subject,
    html: buildEmailHtml(opts),
    text: opts.bodyText,
    ...(opts.replyTo ? { replyTo: opts.replyTo } : {}),
  });
  if (error) {
    throw new Error(error.message);
  }
}

interface RenderedTemplate {
  subject: string;
  heading: string;
  html: string;
  text: string;
  ctaLabel?: string;
  ctaUrl?: string;
  fromName?: string;
}

function renderTemplate(template: string, payload: Record<string, unknown>): RenderedTemplate {
  const siteUrl = getPlatformSiteUrl();
  const schoolName = String(payload.school_name ?? 'Apexium School');
  const schoolSlug = String(payload.school_slug ?? '').trim();

  switch (template) {
    case 'admission_received': {
      const appNo = String(payload.application_number ?? '');
      const studentName = String(payload.student_name ?? 'Applicant');
      const section = String(payload.section ?? '');
      const classApplying = String(payload.class_applying ?? '');
      const parentName = String(payload.parent_name ?? 'Parent/Guardian');
      const parentEmail = String(payload.parent_email ?? '');
      const trackUrl = schoolSlug ? `${siteUrl}/s/${schoolSlug}/admissions` : siteUrl;
      return {
        fromName: schoolName,
        subject: `Application Received (${appNo}) — ${schoolName}`,
        heading: 'Admission Application Received',
        html: `
          <p>Dear ${escapeHtml(parentName)},</p>
          <p>Thank you for applying to <strong>${escapeHtml(schoolName)}</strong>. We have received the online admission application for your ward.</p>
          <table width="100%" cellpadding="10" cellspacing="0" style="background:#FFFBEB;border:1px solid #FCD34D;border-radius:10px;margin:16px 0;font-size:13px;">
            <tr><td><strong>Reference Code:</strong></td><td style="font-family:monospace;font-size:15px;font-weight:700;color:#92400E;">${escapeHtml(appNo)}</td></tr>
            <tr><td><strong>Applicant:</strong></td><td>${escapeHtml(studentName)}</td></tr>
            ${section || classApplying ? `<tr><td><strong>Section / Class:</strong></td><td>${escapeHtml(section)} — ${escapeHtml(classApplying)}</td></tr>` : ''}
            ${parentEmail ? `<tr><td><strong>Registered Email:</strong></td><td>${escapeHtml(parentEmail)}</td></tr>` : ''}
          </table>
          <p>Please keep your <strong>Reference Code</strong> and registered phone number to track your admission status online.</p>
        `,
        text: `Dear ${parentName},\n\nYour admission application for ${studentName} (${section} — ${classApplying}) at ${schoolName} has been received.\n\nReference Code: ${appNo}\nRegistered Email: ${parentEmail}\n\nTrack status online: ${trackUrl}`,
        ctaLabel: 'Track Application Status',
        ctaUrl: trackUrl,
      };
    }
    case 'admission_school_alert': {
      const appNo = String(payload.application_number ?? '');
      const studentName = String(payload.student_name ?? 'Applicant');
      const section = String(payload.section ?? '');
      const classApplying = String(payload.class_applying ?? '');
      const parentName = String(payload.parent_name ?? '');
      const parentEmail = String(payload.parent_email ?? '');
      const parentPhone = String(payload.parent_phone ?? '');
      return {
        fromName: schoolName,
        subject: `New Admission Application (${appNo}) — ${studentName}`,
        heading: 'New Online Admission Received',
        html: `
          <p>A new online admission application has been submitted for <strong>${escapeHtml(schoolName)}</strong>.</p>
          <ul style="padding-left:18px;">
            <li><strong>Reference Code:</strong> ${escapeHtml(appNo)}</li>
            <li><strong>Applicant:</strong> ${escapeHtml(studentName)}</li>
            <li><strong>Class:</strong> ${escapeHtml(section)} — ${escapeHtml(classApplying)}</li>
            <li><strong>Parent/Guardian:</strong> ${escapeHtml(parentName)} (${escapeHtml(parentPhone)})</li>
            <li><strong>Parent Email:</strong> ${escapeHtml(parentEmail)}</li>
          </ul>
        `,
        text: `New admission application ${appNo} for ${studentName} (${section} — ${classApplying}). Parent: ${parentName}, ${parentPhone}, ${parentEmail}. Review at ${siteUrl}/admin`,
        ctaLabel: 'Review in Admin Dashboard',
        ctaUrl: `${siteUrl}/admin`,
      };
    }
    case 'admission_enrolled': {
      const appNo = String(payload.application_number ?? '');
      const admNo = String(payload.admission_number ?? '');
      const studentName = String(payload.student_name ?? 'Student');
      const className = String(payload.class_name ?? '');
      const portalUrl = schoolSlug
        ? `${siteUrl}/s/${schoolSlug}/portal?adm=${encodeURIComponent(admNo)}`
        : siteUrl;
      return {
        fromName: schoolName,
        subject: `Welcome to ${schoolName} — Admission No: ${admNo}`,
        heading: 'Congratulations! Student Enrolled',
        html: `
          <p>Dear Parent/Guardian,</p>
          <p>We are pleased to confirm that <strong>${escapeHtml(studentName)}</strong> has been officially enrolled at <strong>${escapeHtml(schoolName)}</strong>.</p>
          <table width="100%" cellpadding="10" cellspacing="0" style="background:#ECFDF5;border:1px solid #6EE7B7;border-radius:10px;margin:16px 0;font-size:13px;">
            <tr><td><strong>Official Admission Number:</strong></td><td style="font-family:monospace;font-size:15px;font-weight:700;color:#065F46;">${escapeHtml(admNo)}</td></tr>
            <tr><td><strong>Application Reference:</strong></td><td>${escapeHtml(appNo)}</td></tr>
            <tr><td><strong>Assigned Class:</strong></td><td>${escapeHtml(className)}</td></tr>
          </table>
          <p>Use the Admission Number above on the School Portal to check results, pay fees, view receipts, and access CBT &amp; e-Learning.</p>
        `,
        text: `Congratulations! ${studentName} has been enrolled at ${schoolName}.\nOfficial Admission Number: ${admNo}\nApplication Reference: ${appNo}\nClass: ${className}\n\nOpen Portal: ${portalUrl}`,
        ctaLabel: 'Open Student / Parent Portal',
        ctaUrl: portalUrl,
      };
    }
    case 'contact_received': {
      const senderName = String(payload.full_name ?? 'Parent/Visitor');
      const subjectLine = String(payload.subject ?? 'Your Inquiry');
      return {
        fromName: schoolName,
        subject: `Inquiry Received: ${subjectLine} — ${schoolName}`,
        heading: 'We Received Your Message',
        html: `
          <p>Dear ${escapeHtml(senderName)},</p>
          <p>Thank you for contacting <strong>${escapeHtml(schoolName)}</strong> regarding <strong>${escapeHtml(subjectLine)}</strong>.</p>
          <p>Our school office has received your inquiry and will respond to you shortly.</p>
        `,
        text: `Dear ${senderName},\n\nThank you for contacting ${schoolName} regarding "${subjectLine}". Our office has received your message and will respond shortly.`,
        ctaLabel: 'Visit School Website',
        ctaUrl: schoolSlug ? `${siteUrl}/s/${schoolSlug}` : siteUrl,
      };
    }
    case 'contact_school_alert': {
      const senderName = String(payload.full_name ?? '');
      const senderEmail = String(payload.email ?? '');
      const senderPhone = String(payload.phone ?? '');
      const subjectLine = String(payload.subject ?? '');
      const message = String(payload.message ?? '');
      return {
        fromName: schoolName,
        subject: `Website Inquiry: ${subjectLine}`,
        heading: 'New Website Inquiry',
        html: `
          <p>A new message was submitted through your <strong>${escapeHtml(schoolName)}</strong> website contact form.</p>
          <ul style="padding-left:18px;">
            <li><strong>Name:</strong> ${escapeHtml(senderName)}</li>
            <li><strong>Email:</strong> ${escapeHtml(senderEmail)}</li>
            ${senderPhone ? `<li><strong>Phone:</strong> ${escapeHtml(senderPhone)}</li>` : ''}
            <li><strong>Subject:</strong> ${escapeHtml(subjectLine)}</li>
          </ul>
          <div style="background:#F8FAFC;border-left:4px solid #F59E0B;padding:12px 16px;margin-top:12px;white-space:pre-wrap;">${escapeHtml(message)}</div>
        `,
        text: `New inquiry from ${senderName} (${senderEmail}${senderPhone ? `, ${senderPhone}` : ''})\nSubject: ${subjectLine}\n\n${message}\n\nView inbox: ${siteUrl}/admin`,
        ctaLabel: 'Open Contact Inbox',
        ctaUrl: `${siteUrl}/admin`,
      };
    }
    case 'staff_signup_received': {
      const staffName = String(payload.full_name ?? 'Staff Member');
      const roleTitle = String(payload.role_title ?? 'Staff');
      return {
        fromName: schoolName,
        subject: `Staff Account Request Received — ${schoolName}`,
        heading: 'Your Staff Account Is Pending Approval',
        html: `
          <p>Dear ${escapeHtml(staffName)},</p>
          <p>Your staff account request as <strong>${escapeHtml(roleTitle)}</strong> for <strong>${escapeHtml(schoolName)}</strong> has been submitted.</p>
          <p>For security, a Super Admin must approve your account before you can access the dashboard. You will receive another email as soon as your account is approved.</p>
        `,
        text: `Dear ${staffName},\n\nYour staff account request (${roleTitle}) for ${schoolName} is pending Super Admin approval. You will be notified once approved.`,
      };
    }
    case 'staff_signup_admin_alert': {
      const staffName = String(payload.full_name ?? '');
      const staffEmail = String(payload.email ?? '');
      const roleTitle = String(payload.role_title ?? '');
      const requestedRole = String(payload.requested_role ?? 'editor');
      return {
        fromName: 'Apexium School OS',
        subject: `Action Required: Staff Approval for ${staffName} (${schoolName})`,
        heading: 'New Staff Account Pending Approval',
        html: `
          <p>A staff member has registered and is waiting for your approval in the Super Admin Console:</p>
          <ul style="padding-left:18px;">
            <li><strong>School:</strong> ${escapeHtml(schoolName)}</li>
            <li><strong>Name:</strong> ${escapeHtml(staffName)}</li>
            <li><strong>Email:</strong> ${escapeHtml(staffEmail)}</li>
            <li><strong>Position / Requested Access:</strong> ${escapeHtml(roleTitle)} (${escapeHtml(requestedRole)})</li>
          </ul>
        `,
        text: `New pending staff account for ${schoolName}: ${staffName} (${staffEmail}), ${roleTitle} / ${requestedRole}. Approve at ${siteUrl}/super-admin`,
        ctaLabel: 'Review & Approve in Super Admin',
        ctaUrl: `${siteUrl}/super-admin`,
      };
    }
    case 'staff_approved': {
      const grantedRole = String(payload.granted_role ?? 'staff');
      return {
        fromName: schoolName,
        subject: `Account Approved — ${schoolName}`,
        heading: 'Your Staff Account Has Been Approved',
        html: `
          <p>Good news! Your staff account for <strong>${escapeHtml(schoolName)}</strong> has been approved with <strong>${escapeHtml(grantedRole)}</strong> access.</p>
          <p>You can now sign in to manage your school portal, records, and tools.</p>
        `,
        text: `Your staff account for ${schoolName} has been approved (${grantedRole} access). Sign in at ${siteUrl}/admin`,
        ctaLabel: 'Sign In to Admin Dashboard',
        ctaUrl: `${siteUrl}/admin`,
      };
    }
    case 'school_onboarded': {
      const ownerName = String(payload.owner_name ?? 'School Administrator');
      const planLabel = String(payload.plan_label ?? '').trim();
      const aiCredits = payload.ai_credits ? Number(payload.ai_credits) : 0;
      const websiteUrl = `${siteUrl}/s/${schoolSlug}`;
      const portalUrl = `${siteUrl}/s/${schoolSlug}/portal`;
      const adminUrl = `${siteUrl}/admin`;
      return {
        fromName: 'Apexium School OS',
        subject: `Welcome to Apexium School OS — ${schoolName} is Live!`,
        heading: `${schoolName} Is Ready!`,
        html: `
          <p>Dear ${escapeHtml(ownerName)},</p>
          <p>Your school website, online admissions, student/parent portal, CBT exams, e-Learning, and bursary system for <strong>${escapeHtml(schoolName)}</strong> are now live.</p>
          <table width="100%" cellpadding="8" cellspacing="0" style="background:#F8FAFC;border:1px solid #CBD5E1;border-radius:10px;margin:16px 0;font-size:13px;">
            ${planLabel ? `<tr><td><strong>Selected Plan:</strong></td><td>${escapeHtml(planLabel)}</td></tr>` : ''}
            ${aiCredits > 0 ? `<tr><td><strong>AI Credits Provisioned:</strong></td><td>${aiCredits.toLocaleString()} credits</td></tr>` : ''}
            <tr><td><strong>Public School Website:</strong></td><td><a href="${escapeHtml(websiteUrl)}">${escapeHtml(websiteUrl)}</a></td></tr>
            <tr><td><strong>Student &amp; Parent Portal:</strong></td><td><a href="${escapeHtml(portalUrl)}">${escapeHtml(portalUrl)}</a></td></tr>
            <tr><td><strong>Staff Admin Dashboard:</strong></td><td><a href="${escapeHtml(adminUrl)}">${escapeHtml(adminUrl)}</a></td></tr>
          </table>
          <p>Log in to the Staff Admin Dashboard to upload your school logo, stamp, signature, customize fees, add classes &amp; subjects, and publish daily notices.</p>
        `,
        text: [
          `Welcome to Apexium School OS!`,
          ``,
          `${schoolName} is live:`,
          planLabel ? `Selected Plan: ${planLabel}` : '',
          aiCredits > 0 ? `AI Credits Provisioned: ${aiCredits.toLocaleString()}` : '',
          `Website: ${websiteUrl}`,
          `Portal: ${portalUrl}`,
          `Admin Dashboard: ${adminUrl}`,
        ]
          .filter(Boolean)
          .join('\n'),
        ctaLabel: 'Open Staff Admin Dashboard',
        ctaUrl: adminUrl,
      };
    }
    case 'new_school_admin_alert': {
      const secondaryName = String(payload.secondary_name ?? '').trim();
      const motto = String(payload.motto ?? '').trim();
      const campusAddress = String(payload.campus_address ?? '').trim();
      const contactEmail = String(payload.contact_email ?? '').trim();
      const phonePrimary = String(payload.phone_primary ?? '').trim();
      const whatsappNumber = String(payload.whatsapp_number ?? '').trim();
      const preset = String(payload.preset ?? 'unified');
      const planTier = String(payload.plan_tier ?? '').trim();
      const billingCycle = String(payload.billing_cycle ?? '').trim();
      const planLabel = String(payload.plan_label ?? '').trim();
      const countryName = String(payload.country_name ?? '').trim();
      const currencyCode = String(payload.currency_code ?? '').trim();
      const aiCredits = payload.ai_credits ? Number(payload.ai_credits) : 0;
      const ownerName = String(payload.owner_name ?? '').trim();
      const ownerEmail = String(payload.owner_email ?? '').trim();
      const websiteUrl = `${siteUrl}/s/${schoolSlug}`;
      const portalUrl = `${siteUrl}/s/${schoolSlug}/portal`;
      const adminUrl = `${siteUrl}/admin`;
      return {
        fromName: 'Apexium School OS',
        subject: `New School Onboarded: ${schoolName}${planTier ? ` (${planTier})` : ''}`,
        heading: 'A New School Just Self-Onboarded',
        html: `
          <p>A new school has onboarded on <strong>Apexium School OS</strong>. Full submission details below:</p>
          <table width="100%" cellpadding="8" cellspacing="0" style="background:#F8FAFC;border:1px solid #CBD5E1;border-radius:10px;margin:16px 0;font-size:13px;">
            <tr><td><strong>School Name:</strong></td><td>${escapeHtml(schoolName)}</td></tr>
            ${secondaryName ? `<tr><td><strong>Secondary / College Name:</strong></td><td>${escapeHtml(secondaryName)}</td></tr>` : ''}
            <tr><td><strong>URL Slug:</strong></td><td style="font-family:monospace;">${escapeHtml(schoolSlug)}</td></tr>
            ${motto ? `<tr><td><strong>Motto:</strong></td><td>${escapeHtml(motto)}</td></tr>` : ''}
            <tr><td><strong>Campus Structure:</strong></td><td>${escapeHtml(preset)}</td></tr>
            ${planLabel ? `<tr><td><strong>Selected Plan:</strong></td><td>${escapeHtml(planLabel)}</td></tr>` : planTier ? `<tr><td><strong>Selected Plan:</strong></td><td>${escapeHtml(planTier)} ${escapeHtml(billingCycle)}</td></tr>` : ''}
            ${aiCredits > 0 ? `<tr><td><strong>AI Credits Granted:</strong></td><td>${aiCredits.toLocaleString()} credits</td></tr>` : ''}
            ${countryName ? `<tr><td><strong>Country / Region:</strong></td><td>${escapeHtml(countryName)}${currencyCode ? ` (${escapeHtml(currencyCode)})` : ''}</td></tr>` : ''}
            ${campusAddress ? `<tr><td><strong>Campus Address:</strong></td><td>${escapeHtml(campusAddress)}</td></tr>` : ''}
            ${contactEmail ? `<tr><td><strong>School Office Email:</strong></td><td>${escapeHtml(contactEmail)}</td></tr>` : ''}
            ${phonePrimary ? `<tr><td><strong>Phone Number:</strong></td><td>${escapeHtml(phonePrimary)}</td></tr>` : ''}
            ${whatsappNumber ? `<tr><td><strong>WhatsApp Number:</strong></td><td>${escapeHtml(whatsappNumber)}</td></tr>` : ''}
            ${ownerName ? `<tr><td><strong>Owner / Principal Name:</strong></td><td>${escapeHtml(ownerName)}</td></tr>` : ''}
            <tr><td><strong>Owner Email:</strong></td><td>${escapeHtml(ownerEmail)}</td></tr>
            <tr><td><strong>Live Website URL:</strong></td><td><a href="${escapeHtml(websiteUrl)}">${escapeHtml(websiteUrl)}</a></td></tr>
            <tr><td><strong>Student / Parent Portal:</strong></td><td><a href="${escapeHtml(portalUrl)}">${escapeHtml(portalUrl)}</a></td></tr>
            <tr><td><strong>Admin Dashboard:</strong></td><td><a href="${escapeHtml(adminUrl)}">${escapeHtml(adminUrl)}</a></td></tr>
          </table>
        `,
        text: [
          `New school self-onboarded on Apexium School OS:`,
          `School Name: ${schoolName}`,
          secondaryName ? `Secondary Name: ${secondaryName}` : '',
          `Slug: ${schoolSlug}`,
          motto ? `Motto: ${motto}` : '',
          `Preset: ${preset}`,
          planLabel ? `Plan: ${planLabel}` : planTier ? `Plan: ${planTier} (${billingCycle})` : '',
          aiCredits > 0 ? `AI Credits Granted: ${aiCredits.toLocaleString()}` : '',
          countryName ? `Region: ${countryName}${currencyCode ? ` (${currencyCode})` : ''}` : '',
          campusAddress ? `Campus Address: ${campusAddress}` : '',
          contactEmail ? `School Office Email: ${contactEmail}` : '',
          phonePrimary ? `Phone: ${phonePrimary}` : '',
          whatsappNumber ? `WhatsApp: ${whatsappNumber}` : '',
          ownerName ? `Owner Name: ${ownerName}` : '',
          `Owner Email: ${ownerEmail}`,
          `Website: ${websiteUrl}`,
          `Portal: ${portalUrl}`,
          `Admin: ${adminUrl}`,
        ]
          .filter(Boolean)
          .join('\n'),
        ctaLabel: 'View in Super Admin',
        ctaUrl: `${siteUrl}/super-admin`,
      };
    }
    case 'payment_receipt': {
      const ref = String(payload.reference ?? '');
      const amount = String(payload.amount_formatted ?? '');
      const receiptUrl = schoolSlug
        ? `${siteUrl}/s/${schoolSlug}/receipts/${encodeURIComponent(ref)}`
        : siteUrl;
      return {
        fromName: schoolName,
        subject: `Fee Payment Receipt (${ref}) — ${schoolName}`,
        heading: 'School Fee Payment Confirmed',
        html: `
          <p>Dear Parent/Guardian,</p>
          <p>Your school fee payment for <strong>${escapeHtml(schoolName)}</strong> has been confirmed.</p>
          <table width="100%" cellpadding="10" cellspacing="0" style="background:#ECFDF5;border:1px solid #6EE7B7;border-radius:10px;margin:16px 0;font-size:13px;">
            <tr><td><strong>Amount Paid:</strong></td><td style="font-weight:700;">${escapeHtml(amount)}</td></tr>
            <tr><td><strong>Transaction Reference:</strong></td><td style="font-family:monospace;">${escapeHtml(ref)}</td></tr>
          </table>
        `,
        text: `Dear Parent/Guardian,\n\nYour school fee payment of ${amount} with reference ${ref} at ${schoolName} has been confirmed.\n\nView receipt: ${receiptUrl}`,
        ctaLabel: 'View Official Receipt',
        ctaUrl: receiptUrl,
      };
    }
    case 'payment_needs_review': {
      const ref = String(payload.reference ?? '');
      return {
        fromName: schoolName,
        subject: `Payment Amount Mismatch Alert (${ref})`,
        heading: 'Payment Requires Bursary Review',
        html: `<p>A payment (<code>${escapeHtml(ref)}</code>) settled with an amount different from the expected fee schedule and is marked <strong>needs_review</strong> in the Admin Dashboard.</p>`,
        text: `A payment (${ref}) settled with an amount different from the expected fee schedule and is marked needs_review in the Admin Dashboard.`,
        ctaLabel: 'Inspect in Admin Dashboard',
        ctaUrl: `${siteUrl}/admin`,
      };
    }
    case 'student_arrival_alert': {
      const studentName = String(payload.student_name ?? 'Your ward');
      const className = String(payload.class_name ?? '');
      const arrivalTime = String(payload.arrival_time ?? '');
      const statusLabel = String(payload.status_label ?? 'On Time');
      const portalUrl = schoolSlug ? `${siteUrl}/s/${schoolSlug}/portal` : siteUrl;
      return {
        fromName: schoolName,
        subject: `Safe Arrival: ${studentName} Checked In (${arrivalTime})`,
        heading: 'Ward Arrived at School',
        html: `
          <p>Dear Parent/Guardian,</p>
          <p>This is to confirm that <strong>${escapeHtml(studentName)}</strong>${className ? ` (${escapeHtml(className)})` : ''} arrived at <strong>${escapeHtml(schoolName)}</strong>.</p>
          <table width="100%" cellpadding="10" cellspacing="0" style="background:#ECFDF5;border:1px solid #6EE7B7;border-radius:10px;margin:16px 0;font-size:13px;">
            <tr><td><strong>Arrival Time (WAT):</strong></td><td style="font-weight:700;">${escapeHtml(arrivalTime)}</td></tr>
            <tr><td><strong>Attendance Status:</strong></td><td>${escapeHtml(statusLabel)}</td></tr>
          </table>
        `,
        text: `Dear Parent/Guardian,\n\n${studentName}${className ? ` (${className})` : ''} arrived at ${schoolName} at ${arrivalTime} (${statusLabel}).`,
        ctaLabel: 'Open School Portal',
        ctaUrl: portalUrl,
      };
    }
    case 'bus_transit_alert': {
      const studentName = String(payload.student_name ?? 'Your ward');
      const className = String(payload.class_name ?? '');
      const busRoute = String(payload.bus_route ?? 'School Gate');
      const eventLabel = String(payload.event_label ?? 'Transit Update');
      const eventTime = String(payload.event_time ?? '');
      const pickupPerson = String(payload.pickup_person ?? '').trim();
      const portalUrl = schoolSlug ? `${siteUrl}/s/${schoolSlug}/portal` : siteUrl;
      return {
        fromName: schoolName,
        subject: `Safety Update: ${studentName} — ${eventLabel} (${eventTime})`,
        heading: 'Verified Pick-Up & Bus Safety Update',
        html: `
          <p>Dear Parent/Guardian,</p>
          <p>Here is a live safety update for <strong>${escapeHtml(studentName)}</strong>${className ? ` (${escapeHtml(className)})` : ''} at <strong>${escapeHtml(schoolName)}</strong>:</p>
          <table width="100%" cellpadding="10" cellspacing="0" style="background:#EFF6FF;border:1px solid #93C5FD;border-radius:10px;margin:16px 0;font-size:13px;">
            <tr><td><strong>Event:</strong></td><td style="font-weight:700;">${escapeHtml(eventLabel)}</td></tr>
            <tr><td><strong>Route / Gate:</strong></td><td>${escapeHtml(busRoute)}</td></tr>
            ${pickupPerson ? `<tr><td><strong>Released To:</strong></td><td>${escapeHtml(pickupPerson)} (PIN Verified)</td></tr>` : ''}
            <tr><td><strong>Time (WAT):</strong></td><td>${escapeHtml(eventTime)}</td></tr>
          </table>
        `,
        text: `Safety Update for ${studentName} at ${schoolName}: ${eventLabel} at ${busRoute} (${eventTime})${pickupPerson ? `. Released to: ${pickupPerson} (PIN Verified)` : ''}.`,
        ctaLabel: 'Open School Portal',
        ctaUrl: portalUrl,
      };
    }
    case 'fee_reminder': {
      const studentName = String(payload.student_name ?? 'Student');
      const invoiceNo = String(payload.invoice_number ?? '');
      const balanceFormatted = String(payload.balance_formatted ?? '');
      const dueDate = String(payload.due_date ?? '');
      const dvaBank = String(payload.dva_bank ?? '').trim();
      const dvaAccount = String(payload.dva_account ?? '').trim();
      const dvaName = String(payload.dva_name ?? '').trim();
      const portalUrl = schoolSlug ? `${siteUrl}/s/${schoolSlug}/portal` : siteUrl;
      return {
        fromName: schoolName,
        subject: `School Fee Reminder: ${balanceFormatted} Due — ${studentName}`,
        heading: 'Friendly School Fee Balance Reminder',
        html: `
          <p>Dear Parent/Guardian,</p>
          <p>This is a reminder of the outstanding school fee balance for <strong>${escapeHtml(studentName)}</strong> at <strong>${escapeHtml(schoolName)}</strong>.</p>
          <table width="100%" cellpadding="10" cellspacing="0" style="background:#FFFBEB;border:1px solid #FCD34D;border-radius:10px;margin:16px 0;font-size:13px;">
            ${invoiceNo ? `<tr><td><strong>Invoice No:</strong></td><td style="font-family:monospace;">${escapeHtml(invoiceNo)}</td></tr>` : ''}
            <tr><td><strong>Balance Due:</strong></td><td style="font-weight:700;color:#92400E;">${escapeHtml(balanceFormatted)}</td></tr>
            ${dueDate ? `<tr><td><strong>Due Date:</strong></td><td>${escapeHtml(dueDate)}</td></tr>` : ''}
            ${dvaAccount ? `<tr><td><strong>Dedicated Transfer Account:</strong></td><td><strong>${escapeHtml(dvaAccount)}</strong> — ${escapeHtml(dvaBank)}${dvaName ? ` (${escapeHtml(dvaName)})` : ''}</td></tr>` : ''}
          </table>
          <p>${dvaAccount ? 'Transfer directly to the student virtual account above or pay online via the School Portal for instant receipt confirmation.' : 'Please pay securely online via the School Portal to receive your official stamped receipt instantly.'}</p>
        `,
        text: `Fee reminder for ${studentName} (${schoolName}). Invoice: ${invoiceNo}. Balance due: ${balanceFormatted}${dueDate ? ` (Due: ${dueDate})` : ''}.${dvaAccount ? ` Transfer to: ${dvaBank} ${dvaAccount} (${dvaName}).` : ''} Pay online: ${portalUrl}`,
        ctaLabel: 'Pay School Fees Online',
        ctaUrl: portalUrl,
      };
    }
    case 'campus_tour_booked': {
      const parentName = String(payload.parent_name ?? 'Parent/Guardian');
      const preferredDate = String(payload.preferred_date ?? '');
      const preferredTime = String(payload.preferred_time ?? '');
      const sectionInterest = String(payload.section_interest ?? '');
      const admissionsUrl = schoolSlug ? `${siteUrl}/s/${schoolSlug}/admissions` : siteUrl;
      return {
        fromName: schoolName,
        subject: `Campus Tour Confirmed (${preferredDate}) — ${schoolName}`,
        heading: 'Your Campus Tour Is Scheduled!',
        html: `
          <p>Dear ${escapeHtml(parentName)},</p>
          <p>We look forward to welcoming you to <strong>${escapeHtml(schoolName)}</strong>!</p>
          <table width="100%" cellpadding="10" cellspacing="0" style="background:#ECFDF5;border:1px solid #6EE7B7;border-radius:10px;margin:16px 0;font-size:13px;">
            <tr><td><strong>Date:</strong></td><td>${escapeHtml(preferredDate)}</td></tr>
            <tr><td><strong>Time:</strong></td><td>${escapeHtml(preferredTime)}</td></tr>
            ${sectionInterest ? `<tr><td><strong>Section of Interest:</strong></td><td>${escapeHtml(sectionInterest)}</td></tr>` : ''}
          </table>
        `,
        text: `Dear ${parentName},\n\nYour campus tour at ${schoolName} is scheduled for ${preferredDate} at ${preferredTime}${sectionInterest ? ` (${sectionInterest})` : ''}.`,
        ctaLabel: 'View Admissions Page',
        ctaUrl: admissionsUrl,
      };
    }
    case 'campus_tour_school_alert': {
      const parentName = String(payload.parent_name ?? '');
      const parentEmail = String(payload.parent_email ?? '');
      const parentPhone = String(payload.parent_phone ?? '');
      const preferredDate = String(payload.preferred_date ?? '');
      const preferredTime = String(payload.preferred_time ?? '');
      const sectionInterest = String(payload.section_interest ?? '');
      const notes = String(payload.notes ?? '');
      return {
        fromName: schoolName,
        subject: `New Campus Tour Booking: ${parentName} (${preferredDate})`,
        heading: 'New Campus Tour Scheduled',
        html: `
          <p>A prospective parent booked a campus visit for <strong>${escapeHtml(schoolName)}</strong>:</p>
          <ul style="padding-left:18px;">
            <li><strong>Parent:</strong> ${escapeHtml(parentName)} (${escapeHtml(parentPhone)})</li>
            <li><strong>Email:</strong> ${escapeHtml(parentEmail)}</li>
            <li><strong>Preferred Date &amp; Time:</strong> ${escapeHtml(preferredDate)} at ${escapeHtml(preferredTime)}</li>
            ${sectionInterest ? `<li><strong>Section:</strong> ${escapeHtml(sectionInterest)}</li>` : ''}
            ${notes ? `<li><strong>Notes:</strong> ${escapeHtml(notes)}</li>` : ''}
          </ul>
        `,
        text: `New campus tour booking: ${parentName}, ${parentPhone}, ${parentEmail}, ${preferredDate} at ${preferredTime}. Section: ${sectionInterest}. ${notes}`,
        ctaLabel: 'Open Admissions CRM',
        ctaUrl: `${siteUrl}/admin`,
      };
    }
    case 'admission_offer_letter': {
      const appNo = String(payload.application_number ?? '');
      const studentName = String(payload.student_name ?? 'Applicant');
      const classApplying = String(payload.class_applying ?? '');
      const parentName = String(payload.parent_name ?? 'Parent/Guardian');
      const letterUrl = schoolSlug
        ? `${siteUrl}/s/${schoolSlug}/admissions/letter/${encodeURIComponent(appNo)}`
        : siteUrl;
      return {
        fromName: schoolName,
        subject: `Congratulations! Admission Offer Letter — ${studentName} (${appNo})`,
        heading: 'Official Offer of Admission',
        html: `
          <p>Dear ${escapeHtml(parentName)},</p>
          <p>We are delighted to inform you that <strong>${escapeHtml(studentName)}</strong> has been offered admission into <strong>${escapeHtml(classApplying)}</strong> at <strong>${escapeHtml(schoolName)}</strong>.</p>
          <p>Click the button below to view, print, or save your official stamped Admission Offer Letter (PDF):</p>
        `,
        text: `Congratulations ${parentName}! ${studentName} has been offered admission into ${classApplying} at ${schoolName} (Ref: ${appNo}). View/Print Offer Letter: ${letterUrl}`,
        ctaLabel: 'View & Print Offer Letter',
        ctaUrl: letterUrl,
      };
    }
    case 'subscription_receipt': {
      const amount = String(payload.amount_formatted ?? '');
      const ref = String(payload.reference ?? '');
      const nextDate = String(payload.next_renewal_date ?? '');
      const pack = String(payload.ai_credit_pack ?? 'standard');
      return {
        fromName: 'Apexium School OS',
        subject: `Subscription Confirmed (${amount}) — ${schoolName}`,
        heading: 'Your Apexium Subscription Is Active!',
        html: `
          <p>Thank you! Your monthly subscription payment for <strong>${escapeHtml(schoolName)}</strong> has been confirmed.</p>
          <table width="100%" cellpadding="10" cellspacing="0" style="background:#ECFDF5;border:1px solid #6EE7B7;border-radius:10px;margin:16px 0;font-size:13px;">
            <tr><td><strong>Amount Paid:</strong></td><td style="font-weight:700;">${escapeHtml(amount)}</td></tr>
            <tr><td><strong>Reference:</strong></td><td style="font-family:monospace;">${escapeHtml(ref)}</td></tr>
            <tr><td><strong>AI Credit Pack:</strong></td><td style="text-transform:capitalize;">${escapeHtml(pack)}</td></tr>
            ${nextDate ? `<tr><td><strong>Next Auto-Renewal:</strong></td><td>${escapeHtml(nextDate)}</td></tr>` : ''}
          </table>
        `,
        text: `Subscription confirmed for ${schoolName}: ${amount} (Ref: ${ref}). Pack: ${pack}. Next renewal: ${nextDate}.`,
        ctaLabel: 'Open Staff Admin Dashboard',
        ctaUrl: `${siteUrl}/admin`,
      };
    }
    case 'subscription_paid_owner_alert': {
      const amount = String(payload.amount_formatted ?? '');
      const ref = String(payload.reference ?? '');
      const breakdown = String(payload.breakdown ?? '');
      return {
        fromName: 'Apexium Billing',
        subject: `💰 Payment Received: ${amount} from ${schoolName}`,
        heading: 'New School Subscription Payment Settled',
        html: `
          <p>A school has paid its monthly subscription directly into your Paystack account:</p>
          <ul style="padding-left:18px;">
            <li><strong>School:</strong> ${escapeHtml(schoolName)}</li>
            <li><strong>Amount:</strong> ${escapeHtml(amount)}</li>
            <li><strong>Reference:</strong> <code>${escapeHtml(ref)}</code></li>
            ${breakdown ? `<li><strong>Breakdown:</strong> ${escapeHtml(breakdown)}</li>` : ''}
          </ul>
        `,
        text: `New subscription payment: ${amount} from ${schoolName} (Ref: ${ref}). ${breakdown}`,
        ctaLabel: 'Open Super Admin',
        ctaUrl: `${siteUrl}/super-admin`,
      };
    }
    case 'trial_ending_reminder': {
      const daysLeft = String(payload.days_left ?? '7');
      const amount = String(payload.amount_formatted ?? '₦5,000');
      return {
        fromName: 'Apexium School OS',
        subject: `Your 90-Day Free Trial Ends in ${daysLeft} Day(s) — ${schoolName}`,
        heading: 'Keep Your School Portal Running Seamlessly',
        html: `
          <p>Your 3-month free trial of <strong>Apexium School OS</strong> for <strong>${escapeHtml(schoolName)}</strong> ends in <strong>${escapeHtml(daysLeft)} day(s)</strong>.</p>
          <p>Based on your current usage, your estimated monthly plan is <strong>${escapeHtml(amount)}/month</strong> (starting from ₦5,000/mo).</p>
          <p>Activate automatic monthly billing now so parents, teachers, and students experience zero interruption.</p>
        `,
        text: `Your 90-day free trial for ${schoolName} ends in ${daysLeft} day(s). Estimated plan: ${amount}/month. Activate at ${siteUrl}/admin`,
        ctaLabel: 'Activate Billing & Plan',
        ctaUrl: `${siteUrl}/admin`,
      };
    }
    case 'trial_expired_notice': {
      const amount = String(payload.amount_formatted ?? '₦5,000');
      return {
        fromName: 'Apexium School OS',
        subject: `Action Required: Free Trial Ended — ${schoolName}`,
        heading: 'Your 90-Day Free Trial Has Ended',
        html: `
          <p>Your 3-month free trial of <strong>Apexium School OS</strong> for <strong>${escapeHtml(schoolName)}</strong> has ended, and your Staff Admin Dashboard is currently paused on the Billing &amp; Plan screen.</p>
          <p>Based on your active students, staff, campuses, and AI pack, your monthly plan is <strong>${escapeHtml(amount)}/month</strong>.</p>
          <p>All your data is safe — pay via Paystack below to reactivate everything instantly.</p>
        `,
        text: `Your 90-day free trial for ${schoolName} has ended. Monthly plan: ${amount}/month. All data is safe — reactivate at ${siteUrl}/admin`,
        ctaLabel: 'Reactivate School Dashboard',
        ctaUrl: `${siteUrl}/admin`,
      };
    }
    case 'renewal_upcoming_reminder': {
      const daysLeft = String(payload.days_left ?? '7');
      const amount = String(payload.amount_formatted ?? '₦5,000');
      const renewDate = String(payload.renewal_date ?? '');
      return {
        fromName: 'Apexium Billing',
        subject: `Upcoming Auto-Renewal in ${daysLeft} Day(s) — ${schoolName}`,
        heading: 'Upcoming Monthly Subscription Renewal',
        html: `
          <p>This is a friendly heads-up that your monthly <strong>Apexium School OS</strong> subscription for <strong>${escapeHtml(schoolName)}</strong> is scheduled to renew in <strong>${escapeHtml(daysLeft)} day(s)</strong>${renewDate ? ` (${escapeHtml(renewDate)})` : ''}.</p>
          <p>Estimated renewal amount based on your current usage: <strong>${escapeHtml(amount)}</strong>.</p>
        `,
        text: `Upcoming renewal for ${schoolName} in ${daysLeft} day(s)${renewDate ? ` (${renewDate})` : ''}. Estimated amount: ${amount}. Review plan at ${siteUrl}/admin`,
        ctaLabel: 'Review Billing & Plan',
        ctaUrl: `${siteUrl}/admin`,
      };
    }
    case 'campus_tour_reminder': {
      const parentName = String(payload.parent_name ?? 'Parent/Guardian');
      const preferredDate = String(payload.preferred_date ?? '');
      const preferredTime = String(payload.preferred_time ?? '');
      const sectionInterest = String(payload.section_interest ?? '');
      const admissionsUrl = schoolSlug ? `${siteUrl}/s/${schoolSlug}/admissions` : siteUrl;
      return {
        fromName: schoolName,
        subject: `Reminder: Your Campus Tour (${preferredDate}) — ${schoolName}`,
        heading: 'Looking Forward to Your Visit!',
        html: `
          <p>Dear ${escapeHtml(parentName)},</p>
          <p>This is a friendly reminder of your upcoming campus tour at <strong>${escapeHtml(schoolName)}</strong>.</p>
          <table width="100%" cellpadding="10" cellspacing="0" style="background:#FFFBEB;border:1px solid #FCD34D;border-radius:10px;margin:16px 0;font-size:13px;">
            <tr><td><strong>Date:</strong></td><td>${escapeHtml(preferredDate)}</td></tr>
            <tr><td><strong>Time:</strong></td><td>${escapeHtml(preferredTime)}</td></tr>
            ${sectionInterest ? `<tr><td><strong>Section:</strong></td><td>${escapeHtml(sectionInterest)}</td></tr>` : ''}
          </table>
        `,
        text: `Reminder: Your campus tour at ${schoolName} is scheduled for ${preferredDate} at ${preferredTime}${sectionInterest ? ` (${sectionInterest})` : ''}.`,
        ctaLabel: 'View School Info',
        ctaUrl: admissionsUrl,
      };
    }
    case 'birthday_greeting': {
      const celebrantName = String(payload.celebrant_name ?? 'Valued Member');
      const roleLabel = String(payload.role_label ?? 'School Community Member');
      const schoolPortalUrl = schoolSlug ? `${siteUrl}/s/${schoolSlug}` : siteUrl;
      return {
        fromName: schoolName,
        subject: `Happy Birthday, ${celebrantName}! Warmest Wishes from ${schoolName}`,
        heading: `Happy Birthday, ${celebrantName}`,
        html: `
          <p>Dear ${escapeHtml(celebrantName)},</p>
          <p>On behalf of the Proprietress, Management, Faculty, and entire community of <strong>${escapeHtml(schoolName)}</strong>, we extend our warmest wishes to you on your birthday.</p>
          <div style="background:#F6F4EF;border-left:4px solid #9E2A4B;padding:16px 18px;margin:18px 0;font-family:Georgia,serif;font-size:15px;color:#132238;">
            May this new year bring you abundant good health, joy, wisdom, and continued success in every endeavour. Thank you for being a treasured ${escapeHtml(roleLabel.toLowerCase())} of our school family.
          </div>
          <p style="font-size:13px;color:#4F5A69;">With warmest regards,<br/><strong>${escapeHtml(schoolName)}</strong></p>
        `,
        text: `Happy Birthday, ${celebrantName}!\n\nOn behalf of everyone at ${schoolName}, we wish you abundant good health, joy, wisdom, and continued success in the year ahead. Thank you for being a treasured ${roleLabel.toLowerCase()} of our school family.\n\nVisit ${schoolPortalUrl}`,
        ctaLabel: `Visit ${schoolName}`,
        ctaUrl: schoolPortalUrl,
      };
    }
    case 'school_birthday_digest': {
      const celebrantsList = String(payload.celebrants_list ?? '').trim();
      const count = Number(payload.count ?? 0);
      const adminUrl = `${siteUrl}/admin`;
      return {
        fromName: schoolName,
        subject: `Today's Birthdays at ${schoolName} (${count})`,
        heading: `Birthday Celebrations Today (${count})`,
        html: `
          <p>Good morning from <strong>${escapeHtml(schoolName)}</strong>.</p>
          <p>We are celebrating <strong>${count}</strong> birthday${count === 1 ? '' : 's'} across our school community today:</p>
          <div style="background:#F6F4EF;border:1px solid #DDD7CC;padding:14px 16px;margin:16px 0;font-size:13px;white-space:pre-line;color:#132238;">${escapeHtml(celebrantsList)}</div>
          <p>Automated birthday wishes have been queued for celebrants with email addresses on file. Open your Staff Dashboard to view all upcoming birthdays or send personal wishes.</p>
        `,
        text: `Today's birthdays at ${schoolName} (${count}):\n${celebrantsList}\n\nOpen Staff Dashboard: ${adminUrl}`,
        ctaLabel: 'Open Birthday Dashboard',
        ctaUrl: adminUrl,
      };
    }
    default:
      return {
        fromName: schoolName,
        subject: `Notification — ${schoolName}`,
        heading: `Update from ${schoolName}`,
        html: `<p>You have a new update from <strong>${escapeHtml(schoolName)}</strong>.</p>`,
        text: `You have a new update from ${schoolName}.`,
      };
  }
}

export function getSuperAdminAlertEmail(): string {
  return SUPER_ADMIN_ALERT_EMAIL;
}

export function getPlatformInfoEmail(): string {
  return PLATFORM_INFO_EMAIL;
}

/**
 * Queue email/SMS notification in notifications_outbox.
 * For email notifications outside local preview mode, attempts immediate delivery via Resend
 * so parents, staff, and admins receive emails instantly from the verified domain.
 */
export async function enqueueNotification(input: EnqueueNotificationInput): Promise<void> {
  const admin = isLocalPreviewMode()
    ? createLocalPreviewClient(input.schoolId)
    : createSupabaseAdminClient();

  const { data: row, error } = await admin
    .from('notifications_outbox')
    .upsert(
      {
        school_id: input.schoolId,
        channel: input.channel,
        recipient: input.recipient,
        template: input.template,
        payload: input.payload,
        status: 'pending',
        idempotency_key: input.idempotencyKey,
      },
      { onConflict: 'idempotency_key', ignoreDuplicates: false }
    )
    .select('id')
    .maybeSingle();

  if (error) {
    logEvent('error', 'outbox_enqueue_failed', {
      schoolId: input.schoolId,
      code: error.code,
    });
    return;
  }

  const shouldSendNow =
    (input.sendNow ?? true) && input.channel === 'email' && !isLocalPreviewMode();

  if (!shouldSendNow) return;

  try {
    const rendered = renderTemplate(input.template, input.payload);
    await sendBrandedEmail({
      to: input.recipient,
      subject: rendered.subject,
      heading: rendered.heading,
      bodyHtml: rendered.html,
      bodyText: rendered.text,
      ctaLabel: rendered.ctaLabel,
      ctaUrl: rendered.ctaUrl,
      fromName: rendered.fromName,
    });

    if (row?.id) {
      await admin
        .from('notifications_outbox')
        .update({ status: 'sent', attempts: 1, last_error: null })
        .eq('id', row.id)
        .eq('school_id', input.schoolId);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message.slice(0, 300) : 'Instant send failed';
    logEvent('error', 'outbox_instant_send_failed', {
      schoolId: input.schoolId,
      code: input.template,
    });
    if (row?.id) {
      await admin
        .from('notifications_outbox')
        .update({
          status: 'failed',
          attempts: 1,
          next_attempt_at: new Date(Date.now() + 60_000).toISOString(),
          last_error: message,
        })
        .eq('id', row.id)
        .eq('school_id', input.schoolId);
    }
  }
}

async function sendSmsViaTermii(to: string, text: string): Promise<void> {
  const env = getServerEnv();
  if (!env.TERMII_API_KEY) {
    throw new Error('TERMII_API_KEY not configured');
  }
  const res = await fetch('https://api.ng.termii.com/api/sms/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      to: to.replace(/^\+/, ''),
      from: env.TERMII_SENDER_ID,
      sms: text.slice(0, 300),
      type: 'plain',
      channel: 'generic',
      api_key: env.TERMII_API_KEY,
    }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) {
    throw new Error(`Termii SMS error: HTTP ${res.status}`);
  }
}

/**
 * Process pending notifications_outbox rows in bounded batches with exponential backoff.
 */
export async function processOutboxBatch(limit = 25): Promise<{ sent: number; failed: number }> {
  const admin = createSupabaseAdminClient();
  const nowIso = new Date().toISOString();

  const { data: rows, error } = await admin
    .from('notifications_outbox')
    .select('id, school_id, channel, recipient, template, payload, attempts')
    .in('status', ['pending', 'failed'])
    .lte('next_attempt_at', nowIso)
    .order('created_at', { ascending: true })
    .limit(limit);

  if (error || !rows) return { sent: 0, failed: 0 };

  let sent = 0;
  let failed = 0;

  for (const row of rows) {
    try {
      if (row.channel === 'sms') {
        const dayStart = new Date();
        dayStart.setUTCHours(0, 0, 0, 0);
        const { count } = await admin
          .from('notifications_outbox')
          .select('id', { count: 'exact', head: true })
          .eq('school_id', row.school_id)
          .eq('channel', 'sms')
          .eq('status', 'sent')
          .gte('updated_at', dayStart.toISOString());

        if ((count ?? 0) >= DAILY_SMS_CAP_DEFAULT) {
          throw new Error('Daily per-school SMS cap reached');
        }
      }

      const rendered = renderTemplate(row.template, (row.payload as Record<string, unknown>) ?? {});
      if (row.channel === 'email') {
        await sendBrandedEmail({
          to: row.recipient,
          subject: rendered.subject,
          heading: rendered.heading,
          bodyHtml: rendered.html,
          bodyText: rendered.text,
          ctaLabel: rendered.ctaLabel,
          ctaUrl: rendered.ctaUrl,
          fromName: rendered.fromName,
        });
      } else {
        await sendSmsViaTermii(row.recipient, rendered.text);
      }

      await admin
        .from('notifications_outbox')
        .update({ status: 'sent', attempts: row.attempts + 1, last_error: null })
        .eq('id', row.id)
        .eq('school_id', row.school_id);
      sent += 1;
    } catch (err) {
      const nextAttempts = row.attempts + 1;
      const isDead = nextAttempts >= MAX_OUTBOX_ATTEMPTS;
      const backoffMs = Math.min(3600_000, 30_000 * 2 ** row.attempts);
      const nextAttemptAt = new Date(Date.now() + backoffMs).toISOString();

      await admin
        .from('notifications_outbox')
        .update({
          status: isDead ? 'dead_letter' : 'failed',
          attempts: nextAttempts,
          next_attempt_at: nextAttemptAt,
          last_error: err instanceof Error ? err.message.slice(0, 300) : 'Send failed',
        })
        .eq('id', row.id)
        .eq('school_id', row.school_id);
      failed += 1;
    }
  }

  return { sent, failed };
}
