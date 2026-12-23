import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getStaffContext } from '@/lib/auth/session';
import { getDbForSchool } from '@/lib/tenant/db';
import { getServerEnv } from '@/lib/env';
import { sanitizePlainText } from '@/lib/security/sanitize';

const dvaSchema = z.object({
  student_id: z.string().uuid(),
  manual_bank_name: z.string().trim().max(120).optional().default(''),
  manual_account_number: z.string().trim().max(30).optional().default(''),
  manual_account_name: z.string().trim().max(140).optional().default(''),
});

export async function POST(req: NextRequest) {
  const staff = await getStaffContext();
  if (!staff || !['owner', 'bursar'].includes(staff.role)) {
    return NextResponse.json(
      { ok: false, error: { code: 'FORBIDDEN', message: 'Owner or Bursar role required.' } },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: { code: 'INVALID_JSON', message: 'Invalid JSON.' } }, { status: 400 });
  }

  const parsed = dvaSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: { code: 'VALIDATION', message: 'Select a valid student.' } }, { status: 400 });
  }

  const { client, schoolId } = await getDbForSchool(staff.schoolId);
  const { data: student } = await client
    .from('students')
    .select('id, first_name, last_name, admission_number, guardian_email, guardian_phone')
    .eq('id', parsed.data.student_id)
    .eq('school_id', schoolId)
    .is('deleted_at', null)
    .maybeSingle();

  if (!student) {
    return NextResponse.json({ ok: false, error: { code: 'NOT_FOUND', message: 'Student not found.' } }, { status: 404 });
  }

  const studentName = `${String(student.first_name)} ${String(student.last_name)}`.trim();

  // Manual bank account assignment option
  if (parsed.data.manual_account_number && parsed.data.manual_bank_name) {
    const row = {
      school_id: schoolId,
      student_id: student.id,
      bank_name: sanitizePlainText(parsed.data.manual_bank_name, 120),
      account_number: sanitizePlainText(parsed.data.manual_account_number, 30),
      account_name: sanitizePlainText(
        parsed.data.manual_account_name || `${staff.schoolName} / ${studentName}`,
        140
      ),
      provider: 'manual',
      provider_customer_code: String(student.admission_number),
    };

    const { error } = await client
      .from('student_virtual_accounts')
      .upsert(row, { onConflict: 'school_id,student_id' });

    if (error) {
      return NextResponse.json({ ok: false, error: { code: 'DB_ERROR', message: error.message } }, { status: 500 });
    }
    return NextResponse.json({ ok: true, data: row }, { status: 201 });
  }

  // Paystack Dedicated Virtual Account provisioning
  const env = getServerEnv();
  if (!env.PAYSTACK_SECRET_KEY) {
    return NextResponse.json(
      { ok: false, error: { code: 'NO_PAYSTACK', message: 'Paystack secret key is not configured.' } },
      { status: 400 }
    );
  }

  const email =
    String(student.guardian_email ?? '').trim().toLowerCase() ||
    `${String(student.admission_number).toLowerCase().replace(/[^a-z0-9]/g, '')}@students.apexium.com.ng`;

  const custRes = await fetch('https://api.paystack.co/customer', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email,
      first_name: String(student.first_name),
      last_name: String(student.last_name),
      phone: String(student.guardian_phone ?? ''),
      metadata: {
        school_id: schoolId,
        student_id: student.id,
        admission_number: student.admission_number,
      },
    }),
  });
  const custJson = (await custRes.json()) as {
    status: boolean;
    message?: string;
    data?: { customer_code?: string };
  };
  if (!custRes.ok || !custJson.status || !custJson.data?.customer_code) {
    return NextResponse.json(
      { ok: false, error: { code: 'PAYSTACK_CUSTOMER_ERR', message: custJson.message || 'Could not create Paystack customer.' } },
      { status: 502 }
    );
  }

  const dvaRes = await fetch('https://api.paystack.co/dedicated_account', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      customer: custJson.data.customer_code,
      preferred_bank: 'wema-bank',
    }),
  });
  const dvaJson = (await dvaRes.json()) as {
    status: boolean;
    message?: string;
    data?: { account_number?: string; account_name?: string; bank?: { name?: string } };
  };

  if (!dvaRes.ok || !dvaJson.status || !dvaJson.data?.account_number) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: 'PAYSTACK_DVA_ERR',
          message: `${dvaJson.message || 'Dedicated Virtual Accounts may need to be activated on your Paystack dashboard.'} You can also assign a manual transfer account directly below.`,
        },
      },
      { status: 502 }
    );
  }

  const saved = {
    school_id: schoolId,
    student_id: student.id,
    bank_name: String(dvaJson.data.bank?.name ?? 'Wema Bank'),
    account_number: String(dvaJson.data.account_number),
    account_name: String(dvaJson.data.account_name ?? studentName),
    provider: 'paystack_dva',
    provider_customer_code: custJson.data.customer_code,
  };

  const { error } = await client
    .from('student_virtual_accounts')
    .upsert(saved, { onConflict: 'school_id,student_id' });

  if (error) {
    return NextResponse.json({ ok: false, error: { code: 'DB_ERROR', message: error.message } }, { status: 500 });
  }

  return NextResponse.json({ ok: true, data: saved }, { status: 201 });
}
