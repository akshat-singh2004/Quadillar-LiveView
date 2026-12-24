import crypto from "node:crypto";

export interface LedgerLivePulsePayload {
  kind: "LEDGER_APPEND" | "REVERSAL_REQUEST" | "REVERSAL_COSIGN" | "REVERSAL_COMMIT";
  seq?: number;
  entryType?: string;
  entryId?: string;
  ts: string;
}

let devPulseSecret: string | null = null;

function resolvePulseTopicSecret(): string {
  const secret =
    process.env.V2_SESSION_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (secret) return secret;
  if (!devPulseSecret) {
    devPulseSecret = crypto.randomBytes(24).toString("hex");
  }
  return devPulseSecret;
}

/**
 * Derives an unguessable per-project Realtime Broadcast topic.
 * Returned only by authenticated session endpoints so unauthorized clients
 * cannot guess or subscribe to another tenant's pulse channel.
 */
export function deriveProjectPulseTopic(projectId: string): string {
  const normalized = String(projectId || "").trim().toLowerCase();
  const digest = crypto
    .createHmac("sha256", resolvePulseTopicSecret())
    .update(`qdl-live-pulse-v1:${normalized}`)
    .digest("hex")
    .slice(0, 24);
  return `qdl-pulse-${digest}`;
}

/**
 * Publishes a zero-PII invalidation pulse via Supabase Realtime REST Broadcast.
 * Does NOT open a server-side WebSocket connection (safe on Vercel serverless).
 * Fails open (non-blocking) so a transient Realtime hiccup never blocks a ledger commit.
 */
export async function publishProjectLedgerPulse(
  projectId: string,
  pulse: Omit<LedgerLivePulsePayload, "ts">
): Promise<{ ok: boolean; status?: number; skipped?: boolean }> {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()?.replace(/\/+$/, "");
  const apiKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!baseUrl || !apiKey) {
    return { ok: false, skipped: true };
  }

  const topic = deriveProjectPulseTopic(projectId);
  const payload: LedgerLivePulsePayload = {
    ...pulse,
    ts: new Date().toISOString(),
  };

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    apikey: apiKey,
  };
  // Attach Bearer header only for legacy JWT keys (omit for sb_secret_ keys to avoid empty/invalid Authorization errors)
  if (apiKey.startsWith("eyJ")) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 1800);
  try {
    const res = await fetch(`${baseUrl}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers,
      signal: ctrl.signal,
      body: JSON.stringify({
        messages: [
          {
            topic,
            event: "ledger_pulse",
            payload,
            private: false,
          },
        ],
      }),
    });
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false };
  } finally {
    clearTimeout(timer);
  }
}
