/**
 * Structured JSON logger. Never logs personal data (names, emails, phones, addresses, doc URLs).
 */
export function logEvent(
  level: 'info' | 'warn' | 'error',
  event: string,
  meta: {
    requestId?: string;
    schoolId?: string;
    route?: string;
    durationMs?: number;
    targetId?: string;
    code?: string;
  }
): void {
  const payload = {
    ts: new Date().toISOString(),
    level,
    event,
    ...meta,
  };
  if (level === 'error') {
    console.error(JSON.stringify(payload));
  } else {
    console.log(JSON.stringify(payload));
  }
}
