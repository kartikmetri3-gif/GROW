import type { AttachedPdf } from '../components/AiAssistantView';

const DB_NAME = 'grow_question_papers_db';
const STORE_NAME = 'pdfs';
const DB_VERSION = 1;

interface StoredPdfRecord {
  id: string;
  name: string;
  sizeBytes: number;
  blob: Blob;
  savedAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error('Could not open local PDF storage.'));
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const comma = res.indexOf(',');
      resolve(comma >= 0 ? res.slice(comma + 1) : res);
    };
    reader.onerror = () => reject(new Error('Failed to encode stored PDF.'));
    reader.readAsDataURL(blob);
  });
}

export async function saveQuestionPaperPdf(
  paperId: string,
  file: File
): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const record: StoredPdfRecord = {
      id: paperId,
      name: file.name,
      sizeBytes: file.size,
      blob: file,
      savedAt: Date.now(),
    };
    store.put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error('Could not store PDF locally.'));
  });
}

export async function loadQuestionPaperPdfBlob(
  paperId: string
): Promise<{ name: string; blob: Blob; sizeBytes: number } | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(paperId);
      req.onsuccess = () => {
        const rec = req.result as StoredPdfRecord | undefined;
        if (!rec || !rec.blob) {
          resolve(null);
          return;
        }
        resolve({
          name: rec.name,
          blob: rec.blob,
          sizeBytes: rec.sizeBytes || rec.blob.size,
        });
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function loadQuestionPaperPdfAsAttachment(
  paperId: string
): Promise<AttachedPdf | null> {
  const rec = await loadQuestionPaperPdfBlob(paperId);
  if (!rec) return null;
  const dataBase64 = await blobToBase64(rec.blob);
  return {
    name: rec.name,
    mimeType: 'application/pdf',
    dataBase64,
    sizeBytes: rec.sizeBytes,
  };
}

export async function deleteQuestionPaperPdf(paperId: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(paperId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore storage delete errors
  }
}
