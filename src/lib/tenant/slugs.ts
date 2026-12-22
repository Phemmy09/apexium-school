export const RESERVED_SLUGS = new Set([
  'www',
  'app',
  'admin',
  'api',
  'super-admin',
  'static',
  'cdn',
  'mail',
  'staging',
  'dev',
  'test',
  'support',
  'status',
]);

export function extractSubdomainSlug(hostname: string, platformDomain: string): string | null {
  const cleanHost = hostname.split(':')[0]?.toLowerCase() ?? '';
  const cleanPlatform = platformDomain.split(':')[0]?.toLowerCase() ?? '';

  if (!cleanHost || !cleanPlatform || cleanHost === cleanPlatform) {
    return null;
  }

  if (cleanHost.endsWith(`.${cleanPlatform}`)) {
    const candidate = cleanHost.slice(0, -(cleanPlatform.length + 1));
    if (!candidate || candidate.includes('.') || RESERVED_SLUGS.has(candidate)) {
      return null;
    }
    return candidate;
  }

  return null;
}
