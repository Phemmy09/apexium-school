import { getPublicEnv } from '@/lib/env';

export function getPublicAssetUrl(storagePath: string | null): string | null {
  if (!storagePath) return null;
  if (
    storagePath.startsWith('http://') ||
    storagePath.startsWith('https://') ||
    storagePath.startsWith('/preview-assets/')
  ) {
    return storagePath;
  }
  const env = getPublicEnv();
  const clean = storagePath.replace(/^\/+/, '');
  return `${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/school-public/${clean}`;
}
