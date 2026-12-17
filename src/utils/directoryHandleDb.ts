import {FolderEntry, parseFolderName} from './folderParser';

const DB_NAME = 'm41_directory_handles_db';
const STORE_NAME = 'handles';
const HANDLE_KEY = 'primary_directory';

export interface DirectoryHandleLike {
  name: string;
  kind: 'directory';
  values?: () => AsyncIterable<{name: string; kind: 'file' | 'directory'}>;
  queryPermission?: (desc?: {mode?: 'read' | 'readwrite'}) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (desc?: {mode?: 'read' | 'readwrite'}) => Promise<'granted' | 'denied' | 'prompt'>;
}

export function supportsDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as {showDirectoryPicker?: unknown}).showDirectoryPicker === 'function';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, 1);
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

export async function saveDirectoryHandle(handle: DirectoryHandleLike): Promise<void> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(handle, HANDLE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadDirectoryHandle(): Promise<DirectoryHandleLike | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return null;
  try {
    const db = await openDb();
    const result = await new Promise<DirectoryHandleLike | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(HANDLE_KEY);
      req.onsuccess = () => resolve((req.result as DirectoryHandleLike) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function clearDirectoryHandle(): Promise<void> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(HANDLE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function readSubfoldersFromHandle(
  handle: DirectoryHandleLike
): Promise<FolderEntry[]> {
  if (handle.queryPermission && handle.requestPermission) {
    const current = await handle.queryPermission({mode: 'read'});
    if (current !== 'granted') {
      const requested = await handle.requestPermission({mode: 'read'});
      if (requested !== 'granted') {
        throw new Error('Izin akses folder ditolak oleh browser.');
      }
    }
  }

  if (!handle.values) {
    throw new Error('Browser tidak mendukung pembacaan isi folder.');
  }

  const entries: FolderEntry[] = [];
  for await (const child of handle.values()) {
    if (child.kind === 'directory' && child.name && !child.name.startsWith('.')) {
      entries.push(parseFolderName(child.name, '', 'pc-scan'));
    }
  }
  return entries;
}

export async function pickAndScanDirectory(): Promise<{
  handle: DirectoryHandleLike;
  folderName: string;
  entries: FolderEntry[];
}> {
  const picker = (
    window as unknown as {
      showDirectoryPicker?: (opts?: {mode?: 'read'}) => Promise<DirectoryHandleLike>;
    }
  ).showDirectoryPicker;

  if (!picker) {
    throw new Error('Browser ini tidak mendukung pemilihan folder langsung.');
  }

  const handle = await picker({mode: 'read'});
  const entries = await readSubfoldersFromHandle(handle);
  await saveDirectoryHandle(handle);
  return {
    handle,
    folderName: handle.name,
    entries,
  };
}
