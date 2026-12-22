import 'server-only';
import { getServerEnv } from '@/lib/env';
import type { ActionResult } from '@/types/database';
import type { LedgerService } from '@/lib/ledger/types';

/**
 * Optional external accounting REST API adapter (token auth via EXTERNAL_LEDGER_API_KEY/SECRET).
 * Activated when LEDGER_PROVIDER=external_rest in environment configuration.
 */
export class ExternalRestLedgerService implements LedgerService {
  private getHeaders() {
    const env = getServerEnv();
    if (!env.EXTERNAL_LEDGER_BASE_URL || !env.EXTERNAL_LEDGER_API_KEY || !env.EXTERNAL_LEDGER_API_SECRET) {
      throw new Error(
        'External ledger credentials (EXTERNAL_LEDGER_BASE_URL, EXTERNAL_LEDGER_API_KEY, EXTERNAL_LEDGER_API_SECRET) are not configured.'
      );
    }
    return {
      baseUrl: env.EXTERNAL_LEDGER_BASE_URL.replace(/\/+$/, ''),
      headers: {
        Authorization: `token ${env.EXTERNAL_LEDGER_API_KEY}:${env.EXTERNAL_LEDGER_API_SECRET}`,
        'Content-Type': 'application/json',
      },
    };
  }

  private notConfigured<T>(): ActionResult<T> {
    this.getHeaders();
    return {
      ok: false,
      error: {
        code: 'EXTERNAL_LEDGER_NOT_IMPLEMENTED',
        message: 'Switch LEDGER_PROVIDER=supabase to use the built-in ledger, or map your REST endpoints here.',
      },
    };
  }

  async getSummary() { return this.notConfigured<never>(); }
  async listSessionsAndTerms() { return this.notConfigured<never>(); }
  async listFeeStructures() { return this.notConfigured<never>(); }
  async createFeeStructure() { return this.notConfigured<never>(); }
  async listInvoices() { return this.notConfigured<never>(); }
  async generateInvoicesForTerm() { return this.notConfigured<never>(); }
  async recordOfflineOrCashPayment() { return this.notConfigured<never>(); }
  async recordExpense() { return this.notConfigured<never>(); }
  async listExpenses() { return this.notConfigured<never>(); }
  async listRequisitions() { return this.notConfigured<never>(); }
  async createRequisition() { return this.notConfigured<never>(); }
  async reviewRequisition() { return this.notConfigured<never>(); }
  async listInventory() { return this.notConfigured<never>(); }
  async upsertInventoryItem() { return this.notConfigured<never>(); }
  async getPrintableReceipt() { return this.notConfigured<never>(); }
}
