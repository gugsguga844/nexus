/**
 * Action Intent — persists user intent (prompt, url, file) across navigation.
 *
 * The Landing Page captures intent and stores it here.
 * The Workspace reads it back and executes.
 *
 * Text/URL → sessionStorage (simple, synchronous)
 * File     → IndexedDB     (supports blobs; sessionStorage cannot store File objects)
 */

const INTENT_KEY = 'nexusmap:action_intent';
const DB_NAME = 'nexusmap';
const STORE_NAME = 'pending_uploads';
const FILE_ID = 'landing_file';

// ── Intent types ──

export type ActionIntent =
  | { type: 'prompt'; text: string }
  | { type: 'youtube'; url: string }
  | { type: 'file' };           // actual File is in IndexedDB

// ── Text / URL intents (sessionStorage) ──

export function saveIntent(intent: ActionIntent): void {
  sessionStorage.setItem(INTENT_KEY, JSON.stringify(intent));
}

export function readIntent(): ActionIntent | null {
  try {
    const raw = sessionStorage.getItem(INTENT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ActionIntent;
  } catch {
    return null;
  }
}

export function clearIntent(): void {
  sessionStorage.removeItem(INTENT_KEY);
}

// ── File intent (IndexedDB) ──

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveIntentFile(file: File): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(
      { file, name: file.name, type: file.type, lastModified: file.lastModified },
      FILE_ID
    );
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export async function readIntentFile(): Promise<File | null> {
  const db = await openDb();
  return new Promise<File | null>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(FILE_ID);
    req.onsuccess = () => {
      db.close();
      const v = req.result as { file?: File } | undefined;
      if (v?.file instanceof File) return resolve(v.file);
      resolve(null);
    };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

export async function clearIntentFile(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(FILE_ID);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

/**
 * Full cleanup — call after successful execution in workspace.
 */
export async function clearAllIntents(): Promise<void> {
  clearIntent();
  await clearIntentFile().catch(() => null);
}
