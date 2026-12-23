export interface OfflineMutationItem {
  clientTxId: string;
  idempotencyKey: string;
  endpoint: string;
  method: "POST" | "PATCH";
  payload: unknown;
  capturedAt: string;
  retryCount: number;
}

const DB_NAME = "erp_wms_offline";
const STORE_NAME = "mutation_queue";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "clientTxId" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueMutation(
  item: OfflineMutationItem,
): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listQueuedMutations(): Promise<OfflineMutationItem[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve(req.result as OfflineMutationItem[]);
    req.onerror = () => reject(req.error);
  });
}

export async function removeQueuedMutation(clientTxId: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(clientTxId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
