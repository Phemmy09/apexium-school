import crypto from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { verifyPaystackSignature } from '@/lib/payments/paystack';

describe('Paystack webhook HMAC SHA-512 verification', () => {
  it('accepts a valid HMAC SHA-512 signature and rejects tampered bodies', () => {
    const secret = 'sk_test_mock_secret_key_for_unit_test';
    const rawBody = JSON.stringify({
      event: 'charge.success',
      data: { id: 12345, reference: 'PAY-GOLDEN-1', amount: 5500000 },
    });

    const validSig = crypto.createHmac('sha512', secret).update(rawBody, 'utf8').digest('hex');

    expect(verifyPaystackSignature(rawBody, validSig, secret)).toBe(true);
    expect(verifyPaystackSignature(rawBody + ' ', validSig, secret)).toBe(false);
    expect(verifyPaystackSignature(rawBody, 'invalid_hex_sig', secret)).toBe(false);
    expect(verifyPaystackSignature(rawBody, null, secret)).toBe(false);
  });
});
