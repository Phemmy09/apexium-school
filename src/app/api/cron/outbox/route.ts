import { NextResponse, type NextRequest } from 'next/server';
import { getServerEnv } from '@/lib/env';
import { processOutboxBatch } from '@/lib/notifications/outbox';

export async function POST(req: NextRequest) {
  const cronSecret = getServerEnv().CRON_SECRET;
  const headerSecret = req.headers.get('x-cron-secret') || req.headers.get('authorization')?.replace('Bearer ', '');

  if (!cronSecret || headerSecret !== cronSecret) {
    return NextResponse.json(
      { ok: false, error: { code: 'UNAUTHORIZED', message: 'Invalid cron secret.' } },
      { status: 401 }
    );
  }

  const result = await processOutboxBatch(25);
  return NextResponse.json({ ok: true, data: result });
}
