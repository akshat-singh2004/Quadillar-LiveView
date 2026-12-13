import type { OfflineCaptureType, OfflineFieldCaptureInput } from "@/lib/v2/projectLedger";

export interface QueuedOfflineCapture extends OfflineFieldCaptureInput {
  status: "QUEUED" | "SYNCED";
  queuedAtIso: string;
  syncedAtIso?: string;
  ledgerEntryId?: string;
}

const DB_NAME = "quadillar_liveview_offline_v1";
const STORE_NAME = "field_outbox";
const FALLBACK_LS_KEY = "qdl_offline_field_outbox_v1";

function canonicalize(value: unknown): unknown {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(canonicalize);
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(value as Record<string, unknown>).sort()) {
    const v = (value as Record<string, unknown>)[k];
    if (v !== undefined) out[k] = canonicalize(v);
  }
  return out;
}

export async function hashCaptureBrowserSha256(input: {
  clientEventId: string;
  captureType: OfflineCaptureType;
  capturedAtIso: string;
  zoneRef: string;
  summary: string;
  withholdingLienInr?: number;
}): Promise<string> {
  const payload = canonicalize({
    clientEventId: input.clientEventId.trim(),
    captureType: input.captureType,
    capturedAtIso: input.capturedAtIso.trim(),
    zoneRef: input.zoneRef.trim(),
    summary: input.summary.trim(),
    withholdingLienInr: Math.round(Math.max(0, Number(input.withholdingLienInr) || 0) * 100) / 100,
  });
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function openOutboxDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "clientEventId" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB open failed"));
  });
}

export async function listOfflineCaptures(): Promise<QueuedOfflineCapture[]> {
  try {
    const db = await openOutboxDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const rows = (req.result || []) as QueuedOfflineCapture[];
        rows.sort((a, b) => (a.capturedAtIso < b.capturedAtIso ? 1 : -1));
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(FALLBACK_LS_KEY);
      return raw ? (JSON.parse(raw) as QueuedOfflineCapture[]) : [];
    } catch {
      return [];
    }
  }
}

export async function enqueueOfflineCapture(item: Omit<OfflineFieldCaptureInput, "clientEventId" | "capturedAtIso" | "clientPayloadSha256"> & {
  capturedAtIso?: string;
}): Promise<QueuedOfflineCapture> {
  const capturedAtIso = item.capturedAtIso || new Date().toISOString();
  const clientEventId = `OFF-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  const withholdingLienInr = item.captureType === "NCR_DEFECT" ? Math.max(0, Number(item.withholdingLienInr) || 0) : 0;
  const clientPayloadSha256 = await hashCaptureBrowserSha256({
    clientEventId,
    captureType: item.captureType,
    capturedAtIso,
    zoneRef: item.zoneRef,
    summary: item.summary,
    withholdingLienInr,
  });

  const record: QueuedOfflineCapture = {
    ...item,
    clientEventId,
    capturedAtIso,
    withholdingLienInr,
    clientPayloadSha256,
    deviceId: typeof navigator !== "undefined" ? `PWA-${navigator.platform || "FIELD"}` : "PWA-FIELD",
    status: "QUEUED",
    queuedAtIso: new Date().toISOString(),
  };

  try {
    const db = await openOutboxDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const existing = await listOfflineCaptures();
    localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify([record, ...existing]));
  }
  return record;
}

export async function markCapturesSynced(
  syncedMap: Map<string, { ledgerEntryId?: string }>
): Promise<void> {
  const all = await listOfflineCaptures();
  const nowIso = new Date().toISOString();
  const updated = all.map((r) => {
    const hit = syncedMap.get(r.clientEventId);
    if (!hit) return r;
    return {
      ...r,
      status: "SYNCED" as const,
      syncedAtIso: nowIso,
      ledgerEntryId: hit.ledgerEntryId || r.ledgerEntryId,
    };
  });

  try {
    const db = await openOutboxDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      for (const row of updated) store.put(row);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(updated));
  }
}

export async function flushOfflineOutboxToServer(): Promise<{
  attempted: number;
  acceptedCount: number;
  duplicateCount: number;
  newLiensCreatedInr: number;
}> {
  const all = await listOfflineCaptures();
  const pending = all.filter((r) => r.status === "QUEUED");
  if (pending.length === 0) {
    return { attempted: 0, acceptedCount: 0, duplicateCount: 0, newLiensCreatedInr: 0 };
  }

  const res = await fetch("/api/v2/offline-sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ events: pending.slice(0, 50) }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json.error || `Offline sync failed (HTTP ${res.status})`);
  }

  const syncedMap = new Map<string, { ledgerEntryId?: string }>();
  for (const row of json.results || []) {
    syncedMap.set(String(row.clientEventId), { ledgerEntryId: row.ledgerEntryId });
  }
  await markCapturesSynced(syncedMap);

  return {
    attempted: pending.length,
    acceptedCount: Number(json.acceptedCount || 0),
    duplicateCount: Number(json.duplicateCount || 0),
    newLiensCreatedInr: Number(json.newLiensCreatedInr || 0),
  };
}
