import { NextResponse, type NextRequest } from 'next/server';
import { GET as runDailyAutomation } from '@/app/api/cron/daily-automation/route';

export const dynamic = 'force-dynamic';

/**
 * Legacy alias forwarding to the unified daily automation cron handler.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  return runDailyAutomation(req);
}
