/**
 * Strip HTML tags and normalize whitespace for plain-text and rich-text safe rendering.
 * Never inject raw unsanitized HTML into components.
 */
export function sanitizePlainText(input: string, maxLength = 4000): string {
  return input
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .slice(0, maxLength);
}

export function isSafeHttpUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export type AllowedUploadMime = 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';

const ALLOWED_SIGNATURES: Array<{ mime: 'image/jpeg' | 'image/png' | 'application/pdf'; bytes: number[] }> = [
  { mime: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
  { mime: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47] },
  { mime: 'application/pdf', bytes: [0x25, 0x50, 0x44, 0x46] },
];

const WEBP_RIFF_HEADER = [0x52, 0x49, 0x46, 0x46]; // "RIFF"
const WEBP_FORMAT_TAG = [0x57, 0x45, 0x42, 0x50]; // "WEBP"

/**
 * Inspect file magic bytes to validate actual content type beyond extension/MIME header.
 */
export function detectAllowedFileSignature(buffer: Uint8Array): AllowedUploadMime | null {
  for (const sig of ALLOWED_SIGNATURES) {
    if (buffer.length >= sig.bytes.length && sig.bytes.every((b, idx) => buffer[idx] === b)) {
      return sig.mime;
    }
  }
  if (
    buffer.length >= 12 &&
    WEBP_RIFF_HEADER.every((b, idx) => buffer[idx] === b) &&
    WEBP_FORMAT_TAG.every((b, idx) => buffer[idx + 8] === b)
  ) {
    return 'image/webp';
  }
  return null;
}

export function extensionForMime(mime: AllowedUploadMime): string {
  switch (mime) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'application/pdf':
      return 'pdf';
  }
}
