import { z } from 'zod';

const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_ENV: z.enum(['local', 'staging', 'production']).default('local'),
  NEXT_PUBLIC_PLATFORM_DOMAIN: z.string().min(1).default('localhost:3000'),
  NEXT_PUBLIC_SITE_URL: z.string().url().default('http://localhost:3000'),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().default('https://placeholder.supabase.co'),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).default('placeholder-anon-key'),
  NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY: z.string().optional().default(''),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().optional().default(''),
});

const serverEnvSchema = publicEnvSchema.extend({
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(''),
  PAYSTACK_SECRET_KEY: z.string().optional().default(''),
  MONNIFY_API_KEY: z.string().optional().default(''),
  MONNIFY_SECRET_KEY: z.string().optional().default(''),
  MONNIFY_CONTRACT_CODE: z.string().optional().default(''),
  LEDGER_PROVIDER: z.enum(['supabase', 'external_rest']).default('supabase'),
  EXTERNAL_LEDGER_BASE_URL: z.string().optional().default(''),
  EXTERNAL_LEDGER_API_KEY: z.string().optional().default(''),
  EXTERNAL_LEDGER_API_SECRET: z.string().optional().default(''),
  GEMINI_API_KEY: z.string().optional().default(''),
  OPENAI_API_KEY: z.string().optional().default(''),
  TURNSTILE_SECRET_KEY: z.string().optional().default(''),
  UPSTASH_REDIS_REST_URL: z.string().optional().default(''),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional().default(''),
  RESEND_API_KEY: z.string().optional().default(''),
  EMAIL_FROM: z.string().optional().default('noreply@schoolplatform.ng'),
  TERMII_API_KEY: z.string().optional().default(''),
  TERMII_SENDER_ID: z.string().optional().default('SchoolAlert'),
  CRON_SECRET: z.string().optional().default(''),
  N8N_WEBHOOK_URL: z.string().optional().default(''),
  SENTRY_DSN: z.string().optional().default(''),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedPublicEnv: PublicEnv | null = null;
let cachedServerEnv: ServerEnv | null = null;

export function getPublicEnv(): PublicEnv {
  if (cachedPublicEnv) return cachedPublicEnv;
  cachedPublicEnv = publicEnvSchema.parse({
    NEXT_PUBLIC_APP_ENV: process.env.NEXT_PUBLIC_APP_ENV,
    NEXT_PUBLIC_PLATFORM_DOMAIN: process.env.NEXT_PUBLIC_PLATFORM_DOMAIN,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY: process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
  });
  return cachedPublicEnv;
}

export function getServerEnv(): ServerEnv {
  if (typeof window !== 'undefined') {
    throw new Error('getServerEnv() must never be called in client code');
  }
  if (cachedServerEnv) return cachedServerEnv;
  cachedServerEnv = serverEnvSchema.parse(process.env);
  return cachedServerEnv;
}

export function assertSupabaseConfigured(): { url: string; anonKey: string } {
  const env = getPublicEnv();
  if (
    env.NEXT_PUBLIC_SUPABASE_URL.includes('placeholder') ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY.includes('placeholder')
  ) {
    throw new Error('Supabase environment variables are not configured yet.');
  }
  return {
    url: env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  };
}
