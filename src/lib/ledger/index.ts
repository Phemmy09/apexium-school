import 'server-only';
import { getServerEnv } from '@/lib/env';
import type { LedgerService } from '@/lib/ledger/types';
import { LocalSupabaseLedgerService } from '@/lib/ledger/local-supabase-ledger';
import { ExternalRestLedgerService } from '@/lib/ledger/external-rest-ledger';

const localLedger = new LocalSupabaseLedgerService();
const externalRestLedger = new ExternalRestLedgerService();

/**
 * Factory selecting built-in Supabase ledger (default) or optional external REST adapter.
 */
export function getLedgerService(): LedgerService {
  const provider = getServerEnv().LEDGER_PROVIDER;
  if (provider === 'external_rest') {
    return externalRestLedger;
  }
  return localLedger;
}
