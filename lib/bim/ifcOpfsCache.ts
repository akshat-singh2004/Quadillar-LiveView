export interface CachedIfcRecord {
  projectKey: string;
  fileName: string;
  byteLength: number;
  savedAt: string;
  storageTier: "OPFS" | "INDEXEDDB";
}

const DB_NAME = "quadillar_ifc_cache_v1";
const STORE_NAME = "ifc_files";
const MAX_CACHE_BYTES = 150 * 1024 * 1024;

function sanitizeKey(projectKey: string): string {
  return `ifc_${String(projectKey || "default").toLowerCase().replace(/[^a-z0-9_-]/g, "_").slice(0, 64)}`;
}

function openIfcDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB unavailable"));
  });
}

async function getOpfsRoot(): Promise<FileSystemDirectoryHandle | null> {
  try {
    if (typeof navigator === "undefined" || !navigator.storage?.getDirectory) return null;
    return await navigator.storage.getDirectory();
  } catch {
    return null;
  }
}

export async function saveCachedIfcFile(projectKey: string, file: File): Promise<CachedIfcRecord | null> {
  if (file.size === 0 || file.size > MAX_CACHE_BYTES) return null;
  const key = sanitizeKey(projectKey);
  const savedAt = new Date().toISOString();

  // 1. Prefer Origin Private File System (OPFS) for fast large-binary caching
  const opfsRoot = await getOpfsRoot();
  if (opfsRoot) {
    try {
      const fh = await opfsRoot.getFileHandle(`${key}.ifc`, { create: true });
      const writableFn = (fh as unknown as { createWritable?: () => Promise<{ write: (data: Blob) => Promise<void>; close: () => Promise<void> }> }).createWritable;
      if (typeof writableFn === "function") {
        const w = await writableFn.call(fh);
        await w.write(file);
        await w.close();
        const meta: CachedIfcRecord = {
          projectKey,
          fileName: file.name,
          byteLength: file.size,
          savedAt,
          storageTier: "OPFS",
        };
        try {
          localStorage.setItem(`ql_ifc_meta_${key}`, JSON.stringify(meta));
        } catch {}
        return meta;
      }
    } catch {
      // Fall through cleanly to IndexedDB
    }
  }

  // 2. IndexedDB fallback across all browsers
  try {
    const buffer = await file.arrayBuffer();
    const db = await openIfcDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put({
        key,
        projectKey,
        fileName: file.name,
        byteLength: file.size,
        savedAt,
        buffer,
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error("IndexedDB write failed"));
    });
    db.close();
    const meta: CachedIfcRecord = {
      projectKey,
      fileName: file.name,
      byteLength: file.size,
      savedAt,
      storageTier: "INDEXEDDB",
    };
    try {
      localStorage.setItem(`ql_ifc_meta_${key}`, JSON.stringify(meta));
    } catch {}
    return meta;
  } catch {
    return null;
  }
}

export function getCachedIfcMeta(projectKey: string): CachedIfcRecord | null {
  try {
    const raw = localStorage.getItem(`ql_ifc_meta_${sanitizeKey(projectKey)}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedIfcRecord;
    return parsed && parsed.fileName ? parsed : null;
  } catch {
    return null;
  }
}

export async function loadCachedIfcFile(projectKey: string): Promise<File | null> {
  const key = sanitizeKey(projectKey);
  const meta = getCachedIfcMeta(projectKey);

  if (meta?.storageTier === "OPFS") {
    const opfsRoot = await getOpfsRoot();
    if (opfsRoot) {
      try {
        const fh = await opfsRoot.getFileHandle(`${key}.ifc`);
        const blob = await fh.getFile();
        return new File([blob], meta.fileName, { type: "application/octet-stream" });
      } catch {
        // Fallback check IndexedDB
      }
    }
  }

  try {
    const db = await openIfcDb();
    const rec = await new Promise<{ fileName: string; buffer: ArrayBuffer } | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as { fileName: string; buffer: ArrayBuffer }) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!rec?.buffer) return null;
    return new File([rec.buffer], rec.fileName || "cached.ifc", { type: "application/octet-stream" });
  } catch {
    return null;
  }
}

export async function clearCachedIfcFile(projectKey: string): Promise<void> {
  const key = sanitizeKey(projectKey);
  try {
    localStorage.removeItem(`ql_ifc_meta_${key}`);
  } catch {}
  const opfsRoot = await getOpfsRoot();
  if (opfsRoot) {
    try {
      await opfsRoot.removeEntry(`${key}.ifc`);
    } catch {}
  }
  try {
    const db = await openIfcDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {}
}
