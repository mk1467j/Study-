import { openDB, DBSchema, IDBPDatabase } from 'idb';

interface StudyVibeDBSchema extends DBSchema {
  'pdf-cache': {
    key: string;
    value: {
      url: string;
      blob: Blob;
      title: string;
      cachedAt: number;
    };
  };
}

let dbPromise: Promise<IDBPDatabase<StudyVibeDBSchema>> | null = null;

function getDB() {
  if (typeof window === 'undefined') return null;
  if (!dbPromise) {
    dbPromise = openDB<StudyVibeDBSchema>('studyvibe-pdf-store', 1, {
      upgrade(db) {
        db.createObjectStore('pdf-cache', { keyPath: 'url' });
      },
    });
  }
  return dbPromise;
}

export async function cachePdf(url: string, title: string, blob: Blob): Promise<void> {
  const db = getDB();
  if (!db) return;
  const activeDb = await db;
  await activeDb.put('pdf-cache', {
    url,
    blob,
    title,
    cachedAt: Date.now(),
  });
}

export async function getCachedPdf(url: string): Promise<{ blob: Blob; title: string } | null> {
  const db = getDB();
  if (!db) return null;
  try {
    const activeDb = await db;
    const item = await activeDb.get('pdf-cache', url);
    return item ? { blob: item.blob, title: item.title } : null;
  } catch (e) {
    console.warn('[PDF CACHE GET_ERROR]', e);
    return null;
  }
}

export async function isPdfCached(url: string): Promise<boolean> {
  const db = getDB();
  if (!db) return false;
  try {
    const activeDb = await db;
    const item = await activeDb.get('pdf-cache', url);
    return !!item;
  } catch {
    return false;
  }
}

export async function clearCachedPdfs(): Promise<void> {
  const db = getDB();
  if (!db) return;
  const activeDb = await db;
  await activeDb.clear('pdf-cache');
}
