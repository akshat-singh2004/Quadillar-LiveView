import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { Clause42ReconciliationResult } from "@/lib/v2/clause42EotEngine";
import type { CpwdEscalationResult, RaBillCascadeResult } from "@/lib/v2/cpwdBillingEngine";
import type { BbsCalculationResult } from "@/lib/v2/is2502BbsEngine";

export type LedgerEntryType = "CLAUSE42_AUDIT" | "ESCALATION_CERT" | "REBAR_BBS" | "RA_BILL" | "HOLD_RESOLUTION" | "BIM_MODEL_UPLOAD";

export interface BimModelUploadLedgerPayload {
  engine: "AUTODESK_APS_DIRECT_S3_MULTIPART_V2";
  fileName: string;
  objectKey: string;
  objectId: string;
  urn: string;
  assembledSizeBytes: number;
  totalParts: number;
  chunkSizeBytes: number;
  translationResult: string;
  fileSha256?: string;
}

export interface LedgerEntryMetadata {
  entryId: string;
  projectId: string;
  seq: number;
  entryType: LedgerEntryType;
  recordedAt: string;
  recordedByActorId: string;
  recordedByRole: string;
  prevChainSha256: string;
  payloadSha256: string;
  chainSha256: string;
  payload:
    | Clause42ReconciliationResult
    | CpwdEscalationResult
    | BbsCalculationResult
    | RaBillCascadeResult
    | { resolvedHoldEntryId: string; reason: string; releasedAmountInr: number }
    | BimModelUploadLedgerPayload;
  interlockSummary?: {
    requestedNcrHoldInr: number;
    autoDetectedLienInr: number;
    enforcedLienInr: number;
    autoLienApplied: boolean;
    linkedHoldIds: string[];
    causalityGateLatencyMs: number;
    cumulativeDriftPct: number;
  };
}

export interface ActiveLienItem {
  source: "NCR_ESCROW_GATE" | "CLAUSE42_LEDGER";
  holdId: string;
  reason: string;
  amountInr: number;
}

export interface ProjectLedgerSnapshot {
  projectId: string;
  entryCount: number;
  entries: LedgerEntryMetadata[];
  activeLiens: ActiveLienItem[];
  totalActiveLienInr: number;
  cumulativeBoqQty: Record<string, number>;
  latestRaBillNumber: string | null;
  chainVerification: {
    valid: boolean;
    checkedCount: number;
    headSha256: string;
    brokenAtSeq: number | null;
  };
  kpiSnapshot: {
    causalityInterlockActive: boolean;
    cumulativeBillingDriftPct: number;
    chainCoveragePct: number;
    statutoryExportFormats: ["PDF_BSA63", "XLSX_OPENXML", "TALLY_PRIME_XML"];
  };
}

export const LEDGER_NAMESPACE = "v2_commercial_ledger";
const GENESIS_HASH = "0".repeat(64);

function getAdminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase service credentials missing.");
  return createClient(url, key, { auth: { persistSession: false } });
}

function canonicalizeJson(value: unknown): unknown {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(canonicalizeJson);
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(value as Record<string, unknown>).sort()) {
    const v = (value as Record<string, unknown>)[key];
    if (v !== undefined) sorted[key] = canonicalizeJson(v);
  }
  return sorted;
}

function sha256Hex(obj: unknown): string {
  return crypto.createHash("sha256").update(JSON.stringify(canonicalizeJson(obj)), "utf8").digest("hex");
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function round3(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 1000) / 1000;
}

export function verifyLedgerChain(entries: LedgerEntryMetadata[]): ProjectLedgerSnapshot["chainVerification"] {
  let prev = GENESIS_HASH;
  for (const e of entries) {
    const expectedPayloadHash = sha256Hex(e.payload);
    const expectedChainHash = sha256Hex({
      projectId: e.projectId,
      seq: e.seq,
      entryType: e.entryType,
      prevChainSha256: prev,
      payloadSha256: expectedPayloadHash,
    });
    if (e.prevChainSha256 !== prev || e.payloadSha256 !== expectedPayloadHash || e.chainSha256 !== expectedChainHash) {
      return { valid: false, checkedCount: entries.length, headSha256: prev, brokenAtSeq: e.seq };
    }
    prev = e.chainSha256;
  }
  return { valid: true, checkedCount: entries.length, headSha256: prev, brokenAtSeq: null };
}

export async function loadProjectLedgerSnapshot(projectId: string): Promise<{
  snapshot: ProjectLedgerSnapshot;
  dbQueryLatencyMs: number;
}> {
  const t0 = Date.now();
  const supabase = getAdminSupabase();
  const prefix = `${projectId.toLowerCase()}:ledger:%`;

  const [{ data: claimRows, error: claimErr }, { data: ncrRows }] = await Promise.all([
    supabase
      .from("v2_document_claims")
      .select("claim_key, metadata")
      .eq("namespace", LEDGER_NAMESPACE)
      .ilike("claim_key", prefix),
    supabase
      .from("ncr_escrow_gates")
      .select("ncr_id, withholding_lien_inr")
      .ilike("project_id", projectId)
      .eq("gate_status", "LOCKED"),
  ]);

  if (claimErr) throw new Error(`Ledger query failed: ${claimErr.message}`);

  const entries: LedgerEntryMetadata[] = (claimRows || [])
    .map((r: any) => r?.metadata as LedgerEntryMetadata)
    .filter((m): m is LedgerEntryMetadata => Boolean(m && typeof m.seq === "number"))
    .sort((a, b) => a.seq - b.seq);

  // Track resolved Clause 42 hold IDs
  const resolvedIds = new Set<string>();
  for (const e of entries) {
    if (e.entryType === "HOLD_RESOLUTION") {
      const p = e.payload as { resolvedHoldEntryId?: string };
      if (p?.resolvedHoldEntryId) resolvedIds.add(p.resolvedHoldEntryId);
    }
  }

  // Aggregate active liens from BOTH ncr_escrow_gates AND unresolved Clause 42 ledger holds
  const activeLiens: ActiveLienItem[] = [];
  for (const ncr of ncrRows || []) {
    const amt = round2(Number((ncr as any).withholding_lien_inr) || 0);
    if (amt > 0) {
      activeLiens.push({
        source: "NCR_ESCROW_GATE",
        holdId: String((ncr as any).ncr_id || "NCR-LOCK"),
        reason: "Open NCR Escrow Gate Hold",
        amountInr: amt,
      });
    }
  }

  const cumulativeBoqQty: Record<string, number> = {};
  let latestRaBillNumber: string | null = null;

  for (const e of entries) {
    if (e.entryType === "CLAUSE42_AUDIT" && !resolvedIds.has(e.entryId)) {
      const c42 = e.payload as Clause42ReconciliationResult;
      const rec = round2(c42?.totals?.totalCommercialRecoveryInr || 0);
      if (rec > 0) {
        activeLiens.push({
          source: "CLAUSE42_LEDGER",
          holdId: e.entryId,
          reason: `CPWD Clause 42 (${c42.totals.overallVerdict})`,
          amountInr: rec,
        });
      }
    }
    if (e.entryType === "RA_BILL") {
      const ra = e.payload as RaBillCascadeResult;
      latestRaBillNumber = ra.raBillNumber || latestRaBillNumber;
      for (const line of ra.entries || []) {
        const code = String(line.boqCode || "").trim().toUpperCase();
        if (!code) continue;
        cumulativeBoqQty[code] = round3(Math.max(cumulativeBoqQty[code] || 0, Number(line.netCumulativeQty) || 0));
      }
    }
  }

  const totalActiveLienInr = round2(activeLiens.reduce((s, l) => s + l.amountInr, 0));
  const chainVerification = verifyLedgerChain(entries);
  const dbQueryLatencyMs = Math.max(1, Date.now() - t0);

  return {
    dbQueryLatencyMs,
    snapshot: {
      projectId,
      entryCount: entries.length,
      entries,
      activeLiens,
      totalActiveLienInr,
      cumulativeBoqQty,
      latestRaBillNumber,
      chainVerification,
      kpiSnapshot: {
        causalityInterlockActive: true,
        cumulativeBillingDriftPct: 0,
        chainCoveragePct: entries.length === 0 ? 100 : chainVerification.valid ? 100 : 0,
        statutoryExportFormats: ["PDF_BSA63", "XLSX_OPENXML", "TALLY_PRIME_XML"],
      },
    },
  };
}

export async function appendProjectLedgerEntry(params: {
  projectId: string;
  actorId: string;
  actorRole: string;
  entryType: LedgerEntryType;
  payload: LedgerEntryMetadata["payload"];
  interlockSummary?: LedgerEntryMetadata["interlockSummary"];
}): Promise<{ entry: LedgerEntryMetadata; conflict?: boolean }> {
  const supabase = getAdminSupabase();
  const { snapshot } = await loadProjectLedgerSnapshot(params.projectId);
  const nextSeq = snapshot.entries.length > 0 ? snapshot.entries[snapshot.entries.length - 1].seq + 1 : 1;
  const prevHash = snapshot.chainVerification.headSha256;
  const payloadSha256 = sha256Hex(params.payload);
  const chainSha256 = sha256Hex({
    projectId: params.projectId,
    seq: nextSeq,
    entryType: params.entryType,
    prevChainSha256: prevHash,
    payloadSha256,
  });

  const entryId = `LDG-${String(nextSeq).padStart(4, "0")}-${chainSha256.slice(0, 8).toUpperCase()}`;
  const entry: LedgerEntryMetadata = {
    entryId,
    projectId: params.projectId,
    seq: nextSeq,
    entryType: params.entryType,
    recordedAt: new Date().toISOString(),
    recordedByActorId: params.actorId,
    recordedByRole: params.actorRole,
    prevChainSha256: prevHash,
    payloadSha256,
    chainSha256,
    payload: params.payload,
    ...(params.interlockSummary ? { interlockSummary: params.interlockSummary } : {}),
  };

  // Unique claim_key guarantees atomic sequence locking (concurrent writes collide with 23505)
  const claimKey = `${params.projectId.toLowerCase()}:ledger:${String(nextSeq).padStart(6, "0")}`;
  const { error } = await supabase.from("v2_document_claims").insert({
    namespace: LEDGER_NAMESPACE,
    claim_key: claimKey,
    owner_signature: `${params.actorId}:${params.actorRole}:${chainSha256.slice(0, 16)}`,
    metadata: entry,
  });

  if (error) {
    if (error.code === "23505" || /duplicate key|unique constraint/i.test(error.message || "")) {
      return { entry, conflict: true };
    }
    throw new Error(`Ledger persist failed: ${error.message}`);
  }

  return { entry };
}

export async function getLedgerEntryById(projectId: string, entryId: string): Promise<LedgerEntryMetadata | null> {
  const { snapshot } = await loadProjectLedgerSnapshot(projectId);
  return snapshot.entries.find((e) => e.entryId === entryId) || null;
}
