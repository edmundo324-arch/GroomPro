// DEVICE STORAGE STARTS HERE
import { offlineScopeKey, type OfflineCommand, type OfflineScope } from './offline-actions';

export type OfflineSnapshot = {
  scope: OfflineScope; employee: { id: string; displayName?: string; role: string };
  location: { id: string; name: string; timezone: string };
  since: string; start: string; through: string; fetchedAt: number;
  customers: any[]; tickets: any[]; notes: any[]; drafts: any[];
};
export type OfflineOutbox = {
  pending: OfflineCommand[];
  confirmed: { command: OfflineCommand; result: any }[];
  signInRequired?: boolean;
  archived?: OfflineCommand[];
};

let connection: Promise<IDBDatabase> | undefined;
function openDevice() {
  if (!connection) connection = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('groompro-offline-v1', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('device');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch(error => { connection = undefined; throw error; });
  return connection;
}

export async function deviceRead<T>(key: string): Promise<T | undefined> {
  const db = await openDevice();
  return new Promise((resolve, reject) => {
    const request = db.transaction('device').objectStore('device').get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function deviceUpdate<T>(key: string, update: (current: T | undefined) => T | undefined): Promise<T | undefined> {
  const db = await openDevice();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('device', 'readwrite');
    const store = tx.objectStore('device');
    let value: T | undefined;
    const request = store.get(key);
    request.onsuccess = () => {
      try {
        value = update(request.result);
        if (value === undefined) store.delete(key); else store.put(value, key);
      } catch (error) {
        reject(error);
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(value);
    tx.onabort = tx.onerror = () => reject(tx.error || Error('Device storage could not save this change.'));
  });
}

export const snapshotKey = (scope: OfflineScope) => 'snapshot:' + offlineScopeKey(scope);
// Read the cached records and the edits that belong on top of them at one instant.
export async function readSnapshotAndOutbox<T extends OfflineSnapshot>(scope: OfflineScope) {
  const db = await openDevice();
  return new Promise<{snapshot?: T; queue?: OfflineOutbox}>((resolve, reject) => {
    const tx = db.transaction('device');
    const store = tx.objectStore('device');
    const snapshot = store.get(snapshotKey(scope)), queue = store.get(outboxKey(scope));
    tx.oncomplete = () => resolve({snapshot: snapshot.result, queue: queue.result});
    tx.onabort = tx.onerror = () => reject(tx.error || Error('Device storage could not read the offline copy.'));
  });
}

// Replace records and retire the receipts reflected in them in the same transaction.
export async function saveDeviceSnapshot(scope: OfflineScope, snapshot: OfflineSnapshot, expectedReceipts?: string[], stillCurrent = () => true) {
  const db = await openDevice();
  return new Promise<boolean>((resolve, reject) => {
    const tx = db.transaction('device', 'readwrite');
    const store = tx.objectStore('device'), key = snapshotKey(scope);
    let saved = false;
    const queue = store.get(outboxKey(scope));
    queue.onsuccess = () => {
      const current: OfflineOutbox | undefined = queue.result;
      if (!stillCurrent()) return;
      if (expectedReceipts) {
        const receipts = current?.confirmed || [];
        if (current?.pending.length || receipts.length !== expectedReceipts.length ||
            receipts.some((entry, i) => entry.command.id !== expectedReceipts[i])) return;
        if (current && receipts.length) store.put({...current, confirmed: []}, outboxKey(scope));
      }
      store.put(snapshot, key);
      store.put(snapshot.fetchedAt, key + ':saved-at');
      saved = true;
    };
    tx.oncomplete = () => resolve(saved);
    tx.onabort = tx.onerror = () => reject(tx.error || Error('Device storage could not save the offline copy.'));
  });
}

export async function deviceSnapshotTime(scope: OfflineScope) {
  const key = snapshotKey(scope);
  const savedAt = await deviceRead<number>(key + ':saved-at');
  if (savedAt !== undefined) return savedAt;
  // Existing devices get the smaller record on their next successful refresh.
  return (await deviceRead<OfflineSnapshot>(key))?.fetchedAt;
}
export const outboxKey = (scope: OfflineScope) => 'outbox:' + offlineScopeKey(scope);
export const emptyOutbox = (): OfflineOutbox => ({ pending: [], confirmed: [] });

export const reportHistoryKey=(scope:OfflineScope)=>'report-history:'+offlineScopeKey(scope);
export const reportHistoryInfoKey=(scope:OfflineScope)=>reportHistoryKey(scope)+':info';
// DEVICE STORAGE ENDS HERE
