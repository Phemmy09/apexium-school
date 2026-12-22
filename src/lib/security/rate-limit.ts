import 'server-only';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { getServerEnv } from '@/lib/env';

const memoryWindow = new Map<string, { count: number; resetAt: number }>();

let upstashLimiter: Ratelimit | null = null;

function getUpstashLimiter(): Ratelimit | null {
  if (upstashLimiter) return upstashLimiter;
  const env = getServerEnv();
  if (!env.UPSTASH_REDIS_REST_URL || !env.UPSTASH_REDIS_REST_TOKEN) {
    return null;
  }
  const redis = new Redis({
    url: env.UPSTASH_REDIS_REST_URL,
    token: env.UPSTASH_REDIS_REST_TOKEN,
  });
  upstashLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(12, '1 m'),
    analytics: false,
    prefix: 'school-platform',
  });
  return upstashLimiter;
}

/**
 * Per-school, per-action, per-IP rate limiter (CLAUDE.md Section 15).
 */
export async function checkRateLimit(params: {
  schoolId: string;
  action: string;
  ip: string;
  limit?: number;
  windowMs?: number;
}): Promise<{ allowed: boolean; remaining: number }> {
  const key = `${params.schoolId}:${params.action}:${params.ip}`;
  const limiter = getUpstashLimiter();

  if (limiter) {
    const result = await limiter.limit(key);
    return { allowed: result.success, remaining: result.remaining };
  }

  // Local fallback sliding window
  const limit = params.limit ?? 12;
  const windowMs = params.windowMs ?? 60_000;
  const now = Date.now();
  const entry = memoryWindow.get(key);

  if (!entry || entry.resetAt <= now) {
    memoryWindow.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1 };
  }

  if (entry.count >= limit) {
    return { allowed: false, remaining: 0 };
  }

  entry.count += 1;
  return { allowed: true, remaining: limit - entry.count };
}
