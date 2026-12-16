// Chat persistence: IndexedDB first (no 5MB localStorage ceiling), localStorage
// as fallback/mirror so first paint has data before IDB resolves. Checkpoints
// (project JSON before each AI turn) live here too, keyed by entry id.

import type { AiChatEntry, AiChatThread } from '../types/studio';

const DB_NAME = 'videen_chat_v1';
const LS_ENTRIES = 'royalcut_chat_v3';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDB(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('entries')) db.createObjectStore('entries', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('threads')) db.createObjectStore('threads', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('checkpoints')) db.createObjectStore('checkpoints', { keyPath: 'entryId' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function tx<T>(
  store: string,
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T> | undefined
): Promise<T | undefined> {
  return openDB().then(
    (db) =>
      new Promise<T | undefined>((resolve) => {
        if (!db) return resolve(undefined);
        try {
          const t = db.transaction(store, mode);
          const q = fn(t.objectStore(store));
          if (!q) return resolve(undefined);
          q.onsuccess = () => resolve(q.result);
          q.onerror = () => resolve(undefined);
          t.oncomplete = () => resolve(q.result);
        } catch {
          resolve(undefined);
        }
      })
  );
}

export interface ChatCheckpoint {
  entryId: string;
  threadId: string;
  projectId: string | null;
  at: number;
  json: string;
}

const stripVideo = (entries: AiChatEntry[]): AiChatEntry[] =>
  entries.map(({ videoUrl: _v, ...rest }) => rest as AiChatEntry);

export async function idbLoadThreads(): Promise<AiChatThread[] | null> {
  const rows = await tx<AiChatThread[]>('threads', 'readonly', (s) => s.getAll());
  return rows && rows.length ? rows : null;
}

export async function idbLoadEntries(): Promise<AiChatEntry[] | null> {
  const rows = await tx<AiChatEntry[]>('entries', 'readonly', (s) => s.getAll());
  return rows && rows.length ? rows : null;
}

export function idbSaveThreads(threads: AiChatThread[]): void {
  void tx('threads', 'readwrite', (s) => {
    const all = s.getAll();
    all.onsuccess = () => {
      for (const row of all.result as AiChatThread[]) {
        if (!threads.some((t) => t.id === row.id)) s.delete(row.id);
      }
      for (const t of threads) s.put(t);
    };
    return all as IDBRequest<unknown>;
  });
}

export function idbSaveEntries(entries: AiChatEntry[]): void {
  const clean = stripVideo(entries);
  void tx('entries', 'readwrite', (s) => {
    const all = s.getAll();
    all.onsuccess = () => {
      const keep = new Set(clean.map((e) => e.id));
      for (const row of all.result as AiChatEntry[]) {
        if (!keep.has(row.id)) s.delete(row.id);
      }
      for (const e of clean) s.put(e);
    };
    return all as IDBRequest<unknown>;
  });
  try {
    localStorage.setItem(LS_ENTRIES, JSON.stringify(clean));
  } catch {}
}

export function idbSaveCheckpoint(cp: ChatCheckpoint): void {
  void tx('checkpoints', 'readwrite', (s) => s.put(cp as unknown as ChatCheckpoint));
}

export async function idbGetCheckpoint(entryId: string): Promise<ChatCheckpoint | undefined> {
  return tx<ChatCheckpoint>('checkpoints', 'readonly', (s) => s.get(entryId));
}

export async function idbLoadCheckpointsForThread(threadId: string): Promise<ChatCheckpoint[]> {
  const rows = await tx<ChatCheckpoint[]>('checkpoints', 'readonly', (s) => s.getAll());
  return (rows || []).filter((c) => c.threadId === threadId).sort((a, b) => a.at - b.at);
}

export function idbDeleteCheckpointsForEntries(entryIds: string[]): void {
  if (!entryIds.length) return;
  void tx('checkpoints', 'readwrite', (s) => {
    for (const id of entryIds) s.delete(id);
    return undefined;
  });
}
