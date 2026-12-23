import 'server-only';
import crypto from 'node:crypto';
import { getDbForSchool } from '@/lib/tenant/db';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isLocalPreviewMode } from '@/lib/tenant/local-preview';
import { getPublicAssetUrl } from '@/lib/tenant/resolve';
import { sanitizePlainText } from '@/lib/security/sanitize';
import { writeAuditLog } from '@/lib/security/audit';
import type { ActionResult, SyncStatus } from '@/types/database';
import type {
  AcademicSessionRow,
  BursarySummaryMetrics,
  ExpenseRow,
  FeeStructureRow,
  InventoryItemRow,
  InvoiceRow,
  LedgerService,
  PrintableReceiptData,
  RecordCashPaymentInput,
  RecordExpenseInput,
  RequisitionRow,
  TermRow,
} from '@/lib/ledger/types';

/**
 * Built-in single-deployment LedgerService backed by Supabase Postgres (or Local Preview Store).
 * Every query is strictly scoped by school_id via getDbForSchool(schoolId).
 */
export class LocalSupabaseLedgerService implements LedgerService {
  async getSummary(schoolId: string, termId?: string): Promise<ActionResult<BursarySummaryMetrics>> {
    const { client } = await getDbForSchool(schoolId);
    let invQuery = client
      .from('invoices')
      .select('total_amount_kobo, discount_kobo, amount_paid_kobo, status')
      .eq('school_id', schoolId)
      .is('deleted_at', null);

    if (termId) {
      invQuery = invQuery.eq('term_id', termId);
    }

    const [invRes, expRes, stockRes] = await Promise.all([
      invQuery.limit(500),
      client
        .from('expenses')
        .select('amount_kobo')
        .eq('school_id', schoolId)
        .is('deleted_at', null)
        .limit(500),
      client
        .from('inventory_items')
        .select('quantity_on_hand, reorder_level')
        .eq('school_id', schoolId)
        .is('deleted_at', null)
        .limit(200),
    ]);

    const invoices = (invRes.data ?? []) as Array<{
      total_amount_kobo: number;
      discount_kobo: number;
      amount_paid_kobo: number;
      status: string;
    }>;

    let expected = 0;
    let collected = 0;
    let openCount = 0;

    for (const inv of invoices) {
      if (inv.status === 'void') continue;
      const net = Math.max(Number(inv.total_amount_kobo) - Number(inv.discount_kobo ?? 0), 0);
      const paid = Number(inv.amount_paid_kobo ?? 0);
      expected += net;
      collected += paid;
      if (inv.status !== 'paid') openCount += 1;
    }

    const expenses = ((expRes.data ?? []) as Array<{ amount_kobo: number }>).reduce(
      (sum, e) => sum + Number(e.amount_kobo ?? 0),
      0
    );

    const lowStockCount = ((stockRes.data ?? []) as Array<{ quantity_on_hand: number; reorder_level: number }>).filter(
      (s) => Number(s.quantity_on_hand) <= Number(s.reorder_level)
    ).length;

    return {
      ok: true,
      data: {
        expected_kobo: expected,
        collected_kobo: collected,
        outstanding_kobo: Math.max(expected - collected, 0),
        expenses_kobo: expenses,
        net_balance_kobo: collected - expenses,
        open_invoices_count: openCount,
        low_stock_count: lowStockCount,
      },
    };
  }

  async listSessionsAndTerms(
    schoolId: string
  ): Promise<ActionResult<{ sessions: AcademicSessionRow[]; terms: TermRow[] }>> {
    const { client } = await getDbForSchool(schoolId);
    const [sessRes, termRes] = await Promise.all([
      client
        .from('academic_sessions')
        .select('id, school_id, name, starts_on, ends_on, is_current')
        .eq('school_id', schoolId)
        .is('deleted_at', null)
        .order('starts_on', { ascending: false })
        .limit(20),
      client
        .from('terms')
        .select('id, school_id, session_id, name, starts_on, ends_on, next_term_begins_on, is_current')
        .eq('school_id', schoolId)
        .is('deleted_at', null)
        .order('starts_on', { ascending: true })
        .limit(40),
    ]);

    return {
      ok: true,
      data: {
        sessions: (sessRes.data ?? []) as AcademicSessionRow[],
        terms: (termRes.data ?? []) as TermRow[],
      },
    };
  }

  async listFeeStructures(schoolId: string, termId?: string): Promise<ActionResult<FeeStructureRow[]>> {
    const { client } = await getDbForSchool(schoolId);
    let q = client
      .from('fee_structures')
      .select('id, school_id, term_id, section, class_name, title, tuition_kobo, levy_kobo, total_kobo, line_items, is_active')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .order('class_name', { ascending: true })
      .limit(100);

    if (termId) q = q.eq('term_id', termId);
    const { data, error } = await q;
    if (error) return { ok: false, error: { code: 'DB_ERROR', message: 'Failed to load fee structures.' } };
    return { ok: true, data: (data ?? []) as FeeStructureRow[] };
  }

  async createFeeStructure(
    schoolId: string,
    actorUserId: string | null,
    input: {
      term_id: string;
      section: string;
      class_name: string;
      title: string;
      tuition_kobo: number;
      levy_kobo: number;
    }
  ): Promise<ActionResult<{ id: string }>> {
    const { client } = await getDbForSchool(schoolId);
    const tuition = Math.max(0, Math.trunc(input.tuition_kobo));
    const levy = Math.max(0, Math.trunc(input.levy_kobo));

    const { data, error } = await client
      .from('fee_structures')
      .upsert(
        {
          school_id: schoolId,
          term_id: input.term_id,
          section: sanitizePlainText(input.section, 100),
          class_name: sanitizePlainText(input.class_name, 60),
          title: sanitizePlainText(input.title, 140),
          tuition_kobo: tuition,
          levy_kobo: levy,
          line_items: [
            { label: 'Tuition Fee', amount_kobo: tuition },
            { label: 'Development Levy', amount_kobo: levy },
          ],
          is_active: true,
        },
        { onConflict: 'school_id,term_id,class_name,title' }
      )
      .select('id')
      .single();

    if (error || !data) {
      return { ok: false, error: { code: 'DB_ERROR', message: 'Could not save fee structure.' } };
    }

    await writeAuditLog({
      schoolId,
      actorUserId,
      action: 'bursary.fee_structure_saved',
      targetTable: 'fee_structures',
      targetId: String(data.id),
    });

    return { ok: true, data: { id: String(data.id) } };
  }

  async listInvoices(schoolId: string, termId?: string): Promise<ActionResult<InvoiceRow[]>> {
    const { client } = await getDbForSchool(schoolId);
    let invQuery = client
      .from('invoices')
      .select('id, school_id, student_id, term_id, fee_structure_id, invoice_number, total_amount_kobo, discount_kobo, amount_paid_kobo, balance_kobo, status, due_date, issued_at')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .order('issued_at', { ascending: false })
      .limit(100);

    if (termId) invQuery = invQuery.eq('term_id', termId);

    const [invRes, stuRes] = await Promise.all([
      invQuery,
      client
        .from('students')
        .select('id, first_name, last_name, admission_number, class_name')
        .eq('school_id', schoolId)
        .is('deleted_at', null)
        .limit(500),
    ]);

    const stuMap = new Map<string, { name: string; adm: string; cls: string }>();
    for (const s of (stuRes.data ?? []) as Array<{
      id: string;
      first_name: string;
      last_name: string;
      admission_number: string;
      class_name: string;
    }>) {
      stuMap.set(s.id, {
        name: `${s.first_name} ${s.last_name}`,
        adm: s.admission_number,
        cls: s.class_name,
      });
    }

    const enriched = ((invRes.data ?? []) as InvoiceRow[]).map((inv) => {
      const stu = stuMap.get(inv.student_id);
      const net = Math.max(Number(inv.total_amount_kobo) - Number(inv.discount_kobo ?? 0), 0);
      return {
        ...inv,
        balance_kobo: inv.balance_kobo ?? Math.max(net - Number(inv.amount_paid_kobo ?? 0), 0),
        student_name: stu?.name ?? 'Student',
        admission_number: stu?.adm ?? '',
        class_name: stu?.cls ?? '',
      };
    });

    return { ok: true, data: enriched };
  }

  async generateInvoicesForTerm(
    schoolId: string,
    actorUserId: string | null,
    termId: string
  ): Promise<ActionResult<{ createdCount: number }>> {
    const { client } = await getDbForSchool(schoolId);
    const [studentsRes, structuresRes, existingRes] = await Promise.all([
      client
        .from('students')
        .select('id, class_name')
        .eq('school_id', schoolId)
        .eq('status', 'active')
        .is('deleted_at', null)
        .limit(500),
      client
        .from('fee_structures')
        .select('id, class_name, tuition_kobo, levy_kobo')
        .eq('school_id', schoolId)
        .eq('term_id', termId)
        .eq('is_active', true)
        .is('deleted_at', null)
        .limit(100),
      client
        .from('invoices')
        .select('student_id')
        .eq('school_id', schoolId)
        .eq('term_id', termId)
        .is('deleted_at', null)
        .limit(500),
    ]);

    const existingStudents = new Set(
      ((existingRes.data ?? []) as Array<{ student_id: string }>).map((r) => r.student_id)
    );
    const structureByClass = new Map<string, { id: string; total: number }>();
    for (const f of (structuresRes.data ?? []) as Array<{
      id: string;
      class_name: string;
      tuition_kobo: number;
      levy_kobo: number;
    }>) {
      structureByClass.set(f.class_name, {
        id: f.id,
        total: Number(f.tuition_kobo) + Number(f.levy_kobo),
      });
    }

    const toInsert: Array<Record<string, unknown>> = [];
    for (const stu of (studentsRes.data ?? []) as Array<{ id: string; class_name: string }>) {
      if (existingStudents.has(stu.id)) continue;
      const fs = structureByClass.get(stu.class_name);
      if (!fs || fs.total <= 0) continue;
      toInsert.push({
        school_id: schoolId,
        student_id: stu.id,
        term_id: termId,
        fee_structure_id: fs.id,
        invoice_number: `INV-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        total_amount_kobo: fs.total,
        discount_kobo: 0,
        amount_paid_kobo: 0,
        status: 'issued',
        issued_at: new Date().toISOString(),
      });
    }

    if (toInsert.length > 0) {
      const { error } = await client.from('invoices').insert(toInsert);
      if (error) {
        return { ok: false, error: { code: 'DB_ERROR', message: 'Failed generating term invoices.' } };
      }
      await writeAuditLog({
        schoolId,
        actorUserId,
        action: 'bursary.invoices_generated',
        targetTable: 'invoices',
        targetId: termId,
        metadata: { count: toInsert.length },
      });
    }

    return { ok: true, data: { createdCount: toInsert.length } };
  }

  async recordOfflineOrCashPayment(
    schoolId: string,
    actorUserId: string | null,
    input: RecordCashPaymentInput
  ): Promise<ActionResult<{ paymentId: string; receiptNumber: string; syncStatus: SyncStatus }>> {
    const { client } = await getDbForSchool(schoolId);

    // 1. Idempotency check on client_uuid
    if (input.client_uuid) {
      const { data: existing } = await client
        .from('payments')
        .select('id, receipt_number, sync_status')
        .eq('school_id', schoolId)
        .eq('client_uuid', input.client_uuid)
        .maybeSingle();

      if (existing) {
        return {
          ok: true,
          data: {
            paymentId: String(existing.id),
            receiptNumber: String(existing.receipt_number ?? ''),
            syncStatus: (existing.sync_status as SyncStatus) ?? 'synced',
          },
        };
      }
    }

    // 2. Verify invoice belongs to this school and check for conflict
    const { data: invoice } = await client
      .from('invoices')
      .select('id, student_id, total_amount_kobo, discount_kobo, amount_paid_kobo, status')
      .eq('id', input.invoice_id)
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .maybeSingle();

    if (!invoice || invoice.status === 'void') {
      return { ok: false, error: { code: 'INVOICE_NOT_FOUND', message: 'Invoice not found or voided.' } };
    }

    const netDue = Math.max(
      Number(invoice.total_amount_kobo) - Number(invoice.discount_kobo ?? 0),
      0
    );
    const remaining = Math.max(netDue - Number(invoice.amount_paid_kobo ?? 0), 0);

    if (remaining === 0) {
      return {
        ok: false,
        error: {
          code: 'CONFLICT_ALREADY_PAID',
          message: 'Invoice was already settled while offline.',
        },
      };
    }

    const { data: stu } = await client
      .from('students')
      .select('first_name, last_name, class_name, guardian_email')
      .eq('id', invoice.student_id)
      .eq('school_id', schoolId)
      .maybeSingle();

    const amountKobo = Math.trunc(input.amount_kobo);
    if (amountKobo <= 0) {
      return { ok: false, error: { code: 'INVALID_AMOUNT', message: 'Payment amount must be positive.' } };
    }

    const reference = `CASH-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const receiptNumber = `RCP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    let { data: feeItem } = await client
      .from('fee_items')
      .select('id')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (!feeItem) {
      const { data: createdFeeItem, error: feeErr } = await client
        .from('fee_items')
        .insert({
          school_id: schoolId,
          section: 'General',
          class_group: 'All Classes',
          title: 'General School Fees',
          amount_kobo: 0,
          levy_kobo: 0,
          is_active: true,
          sort_order: 1,
        })
        .select('id')
        .single();
      if (feeErr || !createdFeeItem) {
        return { ok: false, error: { code: 'DB_ERROR', message: 'Could not resolve school fee item for payment.' } };
      }
      feeItem = createdFeeItem;
    }

    const { data: inserted, error } = await client
      .from('payments')
      .insert({
        school_id: schoolId,
        fee_item_id: feeItem.id,
        invoice_id: invoice.id,
        student_id: invoice.student_id,
        reference,
        receipt_number: receiptNumber,
        payer_name: sanitizePlainText(input.payer_name, 120),
        payer_email: sanitizePlainText(input.payer_email || (stu?.guardian_email as string) || 'bursary@school.local', 160),
        payer_phone: input.payer_phone,
        student_name: stu ? `${stu.first_name} ${stu.last_name}` : 'Student',
        student_class: (stu?.class_name as string) || 'Class',
        expected_amount_kobo: amountKobo,
        paid_amount_kobo: amountKobo,
        payment_method: input.payment_method ?? 'cash',
        channel: input.payment_method ?? 'cash',
        status: 'paid',
        client_uuid: input.client_uuid ?? null,
        sync_status: 'synced',
        recorded_by: actorUserId,
        paid_at: new Date().toISOString(),
      })
      .select('id, receipt_number')
      .single();

    if (error || !inserted) {
      return { ok: false, error: { code: 'DB_ERROR', message: 'Could not record cash payment.' } };
    }

    await client.rpc('apply_payment_to_invoice', {
      p_school_id: schoolId,
      p_payment_id: inserted.id,
    });

    await writeAuditLog({
      schoolId,
      actorUserId,
      action: 'bursary.cash_payment_recorded',
      targetTable: 'payments',
      targetId: String(inserted.id),
    });

    return {
      ok: true,
      data: {
        paymentId: String(inserted.id),
        receiptNumber: String(inserted.receipt_number ?? receiptNumber),
        syncStatus: 'synced',
      },
    };
  }

  async recordExpense(
    schoolId: string,
    actorUserId: string | null,
    input: RecordExpenseInput
  ): Promise<ActionResult<{ expenseId: string; syncStatus: SyncStatus }>> {
    const { client } = await getDbForSchool(schoolId);

    if (input.client_uuid) {
      const { data: existing } = await client
        .from('expenses')
        .select('id, sync_status')
        .eq('school_id', schoolId)
        .eq('client_uuid', input.client_uuid)
        .maybeSingle();

      if (existing) {
        return {
          ok: true,
          data: {
            expenseId: String(existing.id),
            syncStatus: (existing.sync_status as SyncStatus) ?? 'synced',
          },
        };
      }
    }

    const { data, error } = await client
      .from('expenses')
      .insert({
        school_id: schoolId,
        term_id: input.term_id ?? null,
        category: input.category,
        vendor_name: sanitizePlainText(input.vendor_name, 140),
        description: sanitizePlainText(input.description, 500),
        amount_kobo: Math.trunc(input.amount_kobo),
        payment_method: input.payment_method,
        expense_date: input.expense_date,
        client_uuid: input.client_uuid ?? null,
        sync_status: 'synced',
        recorded_by: actorUserId,
      })
      .select('id')
      .single();

    if (error || !data) {
      return { ok: false, error: { code: 'DB_ERROR', message: 'Could not record expense.' } };
    }

    await writeAuditLog({
      schoolId,
      actorUserId,
      action: 'bursary.expense_recorded',
      targetTable: 'expenses',
      targetId: String(data.id),
    });

    return { ok: true, data: { expenseId: String(data.id), syncStatus: 'synced' } };
  }

  async listExpenses(schoolId: string): Promise<ActionResult<ExpenseRow[]>> {
    const { client } = await getDbForSchool(schoolId);
    const { data, error } = await client
      .from('expenses')
      .select('id, school_id, term_id, category, vendor_name, description, amount_kobo, payment_method, expense_date, client_uuid, sync_status, created_at')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .order('expense_date', { ascending: false })
      .limit(100);

    if (error) return { ok: false, error: { code: 'DB_ERROR', message: 'Failed to load expenses.' } };
    return { ok: true, data: (data ?? []) as ExpenseRow[] };
  }

  async listRequisitions(schoolId: string): Promise<ActionResult<RequisitionRow[]>> {
    const { client } = await getDbForSchool(schoolId);
    const { data, error } = await client
      .from('requisitions')
      .select('id, school_id, term_id, requisition_number, department, purpose, items, total_amount_kobo, status, created_at')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) return { ok: false, error: { code: 'DB_ERROR', message: 'Failed to load requisitions.' } };
    return { ok: true, data: (data ?? []) as RequisitionRow[] };
  }

  async createRequisition(
    schoolId: string,
    actorUserId: string | null,
    input: {
      department: string;
      purpose: string;
      total_amount_kobo: number;
      items?: Array<{ name: string; qty: number; unit_cost_kobo: number }>;
    }
  ): Promise<ActionResult<{ id: string }>> {
    const { client } = await getDbForSchool(schoolId);
    const reqNum = `REQ-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const { data, error } = await client
      .from('requisitions')
      .insert({
        school_id: schoolId,
        requisition_number: reqNum,
        requested_by: actorUserId,
        department: sanitizePlainText(input.department, 80),
        purpose: sanitizePlainText(input.purpose, 500),
        items: input.items ?? [],
        total_amount_kobo: Math.trunc(input.total_amount_kobo),
        status: 'submitted',
      })
      .select('id')
      .single();

    if (error || !data) return { ok: false, error: { code: 'DB_ERROR', message: 'Could not submit requisition.' } };
    return { ok: true, data: { id: String(data.id) } };
  }

  async reviewRequisition(
    schoolId: string,
    actorUserId: string | null,
    requisitionId: string,
    decision: 'approved' | 'rejected' | 'disbursed'
  ): Promise<ActionResult<{ status: string }>> {
    const { client } = await getDbForSchool(schoolId);
    const { data: reqRow } = await client
      .from('requisitions')
      .select('id, department, purpose, total_amount_kobo, status')
      .eq('id', requisitionId)
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .maybeSingle();

    if (!reqRow) return { ok: false, error: { code: 'NOT_FOUND', message: 'Requisition not found.' } };

    let expenseId: string | null = null;
    if (decision === 'disbursed' && reqRow.status !== 'disbursed') {
      const expRes = await this.recordExpense(schoolId, actorUserId, {
        category: 'Other',
        vendor_name: String(reqRow.department),
        description: `Requisition disbursed: ${String(reqRow.purpose)}`,
        amount_kobo: Number(reqRow.total_amount_kobo),
        payment_method: 'cash',
        expense_date: new Date().toISOString().slice(0, 10),
      });
      if (expRes.ok) expenseId = expRes.data.expenseId;
    }

    await client
      .from('requisitions')
      .update({
        status: decision,
        reviewed_by: actorUserId,
        reviewed_at: new Date().toISOString(),
        ...(expenseId ? { expense_id: expenseId } : {}),
      })
      .eq('id', requisitionId)
      .eq('school_id', schoolId);

    await writeAuditLog({
      schoolId,
      actorUserId,
      action: `bursary.requisition_${decision}`,
      targetTable: 'requisitions',
      targetId: requisitionId,
    });

    return { ok: true, data: { status: decision } };
  }

  async listInventory(schoolId: string): Promise<ActionResult<InventoryItemRow[]>> {
    const { client } = await getDbForSchool(schoolId);
    const { data, error } = await client
      .from('inventory_items')
      .select('id, school_id, sku, name, category, unit_cost_kobo, selling_price_kobo, quantity_on_hand, reorder_level')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
      .order('name', { ascending: true })
      .limit(200);

    if (error) return { ok: false, error: { code: 'DB_ERROR', message: 'Failed to load inventory.' } };
    return { ok: true, data: (data ?? []) as InventoryItemRow[] };
  }

  async upsertInventoryItem(
    schoolId: string,
    actorUserId: string | null,
    input: {
      sku: string;
      name: string;
      category: InventoryItemRow['category'];
      unit_cost_kobo: number;
      selling_price_kobo: number;
      quantity_on_hand: number;
      reorder_level: number;
    }
  ): Promise<ActionResult<{ id: string }>> {
    const { client } = await getDbForSchool(schoolId);
    const { data, error } = await client
      .from('inventory_items')
      .upsert(
        {
          school_id: schoolId,
          sku: sanitizePlainText(input.sku, 50).toUpperCase(),
          name: sanitizePlainText(input.name, 140),
          category: input.category,
          unit_cost_kobo: Math.max(0, Math.trunc(input.unit_cost_kobo)),
          selling_price_kobo: Math.max(0, Math.trunc(input.selling_price_kobo)),
          quantity_on_hand: Math.max(0, Math.trunc(input.quantity_on_hand)),
          reorder_level: Math.max(0, Math.trunc(input.reorder_level)),
        },
        { onConflict: 'school_id,sku' }
      )
      .select('id')
      .single();

    if (error || !data) return { ok: false, error: { code: 'DB_ERROR', message: 'Could not save stock item.' } };

    await writeAuditLog({
      schoolId,
      actorUserId,
      action: 'bursary.inventory_upserted',
      targetTable: 'inventory_items',
      targetId: String(data.id),
    });

    return { ok: true, data: { id: String(data.id) } };
  }

  async getPrintableReceipt(schoolId: string, receiptOrRef: string): Promise<ActionResult<PrintableReceiptData>> {
    const client = isLocalPreviewMode() ? (await getDbForSchool(schoolId)).client : createSupabaseAdminClient();
    const clean = receiptOrRef.trim();

    let payment = (
      await client
        .from('payments')
        .select('id, invoice_id, reference, receipt_number, payer_name, student_name, student_class, expected_amount_kobo, paid_amount_kobo, payment_method, status, paid_at, created_at')
        .eq('school_id', schoolId)
        .eq('receipt_number', clean)
        .maybeSingle()
    ).data;

    if (!payment) {
      payment = (
        await client
          .from('payments')
          .select('id, invoice_id, reference, receipt_number, payer_name, student_name, student_class, expected_amount_kobo, paid_amount_kobo, payment_method, status, paid_at, created_at')
          .eq('school_id', schoolId)
          .eq('reference', clean)
          .maybeSingle()
      ).data;
    }

    if (!payment || payment.status !== 'paid') {
      return { ok: false, error: { code: 'NOT_FOUND', message: 'Paid receipt not found.' } };
    }

    const [settingsRes, invoiceRes, schoolRes] = await Promise.all([
      client
        .from('school_settings')
        .select('logo_path, stamp_path, principal_signature_path, campus_address, contact_email, phone_primary')
        .eq('school_id', schoolId)
        .maybeSingle(),
      payment.invoice_id
        ? client
            .from('invoices')
            .select('invoice_number, total_amount_kobo, discount_kobo, amount_paid_kobo')
            .eq('id', payment.invoice_id)
            .eq('school_id', schoolId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      client.from('schools').select('name, secondary_name').eq('id', schoolId).maybeSingle(),
    ]);

    const inv = invoiceRes.data as {
      invoice_number: string;
      total_amount_kobo: number;
      discount_kobo: number;
      amount_paid_kobo: number;
    } | null;

    const invBalance = inv
      ? Math.max(Number(inv.total_amount_kobo) - Number(inv.discount_kobo ?? 0) - Number(inv.amount_paid_kobo ?? 0), 0)
      : null;

    const s = settingsRes.data as {
      logo_path?: string | null;
      stamp_path?: string | null;
      principal_signature_path?: string | null;
      campus_address?: string;
      contact_email?: string;
      phone_primary?: string;
    } | null;

    const sch = schoolRes.data as { name?: string; secondary_name?: string | null } | null;

    return {
      ok: true,
      data: {
        school_name: sch?.name ?? '',
        school_secondary_name: sch?.secondary_name ?? null,
        school_logo_url: getPublicAssetUrl(s?.logo_path ?? null),
        school_stamp_url: getPublicAssetUrl(s?.stamp_path ?? null),
        principal_signature_url: getPublicAssetUrl(s?.principal_signature_path ?? null),
        school_address: s?.campus_address ?? '',
        school_email: s?.contact_email ?? '',
        school_phone: s?.phone_primary ?? '',
        receipt_number: String(payment.receipt_number || payment.reference),
        reference: String(payment.reference),
        student_name: String(payment.student_name),
        student_class: String(payment.student_class),
        payer_name: String(payment.payer_name),
        payment_method: String(payment.payment_method || 'paystack'),
        amount_paid_kobo: Number(payment.paid_amount_kobo ?? payment.expected_amount_kobo),
        invoice_number: inv?.invoice_number ?? null,
        invoice_balance_kobo: invBalance,
        paid_at: String(payment.paid_at || payment.created_at),
      },
    };
  }
}
