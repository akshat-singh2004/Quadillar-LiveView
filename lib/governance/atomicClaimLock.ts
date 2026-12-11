import crypto from "node:crypto";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";

export interface AtomicClaimResult {
  status: "CLAIMED_NEW" | "SAME_OWNER" | "CONFLICT_FOREIGN_OWNER" | "UNAVAILABLE";
  existingOwner: string | null;
  existingMetadata: Record<string, unknown> | null;
}

/**
 * Atomic cross-container distributed lock backed by PostgreSQL UNIQUE(project_id, seq) on governor_events.
 * Eliminates TOCTOU race conditions across concurrent Vercel serverless instances.
 */
export async function claimAtomicLock(params: {
  namespace: "ulr" | "eway" | "payout";
  key: string;
  ownerSignature: string;
  metadata?: Record<string, unknown>;
  allowSameOwner?: boolean;
}): Promise<AtomicClaimResult> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return { status: "UNAVAILABLE", existingOwner: null, existingMetadata: null };
  }

  const lockId = `lock:${params.namespace}:${params.key.trim().toLowerCase()}`;
  const nowIso = new Date().toISOString();
  const digest = crypto
    .createHash("sha256")
    .update(`${lockId}|${params.ownerSignature}|${nowIso}`)
    .digest("hex");

  const { error } = await supabase.from("governor_events").insert({
    project_id: lockId,
    seq: 1,
    event_type: "STATE_MUTATION",
    actor: params.ownerSignature,
    source: `atomic-lock-${params.namespace}`,
    mode: "atomic_claim",
    http_status: 200,
    frozen_inr: 0,
    net_release_inr: 0,
    violation_count: 0,
    diff_json: params.metadata ?? {},
    snapshot_hash: digest,
    prev_hash: "0".repeat(64),
    chain_hash: digest,
    recorded_at_utc: nowIso,
  });

  if (!error) {
    return { status: "CLAIMED_NEW", existingOwner: params.ownerSignature, existingMetadata: params.metadata ?? {} };
  }

  const isUniqueConflict =
    error.code === "23505" || /duplicate key|unique constraint/i.test(error.message || "");
  if (!isUniqueConflict) {
    return { status: "UNAVAILABLE", existingOwner: null, existingMetadata: null };
  }

  const { data: existing } = await supabase
    .from("governor_events")
    .select("actor, diff_json")
    .eq("project_id", lockId)
    .eq("seq", 1)
    .maybeSingle();

  const existingOwner = existing?.actor ? String(existing.actor) : null;
  const existingMetadata = (existing?.diff_json as Record<string, unknown> | null) ?? null;

  if (params.allowSameOwner && existingOwner === params.ownerSignature) {
    return { status: "SAME_OWNER", existingOwner, existingMetadata };
  }

  return { status: "CONFLICT_FOREIGN_OWNER", existingOwner, existingMetadata };
}
