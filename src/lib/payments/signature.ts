import crypto from 'node:crypto';

/**
 * Verify Paystack HMAC SHA-512 webhook signature against the raw request body.
 */
export function verifyPaystackSignatureWithSecret(
  rawBody: string,
  signatureHeader: string | null,
  secret: string
): boolean {
  if (!secret || !signatureHeader) return false;

  const expected = crypto.createHmac('sha512', secret).update(rawBody, 'utf8').digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(signatureHeader.trim(), 'utf8');
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}
