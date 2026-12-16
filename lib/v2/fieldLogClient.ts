"use client";

import { isSandboxMode, SANDBOX_STORAGE_PREFIX } from "@/lib/sandbox/mode";

export type ClientFieldDomain =
  | "NCR"
  | "POUR_CARD"
  | "PTW"
  | "WEIGHBRIDGE"
  | "NDT";

const SANDBOX_SUFFIX_MAP: Record<ClientFieldDomain, string> = {
  NCR: "ncr",
  POUR_CARD: "pourcards",
  PTW: "ptw",
  WEIGHBRIDGE: "gate",
  NDT: "ndt",
};

function cacheKeyFor(domain: ClientFieldDomain, projectId: string): string {
  if (isSandboxMode()) {
    return `${SANDBOX_STORAGE_PREFIX}${SANDBOX_SUFFIX_MAP[domain]}`;
  }
  return projectId ? `ql_v510_cache_${domain.toLowerCase()}_${projectId}` : "";
}

export async function loadFieldRegister<T extends { id: string }>(
  domain: ClientFieldDomain,
  projectId: string,
  sandboxFixtures: readonly T[]
): Promise<{ records: T[]; source: "SANDBOX_LOCAL" | "SUPABASE_CLOUD" | "OFFLINE_CACHE" }> {
  const key = cacheKeyFor(domain, projectId);

  if (isSandboxMode()) {
    try {
      const raw = key ? localStorage.getItem(key) : null;
      const parsed = raw !== null ? (JSON.parse(raw) as T[]) : [...sandboxFixtures];
      return {
        records: Array.isArray(parsed) ? parsed : [...sandboxFixtures],
        source: "SANDBOX_LOCAL",
      };
    } catch {
      return { records: [...sandboxFixtures], source: "SANDBOX_LOCAL" };
    }
  }

  if (!projectId) {
    return { records: [], source: "OFFLINE_CACHE" };
  }

  try {
    const res = await fetch(`/api/v2/field-logs?domain=${encodeURIComponent(domain)}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const json = (await res.json()) as { ok?: boolean; records?: T[] };
      if (json.ok && Array.isArray(json.records)) {
        if (key) {
          try {
            localStorage.setItem(key, JSON.stringify(json.records));
          } catch {}
        }
        return { records: json.records, source: "SUPABASE_CLOUD" };
      }
    }
  } catch {
    // Network unreachable — fall back to offline read-through cache
  }

  try {
    const raw = key ? localStorage.getItem(key) : null;
    if (raw) {
      const parsed = JSON.parse(raw) as T[];
      if (Array.isArray(parsed)) {
        return { records: parsed, source: "OFFLINE_CACHE" };
      }
    }
  } catch {}

  return { records: [], source: "OFFLINE_CACHE" };
}

export async function syncUpsertFieldRecord<T extends { id: string }>(
  domain: ClientFieldDomain,
  projectId: string,
  record: T,
  nextSnapshot: T[]
): Promise<{
  ok: boolean;
  escrowSynced?: boolean;
  escrowGateStatus?: "LOCKED" | "RELEASED" | null;
  error?: string;
}> {
  const key = cacheKeyFor(domain, projectId);
  if (key) {
    try {
      localStorage.setItem(key, JSON.stringify(nextSnapshot));
    } catch {}
  }

  if (isSandboxMode() || !projectId) {
    return { ok: true };
  }

  try {
    const res = await fetch("/api/v2/field-logs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "UPSERT",
        domain,
        record,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      escrowSynced?: boolean;
      escrowGateStatus?: "LOCKED" | "RELEASED" | null;
    };
    if (!res.ok || !json.ok) {
      return {
        ok: false,
        error: json.error || `Supabase sync error (HTTP ${res.status})`,
      };
    }
    return {
      ok: true,
      escrowSynced: Boolean(json.escrowSynced),
      escrowGateStatus: json.escrowGateStatus ?? null,
    };
  } catch {
    return {
      ok: false,
      error: "Saved locally — cloud sync will retry when network reconnects.",
    };
  }
}

export async function syncDeleteFieldRecord<T extends { id: string }>(
  domain: ClientFieldDomain,
  projectId: string,
  recordId: string,
  nextSnapshot: T[]
): Promise<{ ok: boolean; error?: string }> {
  const key = cacheKeyFor(domain, projectId);
  if (key) {
    try {
      localStorage.setItem(key, JSON.stringify(nextSnapshot));
    } catch {}
  }

  if (isSandboxMode() || !projectId) {
    return { ok: true };
  }

  try {
    const res = await fetch("/api/v2/field-logs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "DELETE",
        domain,
        recordId,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok || !json.ok) {
      return {
        ok: false,
        error: json.error || `Delete failed (HTTP ${res.status})`,
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Offline — could not delete from cloud." };
  }
}

function fingerprintRecords<T extends { id: string }>(records: readonly T[]): string {
  return records
    .map((r) => {
      const m = r as Record<string, unknown>;
      return `${r.id}|${String(m.status ?? "")}|${String(m.sha256 ?? "")}|${String(m._persistedAt ?? "")}`;
    })
    .join(";");
}

export function subscribeFieldRegister<T extends { id: string }>(
  domain: ClientFieldDomain,
  projectId: string,
  onRemoteUpdate: (records: T[]) => void,
  intervalMs = 15000
): () => void {
  if (typeof window === "undefined" || isSandboxMode() || !projectId) {
    return () => {};
  }

  let disposed = false;
  let inFlight = false;
  let lastFp = "";

  const poll = async () => {
    if (disposed || inFlight || document.visibilityState === "hidden") return;
    inFlight = true;
    try {
      const res = await fetch(`/api/v2/field-logs?domain=${encodeURIComponent(domain)}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as { ok?: boolean; records?: T[] };
      if (!json.ok || !Array.isArray(json.records) || disposed) return;

      const fp = fingerprintRecords(json.records);
      if (fp === lastFp) return;
      lastFp = fp;

      const key = cacheKeyFor(domain, projectId);
      if (key) {
        try {
          localStorage.setItem(key, JSON.stringify(json.records));
        } catch {}
      }
      onRemoteUpdate(json.records);
    } catch {
      // Ignore transient offline polls
    } finally {
      inFlight = false;
    }
  };

  const handleFocus = () => {
    void poll();
  };
  const handleVisibility = () => {
    if (document.visibilityState === "visible") void poll();
  };

  window.addEventListener("focus", handleFocus);
  document.addEventListener("visibilitychange", handleVisibility);
  const timer = window.setInterval(() => {
    void poll();
  }, intervalMs);

  return () => {
    disposed = true;
    window.removeEventListener("focus", handleFocus);
    document.removeEventListener("visibilitychange", handleVisibility);
    window.clearInterval(timer);
  };
}
