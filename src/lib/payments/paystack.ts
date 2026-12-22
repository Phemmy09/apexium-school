import 'server-only';
import { getServerEnv } from '@/lib/env';
import { verifyPaystackSignatureWithSecret } from '@/lib/payments/signature';

const PAYSTACK_BASE = 'https://api.paystack.co';
const PAYSTACK_TIMEOUT_MS = 10_000;

export interface InitializePaystackInput {
  email: string;
  amountKobo: number;
  reference: string;
  callbackUrl: string;
  subaccount?: string;
  metadata: {
    school_id: string;
    payment_id: string;
    fee_item_id: string;
  };
}

export interface InitializePaystackResult {
  authorization_url: string;
  access_code: string;
  reference: string;
}

/**
 * Verify Paystack HMAC SHA-512 webhook signature against the raw request body.
 */
export function verifyPaystackSignature(
  rawBody: string,
  signatureHeader: string | null,
  secretOverride?: string
): boolean {
  const secret = secretOverride ?? getServerEnv().PAYSTACK_SECRET_KEY;
  return verifyPaystackSignatureWithSecret(rawBody, signatureHeader, secret);
}

export async function initializePaystackTransaction(
  input: InitializePaystackInput
): Promise<InitializePaystackResult> {
  const env = getServerEnv();
  if (!env.PAYSTACK_SECRET_KEY) {
    throw new Error('PAYSTACK_SECRET_KEY is not configured.');
  }

  const body: Record<string, unknown> = {
    email: input.email,
    amount: input.amountKobo,
    reference: input.reference,
    callback_url: input.callbackUrl,
    currency: 'NGN',
    metadata: input.metadata,
  };

  if (input.subaccount) {
    body.subaccount = input.subaccount;
  }

  const res = await fetch(`${PAYSTACK_BASE}/transaction/initialize`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(PAYSTACK_TIMEOUT_MS),
  });

  const json = (await res.json()) as {
    status: boolean;
    message?: string;
    data?: InitializePaystackResult;
  };

  if (!res.ok || !json.status || !json.data) {
    throw new Error(json.message || 'Failed to initialize Paystack payment.');
  }
  return json.data;
}

export interface PaystackVerifyData {
  status: string;
  reference: string;
  amount: number;
  channel?: string;
  paid_at?: string;
}

export async function verifyPaystackTransaction(reference: string): Promise<PaystackVerifyData> {
  const env = getServerEnv();
  if (!env.PAYSTACK_SECRET_KEY) {
    throw new Error('PAYSTACK_SECRET_KEY is not configured.');
  }

  const res = await fetch(`${PAYSTACK_BASE}/transaction/verify/${encodeURIComponent(reference)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
    },
    signal: AbortSignal.timeout(PAYSTACK_TIMEOUT_MS),
  });

  const json = (await res.json()) as {
    status: boolean;
    message?: string;
    data?: PaystackVerifyData;
  };

  if (!res.ok || !json.status || !json.data) {
    throw new Error(json.message || 'Paystack verification request failed.');
  }
  return json.data;
}
