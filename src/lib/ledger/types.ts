import type { ActionResult, InvoiceStatus, PaymentStatus, SyncStatus } from '@/types/database';

export interface AcademicSessionRow {
  id: string;
  school_id: string;
  name: string;
  starts_on: string;
  ends_on: string;
  is_current: boolean;
}

export interface TermRow {
  id: string;
  school_id: string;
  session_id: string;
  name: 'First Term' | 'Second Term' | 'Third Term';
  starts_on: string;
  ends_on: string;
  next_term_begins_on: string | null;
  is_current: boolean;
}

export type StudentDocumentCategory =
  | 'birth_certificate'
  | 'medical_record'
  | 'academic_transcript'
  | 'identification'
  | 'other';

export interface StudentDocumentItem {
  id: string;
  label: string;
  category: StudentDocumentCategory;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  uploaded_at: string;
  uploaded_by: 'student' | 'staff';
  signed_url?: string | null;
}

export interface StudentRow {
  id: string;
  school_id: string;
  admission_number: string;
  first_name: string;
  last_name: string;
  other_name: string;
  gender: 'Female' | 'Male';
  section: string;
  class_name: string;
  arm_name: string;
  photo_path: string | null;
  photo_url?: string | null;
  guardian_name: string;
  guardian_phone: string;
  guardian_email: string;
  qr_token: string;
  attendance_restricted: boolean;
  status: 'active' | 'graduated' | 'withdrawn';
  date_of_birth?: string | null;
  guardian_date_of_birth?: string | null;
  blood_group?: string;
  genotype?: string;
  home_address?: string;
  medical_notes?: string;
  emergency_contact_phone?: string;
  student_email?: string;
  documents?: StudentDocumentItem[];
  has_portal_account?: boolean;
}

export interface FeeStructureRow {
  id: string;
  school_id: string;
  term_id: string;
  section: string;
  class_name: string;
  title: string;
  tuition_kobo: number;
  levy_kobo: number;
  total_kobo: number;
  line_items: Array<{ label: string; amount_kobo: number }>;
  is_active: boolean;
}

export interface InvoiceRow {
  id: string;
  school_id: string;
  student_id: string;
  student_name?: string;
  admission_number?: string;
  class_name?: string;
  term_id: string;
  fee_structure_id: string | null;
  invoice_number: string;
  total_amount_kobo: number;
  discount_kobo: number;
  amount_paid_kobo: number;
  balance_kobo: number;
  status: InvoiceStatus;
  due_date: string | null;
  issued_at: string;
}

export interface LedgerPaymentRow {
  id: string;
  school_id: string;
  invoice_id: string | null;
  student_id: string | null;
  reference: string;
  receipt_number: string | null;
  payer_name: string;
  payer_email: string;
  payer_phone: string;
  student_name: string;
  student_class: string;
  expected_amount_kobo: number;
  paid_amount_kobo: number | null;
  payment_method: 'paystack' | 'monnify' | 'cash' | 'bank_transfer' | 'pos';
  status: PaymentStatus;
  client_uuid: string | null;
  sync_status: SyncStatus;
  paid_at: string | null;
  created_at: string;
}

export interface ExpenseRow {
  id: string;
  school_id: string;
  term_id: string | null;
  category: 'Salaries' | 'Utilities' | 'Maintenance' | 'Supplies' | 'Transport' | 'Other';
  vendor_name: string;
  description: string;
  amount_kobo: number;
  payment_method: 'cash' | 'bank_transfer' | 'pos';
  expense_date: string;
  client_uuid: string | null;
  sync_status: SyncStatus;
  created_at: string;
}

export interface RequisitionRow {
  id: string;
  school_id: string;
  term_id: string | null;
  requisition_number: string;
  department: string;
  purpose: string;
  items: Array<{ name: string; qty: number; unit_cost_kobo: number }>;
  total_amount_kobo: number;
  status: 'draft' | 'submitted' | 'approved' | 'rejected' | 'disbursed';
  created_at: string;
}

export interface InventoryItemRow {
  id: string;
  school_id: string;
  sku: string;
  name: string;
  category: 'Uniforms' | 'Books' | 'Stationery' | 'Lab' | 'Other';
  unit_cost_kobo: number;
  selling_price_kobo: number;
  quantity_on_hand: number;
  reorder_level: number;
}

export interface PrintableReceiptData {
  school_name: string;
  school_secondary_name: string | null;
  school_logo_url: string | null;
  school_stamp_url?: string | null;
  principal_signature_url?: string | null;
  school_address: string;
  school_email: string;
  school_phone: string;
  receipt_number: string;
  reference: string;
  student_name: string;
  student_class: string;
  payer_name: string;
  payment_method: string;
  amount_paid_kobo: number;
  invoice_number: string | null;
  invoice_balance_kobo: number | null;
  paid_at: string;
}

export interface BursarySummaryMetrics {
  expected_kobo: number;
  collected_kobo: number;
  outstanding_kobo: number;
  expenses_kobo: number;
  net_balance_kobo: number;
  open_invoices_count: number;
  low_stock_count: number;
}

export interface RecordCashPaymentInput {
  invoice_id: string;
  amount_kobo: number;
  payer_name: string;
  payer_phone: string;
  payer_email?: string;
  payment_method?: 'cash' | 'bank_transfer' | 'pos';
  client_uuid?: string;
}

export interface RecordExpenseInput {
  term_id?: string | null;
  category: ExpenseRow['category'];
  vendor_name: string;
  description: string;
  amount_kobo: number;
  payment_method: 'cash' | 'bank_transfer' | 'pos';
  expense_date: string;
  client_uuid?: string;
}

/**
 * Clean LedgerService interface isolating the built-in Postgres ledger from any optional external accounting REST API.
 */
export interface LedgerService {
  getSummary(schoolId: string, termId?: string): Promise<ActionResult<BursarySummaryMetrics>>;
  listSessionsAndTerms(schoolId: string): Promise<ActionResult<{ sessions: AcademicSessionRow[]; terms: TermRow[] }>>;
  listFeeStructures(schoolId: string, termId?: string): Promise<ActionResult<FeeStructureRow[]>>;
  createFeeStructure(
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
  ): Promise<ActionResult<{ id: string }>>;
  listInvoices(schoolId: string, termId?: string): Promise<ActionResult<InvoiceRow[]>>;
  generateInvoicesForTerm(
    schoolId: string,
    actorUserId: string | null,
    termId: string
  ): Promise<ActionResult<{ createdCount: number }>>;
  recordOfflineOrCashPayment(
    schoolId: string,
    actorUserId: string | null,
    input: RecordCashPaymentInput
  ): Promise<ActionResult<{ paymentId: string; receiptNumber: string; syncStatus: SyncStatus }>>;
  recordExpense(
    schoolId: string,
    actorUserId: string | null,
    input: RecordExpenseInput
  ): Promise<ActionResult<{ expenseId: string; syncStatus: SyncStatus }>>;
  listExpenses(schoolId: string): Promise<ActionResult<ExpenseRow[]>>;
  listRequisitions(schoolId: string): Promise<ActionResult<RequisitionRow[]>>;
  createRequisition(
    schoolId: string,
    actorUserId: string | null,
    input: {
      department: string;
      purpose: string;
      total_amount_kobo: number;
      items?: Array<{ name: string; qty: number; unit_cost_kobo: number }>;
    }
  ): Promise<ActionResult<{ id: string }>>;
  reviewRequisition(
    schoolId: string,
    actorUserId: string | null,
    requisitionId: string,
    decision: 'approved' | 'rejected' | 'disbursed'
  ): Promise<ActionResult<{ status: string }>>;
  listInventory(schoolId: string): Promise<ActionResult<InventoryItemRow[]>>;
  upsertInventoryItem(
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
  ): Promise<ActionResult<{ id: string }>>;
  getPrintableReceipt(schoolId: string, receiptOrRef: string): Promise<ActionResult<PrintableReceiptData>>;
}
