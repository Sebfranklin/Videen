import type { AssetMeta } from '../types/studio';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open('royalcut_db_v1', 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains('assets')) {
        req.result.createObjectStore('assets', { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function idbOp<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction('assets', mode);
        const q = fn(tx.objectStore('assets'));
        if (mode === 'readonly') {
          q.onsuccess = () => resolve(q.result);
          q.onerror = () => reject(q.error);
        } else {
          tx.oncomplete = () => resolve(q.result);
          tx.onerror = () => reject(tx.error);
        }
      })
  );
}

export const idbPutAsset = (record: AssetMeta) => idbOp('readwrite', (s) => s.put(record));
export const idbGetAsset = (id: string) => idbOp<AssetMeta | undefined>('readonly', (s) => s.get(id));
export const idbDelAsset = (id: string) => idbOp('readwrite', (s) => s.delete(id));
export const idbAllAssets = () => idbOp<AssetMeta[]>('readonly', (s) => s.getAll()).then((r) => r || []);
