export interface OfflineBursaryEntry {
  client_uuid: string;
  school_id: string;
  kind: 'cash_payment' | 'expense';
  payload: Record<string, unknown>;
  sync_status: 'pending_sync' | 'syncing' | 'synced' | 'conflict' | 'failed';
  created_at_iso: string;
  receipt_number?: string;
  error_message?: string;
}

const DB_NAME = 'school_bursary_offline_db';
const STORE_NAME = 'queue';

function openQueueDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'client_uuid' });
        store.createIndex('school_id', 'school_id', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueOfflineEntry(entry: OfflineBursaryEntry): Promise<void> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return;
  const db = await openQueueDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listOfflineEntries(schoolId: string): Promise<OfflineBursaryEntry[]> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return [];
  const db = await openQueueDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const idx = tx.objectStore(STORE_NAME).index('school_id');
    const req = idx.getAll(schoolId);
    req.onsuccess = () => resolve((req.result as OfflineBursaryEntry[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

export async function removeSyncedEntry(clientUuid: string): Promise<void> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return;
  const db = await openQueueDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(clientUuid);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
