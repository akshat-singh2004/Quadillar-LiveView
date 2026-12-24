import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { Clause42ReconciliationResult } from "@/lib/v2/clause42EotEngine";
import type { CpwdEscalationResult, RaBillCascadeResult } from "@/lib/v2/cpwdBillingEngine";
import type { BbsCalculationResult } from "@/lib/v2/is2502BbsEngine";
import { publishProjectLedgerPulse } from "@/lib/v2/realtimePush";

export type LedgerEntryType = "CLAUSE42_AUDIT" | "ESCALATION_CERT" | "REBAR_BBS" | "RA_BILL" | "HOLD_RESOLUTION" | "BIM_MODEL_UPLOAD" | "FIELD_OFFLINE_CAPTURE" | "AUTHORITY_DELEGATION" | "REVERSAL_ENTRY" | "REINSTATE_ENTRY";

export type ReversalReasonCode =
  | "DUPLICATE_SUBMISSION"
  | "WRONG_ZONE_OR_ELEMENT"
  | "INPUT_OR_VOICE_MISPARSE"
  | "SENSOR_CALIBRATION_FAULT"
  | "WRONG_PROJECT_OR_TEST_ENTRY"
  | "FACTUAL_REASSESSMENT";

export interface ReversalApprovalRecord {
  actorId: string;
  role: string;
  approvedAtIso: string;
  signatureSha256: string;
}

export interface LedgerReversalPayload {
  kind: "REVERSAL_ENTRY";
  targetEntryId: string;
  targetEntryType: LedgerEntryType;
  reasonCode: ReversalReasonCode;
  justification: string;
  evidenceRefs: string[];
  duplicateOfEntryId?: string | null;
  requestedByActorId: string;
  requestedByRole: string;
  approvals: ReversalApprovalRecord[];
  postCertificationCreditInr: number;
  priorBillRef?: string | null;
  reverseRippleSummary: {
    lienDeltaInr: number;
    defenseScoreBefore: number;
    defenseScoreAfter: number;
    remainingActiveLiensCount: number;
    crossSiteContagionCleared: boolean;
    churnAlertTriggered: boolean;
  };
}

export interface LedgerReinstatePayload {
  kind: "REINSTATE_ENTRY";
  targetReversalEntryId: string;
  reinstatedEntryId: string;
  justification: string;
  evidenceRefs: string[];
  requestedByActorId: string;
  requestedByRole: string;
  approvals: ReversalApprovalRecord[];
}

export interface AuthorityDelegationLedgerPayload {
  engine: "QUADILLAR_DELEGATED_RBAC_V1";
  delegationAction: "ENDORSE_ADMIN" | "DEMOTE_ADMIN" | "UPDATE_MEMBER_PERMISSIONS" | "REVOKE_MEMBER_ACCESS" | "TRANSFER_PRIMARY_OWNERSHIP";
  actorId: string;
  actorTier: string;
  targetActorId: string;
  previousTier: string;
  newTier: string;
  customGrants: string[];
  customRevokes: string[];
  effectiveCapabilities: string[];
  reason: string;
}

export type OfflineCaptureType = "DPR_SHIFT" | "MB_MEASUREMENT" | "NCR_DEFECT" | "SAFETY_OBSERVATION";

export interface OfflineFieldCaptureInput {
  clientEventId: string;
  captureType: OfflineCaptureType;
  capturedAtIso: string;
  zoneRef: string;
  summary: string;
  metrics?: Record<string, string | number | boolean>;
  gpsLat?: number;
  gpsLng?: number;
  withholdingLienInr?: number;
  deviceId?: string;
  clientPayloadSha256?: string;
}

export interface FieldOfflineCapturePayload {
  engine: "QUADILLAR_OFFLINE_PWA_SYNC_V1";
  clientEventId: string;
  captureType: OfflineCaptureType;
  capturedAtIso: string;
  syncedAtIso: string;
  offlineAgeHours: number;
  zoneRef: string;
  summary: string;
  metrics: Record<string, string | number | boolean>;
  gpsLat: number | null;
  gpsLng: number | null;
  withholdingLienInr: number;
  deviceId: string;
  clientPayloadSha256: string;
}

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
    | BimModelUploadLedgerPayload
    | FieldOfflineCapturePayload
    | AuthorityDelegationLedgerPayload
    | LedgerReversalPayload
    | LedgerReinstatePayload;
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
  source: "NCR_ESCROW_GATE" | "CLAUSE42_LEDGER" | "OFFLINE_FIELD_NCR";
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
  reversedEntryIds?: string[];
  pendingCreditAdjustmentsInr?: number;
  unsettledCreditReversalIds?: string[];
  reversalChurnAlert?: boolean;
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

export function canonicalizeJson(value: unknown): unknown {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(canonicalizeJson);
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(value as Record<string, unknown>).sort()) {
    const v = (value as Record<string, unknown>)[key];
    if (v !== undefined) sorted[key] = canonicalizeJson(v);
  }
  return sorted;
}

export function sha256Hex(obj: unknown): string {
  const serialized = JSON.stringify(canonicalizeJson(obj));
  return crypto.createHash("sha256").update(serialized ?? "null", "utf8").digest("hex");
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

const LEDGER_PAGE_SIZE = 1000;
const LEDGER_MAX_PAGES = 50; // Up to 50,000 chained records per project without silent PostgREST truncation

async function fetchAllClaimRows(
  supabase: ReturnType<typeof getAdminSupabase>,
  namespace: string,
  prefix: string
): Promise<{ data: Array<{ claim_key: string; metadata: unknown }>; error: { message: string } | null }> {
  const allRows: Array<{ claim_key: string; metadata: unknown }> = [];
  for (let page = 0; page < LEDGER_MAX_PAGES; page++) {
    const from = page * LEDGER_PAGE_SIZE;
    const to = from + LEDGER_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from("v2_document_claims")
      .select("claim_key, metadata")
      .eq("namespace", namespace)
      .ilike("claim_key", prefix)
      .order("claim_key", { ascending: true })
      .range(from, to);
    if (error) return { data: allRows, error };
    const batch = (data || []) as Array<{ claim_key: string; metadata: unknown }>;
    allRows.push(...batch);
    if (batch.length < LEDGER_PAGE_SIZE) break;
  }
  return { data: allRows, error: null };
}

export async function loadProjectLedgerSnapshot(projectId: string): Promise<{
  snapshot: ProjectLedgerSnapshot;
  dbQueryLatencyMs: number;
}> {
  const t0 = Date.now();
  const supabase = getAdminSupabase();
  const prefix = `${projectId.toLowerCase()}:ledger:%`;
  const fieldNcrPrefix = `${projectId.toLowerCase()}:field:ncr:%`;

  const [{ data: claimRows, error: claimErr }, { data: ncrRows }, { data: fieldNcrRows }] = await Promise.all([
    fetchAllClaimRows(supabase, LEDGER_NAMESPACE, prefix),
    supabase
      .from("ncr_escrow_gates")
      .select("ncr_id, withholding_lien_inr")
      .ilike("project_id", projectId)
      .eq("gate_status", "LOCKED")
      .range(0, LEDGER_PAGE_SIZE - 1),
    fetchAllClaimRows(supabase, "v2_field_register", fieldNcrPrefix),
  ]);

  if (claimErr) throw new Error(`Ledger query failed: ${claimErr.message}`);

  const entries: LedgerEntryMetadata[] = (claimRows || [])
    .map((r: any) => r?.metadata as LedgerEntryMetadata)
    .filter((m): m is LedgerEntryMetadata => Boolean(m && typeof m.seq === "number"))
    .sort((a, b) => a.seq - b.seq);

  // Track resolved holds AND append-only compensating reversals (REINSTATE_ENTRY removes from reversed set)
  const resolvedIds = new Set<string>();
  const reversedIds = computeEffectiveReversedEntryIds(entries);
  const settledCreditReversalIds = new Set<string>();
  for (const e of entries) {
    if (e.entryType === "RA_BILL" && !reversedIds.has(e.entryId)) {
      const ra = e.payload as RaBillCascadeResult;
      for (const id of ra?.summary?.settledReversalEntryIds || []) settledCreditReversalIds.add(id);
    }
  }
  let pendingCreditAdjustmentsInr = 0;
  const unsettledCreditReversalIds: string[] = [];
  const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
  let recentReversalCount = 0;
  for (const e of entries) {
    if (e.entryType === "HOLD_RESOLUTION" && !reversedIds.has(e.entryId)) {
      const p = e.payload as { resolvedHoldEntryId?: string };
      if (p?.resolvedHoldEntryId) resolvedIds.add(p.resolvedHoldEntryId);
    }
    if (e.entryType === "REVERSAL_ENTRY" && !reversedIds.has(e.entryId)) {
      const p = e.payload as LedgerReversalPayload;
      if (Number(p?.postCertificationCreditInr) > 0 && !settledCreditReversalIds.has(e.entryId)) {
        pendingCreditAdjustmentsInr = round2(pendingCreditAdjustmentsInr + Number(p.postCertificationCreditInr));
        unsettledCreditReversalIds.push(e.entryId);
      }
      const ts = Date.parse(e.recordedAt);
      if (Number.isFinite(ts) && ts >= sevenDaysAgoMs) recentReversalCount += 1;
    }
  }

  // Aggregate active liens from ncr_escrow_gates, v2_field_register NCRs, and Clause 42 ledger holds
  const activeLiens: ActiveLienItem[] = [];
  const seenNcrHoldIds = new Set<string>();
  for (const ncr of ncrRows || []) {
    const amt = round2(Number((ncr as any).withholding_lien_inr) || 0);
    if (amt > 0) {
      const holdId = String((ncr as any).ncr_id || "NCR-LOCK");
      if (reversedIds.has(holdId) || resolvedIds.has(holdId)) continue;
      seenNcrHoldIds.add(holdId.toUpperCase());
      activeLiens.push({
        source: "NCR_ESCROW_GATE",
        holdId,
        reason: "Open NCR Escrow Gate Hold",
        amountInr: amt,
      });
    }
  }

  for (const row of fieldNcrRows || []) {
    const meta = (row as any)?.metadata as Record<string, unknown> | undefined;
    if (!meta) continue;
    const statusUpper = String(meta.status || "").trim().toUpperCase();
    const isOpen = statusUpper === "OPEN" || statusUpper === "";
    const amt = round2(Number(meta.withholdingInr) || 0);
    if (!isOpen || amt <= 0) continue;
    const holdId = String(meta.ncrNo || meta.id || "FIELD-NCR").trim();
    if (reversedIds.has(holdId) || resolvedIds.has(holdId)) continue;
    const scopedId = `${projectId.trim().toUpperCase()}-${holdId.toUpperCase()}`;
    if (seenNcrHoldIds.has(holdId.toUpperCase()) || seenNcrHoldIds.has(scopedId)) continue;
    seenNcrHoldIds.add(holdId.toUpperCase());
    seenNcrHoldIds.add(scopedId);
    activeLiens.push({
      source: "NCR_ESCROW_GATE",
      holdId,
      reason: `Open Field NCR (${String(meta.zoneOrElement || "Site Element")}): ${String(meta.summary || "Withholding Hold").slice(0, 60)}`,
      amountInr: amt,
    });
  }

  const cumulativeBoqQty: Record<string, number> = {};
  let latestRaBillNumber: string | null = null;

  for (const e of entries) {
    if (reversedIds.has(e.entryId)) continue;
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
    if (e.entryType === "FIELD_OFFLINE_CAPTURE" && !resolvedIds.has(e.entryId)) {
      const cap = e.payload as FieldOfflineCapturePayload;
      const lien = round2(Number(cap?.withholdingLienInr) || 0);
      if (cap?.captureType === "NCR_DEFECT" && lien > 0) {
        activeLiens.push({
          source: "OFFLINE_FIELD_NCR",
          holdId: e.entryId,
          reason: `Offline Field NCR (${cap.zoneRef}): ${cap.summary.slice(0, 60)}`,
          amountInr: lien,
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
      reversedEntryIds: Array.from(reversedIds),
      pendingCreditAdjustmentsInr,
      unsettledCreditReversalIds,
      reversalChurnAlert: recentReversalCount >= 3,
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
  const payloadSha256 = sha256Hex(params.payload);

  // Fast Path (O(1)): Single-round-trip Postgres atomic RPC with per-project row lock (zero 409 collisions)
  const { data: rpcEntry, error: rpcErr } = await supabase.rpc("append_project_ledger_atomic", {
    p_project_id: params.projectId,
    p_actor_id: params.actorId,
    p_actor_role: params.actorRole,
    p_entry_type: params.entryType,
    p_payload: params.payload,
    p_payload_sha256: payloadSha256,
    p_interlock_summary: params.interlockSummary ?? null,
  });

  if (!rpcErr && rpcEntry && typeof (rpcEntry as LedgerEntryMetadata).seq === "number") {
    const committed = rpcEntry as LedgerEntryMetadata;
    await publishProjectLedgerPulse(params.projectId, {
      kind: params.entryType === "REVERSAL_ENTRY" ? "REVERSAL_COMMIT" : "LEDGER_APPEND",
      seq: committed.seq,
      entryType: committed.entryType,
      entryId: committed.entryId,
    });
    return { entry: committed };
  }

  // Only fall back when the v6.9.0 RPC migration has not yet been applied in Supabase
  const rpcMissing =
    rpcErr &&
    (rpcErr.code === "42883" ||
      rpcErr.code === "PGRST202" ||
      /could not find the function|does not exist/i.test(rpcErr.message || ""));
  if (rpcErr && !rpcMissing) {
    throw new Error(`Atomic ledger RPC failed: ${rpcErr.message}`);
  }

  // Fallback Path (O(1) tail lookup + bounded 3-attempt optimistic retry)
  const prefix = `${params.projectId.toLowerCase()}:ledger:%`;
  let lastAttemptEntry: LedgerEntryMetadata | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: tailRows, error: tailErr } = await supabase
      .from("v2_document_claims")
      .select("metadata")
      .eq("namespace", LEDGER_NAMESPACE)
      .like("claim_key", prefix)
      .order("claim_key", { ascending: false })
      .limit(1);

    if (tailErr) throw new Error(`Ledger tail lookup failed: ${tailErr.message}`);

    const tailMeta = (tailRows?.[0]?.metadata as LedgerEntryMetadata | undefined) || null;
    const nextSeq = tailMeta && typeof tailMeta.seq === "number" ? tailMeta.seq + 1 : 1;
    const prevHash = tailMeta?.chainSha256 || GENESIS_HASH;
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
    lastAttemptEntry = entry;

    const claimKey = `${params.projectId.toLowerCase()}:ledger:${String(nextSeq).padStart(6, "0")}`;
    const { error } = await supabase.from("v2_document_claims").insert({
      namespace: LEDGER_NAMESPACE,
      claim_key: claimKey,
      owner_signature: `${params.actorId}:${params.actorRole}:${chainSha256.slice(0, 16)}`,
      metadata: entry,
    });

    if (!error) {
      await publishProjectLedgerPulse(params.projectId, {
        kind: params.entryType === "REVERSAL_ENTRY" ? "REVERSAL_COMMIT" : "LEDGER_APPEND",
        seq: entry.seq,
        entryType: entry.entryType,
        entryId: entry.entryId,
      });
      return { entry };
    }

    if (error.code === "23505" || /duplicate key|unique constraint/i.test(error.message || "")) {
      await new Promise((r) => setTimeout(r, 25 + attempt * 35));
      continue;
    }
    throw new Error(`Ledger persist failed: ${error.message}`);
  }

  return { entry: lastAttemptEntry!, conflict: true };
}

export async function getLedgerEntryById(projectId: string, entryId: string): Promise<LedgerEntryMetadata | null> {
  const { snapshot } = await loadProjectLedgerSnapshot(projectId);
  return snapshot.entries.find((e) => e.entryId === entryId) || null;
}


export const OFFLINE_DEDUP_NAMESPACE = "v2_offline_dedup";
export const MAX_OFFLINE_SURVIVAL_HOURS = 168; // 7 days (exceeds 72h KPI-5 target)

export function computeOfflineCaptureCanonicalHash(input: {
  clientEventId: string;
  captureType: OfflineCaptureType;
  capturedAtIso: string;
  zoneRef: string;
  summary: string;
  withholdingLienInr?: number;
}): string {
  return sha256Hex({
    clientEventId: String(input.clientEventId || "").trim(),
    captureType: String(input.captureType || "DPR_SHIFT").trim().toUpperCase(),
    capturedAtIso: String(input.capturedAtIso || "").trim(),
    zoneRef: String(input.zoneRef || "").trim(),
    summary: String(input.summary || "").trim(),
    withholdingLienInr: round2(Math.max(0, Number(input.withholdingLienInr) || 0)),
  });
}

export async function ingestOfflineFieldBatch(params: {
  projectId: string;
  actorId: string;
  actorRole: string;
  events: OfflineFieldCaptureInput[];
}): Promise<{
  acceptedCount: number;
  duplicateCount: number;
  maxOfflineAgeHours: number;
  newLiensCreatedInr: number;
  results: Array<{
    clientEventId: string;
    status: "ACCEPTED" | "DUPLICATE_IGNORED";
    ledgerEntryId?: string;
    chainSha256?: string;
    offlineAgeHours: number;
  }>;
  syncLatencyMs: number;
}> {
  const t0 = Date.now();
  const events = Array.isArray(params.events) ? params.events : [];
  if (events.length === 0) throw new Error("Provide at least one queued capture under 'events[]'.");
  if (events.length > 50) throw new Error("Maximum 50 offline captures per sync batch.");

  const nowMs = Date.now();
  const syncedAtIso = new Date(nowMs).toISOString();
  const allowedTypes = new Set<OfflineCaptureType>(["DPR_SHIFT", "MB_MEASUREMENT", "NCR_DEFECT", "SAFETY_OBSERVATION"]);

  // 1) Validate every event + verify optional WebCrypto clientPayloadSha256 before writing anything
  const validated = events.map((ev, idx) => {
    const clientEventId = String(ev.clientEventId || "").trim();
    if (!clientEventId || clientEventId.length < 4 || clientEventId.length > 96) {
      throw new Error(`Event #${idx + 1} has invalid clientEventId.`);
    }
    const captureType = String(ev.captureType || "DPR_SHIFT").trim().toUpperCase() as OfflineCaptureType;
    if (!allowedTypes.has(captureType)) {
      throw new Error(`Event '${clientEventId}' has unsupported captureType '${captureType}'.`);
    }
    const capturedMs = Date.parse(String(ev.capturedAtIso || ""));
    if (!Number.isFinite(capturedMs)) {
      throw new Error(`Event '${clientEventId}' has invalid capturedAtIso timestamp.`);
    }
    if (capturedMs - nowMs > 15 * 60 * 1000) {
      throw new Error(`Event '${clientEventId}' timestamp is more than 15 minutes in the future.`);
    }
    const offlineAgeHours = round2(Math.max(0, (nowMs - capturedMs) / (1000 * 60 * 60)));
    if (offlineAgeHours > MAX_OFFLINE_SURVIVAL_HOURS) {
      throw new Error(`Event '${clientEventId}' exceeds ${MAX_OFFLINE_SURVIVAL_HOURS}h offline retention window.`);
    }
    const zoneRef = String(ev.zoneRef || "GENERAL-SITE").trim();
    const summary = String(ev.summary || "").trim();
    if (!summary) throw new Error(`Event '${clientEventId}' requires a non-empty summary.`);
    const withholdingLienInr = captureType === "NCR_DEFECT" ? round2(Math.max(0, Number(ev.withholdingLienInr) || 0)) : 0;

    const expectedClientHash = computeOfflineCaptureCanonicalHash({
      clientEventId,
      captureType,
      capturedAtIso: String(ev.capturedAtIso).trim(),
      zoneRef,
      summary,
      withholdingLienInr,
    });
    if (ev.clientPayloadSha256 && ev.clientPayloadSha256.trim().toLowerCase() !== expectedClientHash) {
      const err = new Error(`PAYLOAD_HASH_MISMATCH: Offline capture '${clientEventId}' failed SHA-256 integrity check.`);
      (err as Error & { code?: string }).code = "PAYLOAD_HASH_MISMATCH";
      throw err;
    }

    return {
      clientEventId,
      captureType,
      capturedAtIso: String(ev.capturedAtIso).trim(),
      offlineAgeHours,
      zoneRef,
      summary,
      metrics: ev.metrics && typeof ev.metrics === "object" ? ev.metrics : {},
      gpsLat: typeof ev.gpsLat === "number" && Number.isFinite(ev.gpsLat) ? round3(ev.gpsLat) : null,
      gpsLng: typeof ev.gpsLng === "number" && Number.isFinite(ev.gpsLng) ? round3(ev.gpsLng) : null,
      withholdingLienInr,
      deviceId: String(ev.deviceId || "PWA-FIELD-DEVICE").trim().slice(0, 64),
      clientPayloadSha256: expectedClientHash,
    };
  });

  // 2) Atomically claim dedup keys in parallel (Postgres 23505 prevents duplicate replay on flaky 4G)
  const supabase = getAdminSupabase();
  const dedupChecks = await Promise.all(
    validated.map(async (v) => {
      const safeId = v.clientEventId.toLowerCase().replace(/[^a-z0-9._:-]/g, "_");
      const dedupKey = `${params.projectId.toLowerCase()}:offline:${safeId}`;
      const { error } = await supabase.from("v2_document_claims").insert({
        namespace: OFFLINE_DEDUP_NAMESPACE,
        claim_key: dedupKey,
        owner_signature: `${params.actorId}:${params.actorRole}:${v.clientPayloadSha256.slice(0, 16)}`,
        metadata: {
          clientEventId: v.clientEventId,
          captureType: v.captureType,
          capturedAtIso: v.capturedAtIso,
          syncedAtIso,
          offlineAgeHours: v.offlineAgeHours,
          clientPayloadSha256: v.clientPayloadSha256,
        },
      });
      if (!error) return { item: v, claimed: true };
      if (error.code === "23505" || /duplicate key|unique constraint/i.test(error.message || "")) {
        return { item: v, claimed: false };
      }
      throw new Error(`Offline dedup claim failed for '${v.clientEventId}': ${error.message}`);
    })
  );

  const newlyClaimed = dedupChecks.filter((d) => d.claimed).map((d) => d.item);
  const resultsMap = new Map<
    string,
    { clientEventId: string; status: "ACCEPTED" | "DUPLICATE_IGNORED"; ledgerEntryId?: string; chainSha256?: string; offlineAgeHours: number }
  >();

  for (const d of dedupChecks) {
    if (!d.claimed) {
      resultsMap.set(d.item.clientEventId, {
        clientEventId: d.item.clientEventId,
        status: "DUPLICATE_IGNORED",
        offlineAgeHours: d.item.offlineAgeHours,
      });
    }
  }

  let newLiensCreatedInr = 0;

  // 3) Chain all newly claimed offline events into v2_commercial_ledger in a single batch insert
  if (newlyClaimed.length > 0) {
    const { snapshot } = await loadProjectLedgerSnapshot(params.projectId);
    let seq = snapshot.entries.length > 0 ? snapshot.entries[snapshot.entries.length - 1].seq : 0;
    let prevHash = snapshot.chainVerification.headSha256;

    const insertRows: Array<{
      namespace: string;
      claim_key: string;
      owner_signature: string;
      metadata: LedgerEntryMetadata;
    }> = [];

    for (const v of newlyClaimed) {
      seq += 1;
      const payload: FieldOfflineCapturePayload = {
        engine: "QUADILLAR_OFFLINE_PWA_SYNC_V1",
        clientEventId: v.clientEventId,
        captureType: v.captureType,
        capturedAtIso: v.capturedAtIso,
        syncedAtIso,
        offlineAgeHours: v.offlineAgeHours,
        zoneRef: v.zoneRef,
        summary: v.summary,
        metrics: v.metrics,
        gpsLat: v.gpsLat,
        gpsLng: v.gpsLng,
        withholdingLienInr: v.withholdingLienInr,
        deviceId: v.deviceId,
        clientPayloadSha256: v.clientPayloadSha256,
      };
      const payloadSha256 = sha256Hex(payload);
      const chainSha256 = sha256Hex({
        projectId: params.projectId,
        seq,
        entryType: "FIELD_OFFLINE_CAPTURE",
        prevChainSha256: prevHash,
        payloadSha256,
      });
      const entryId = `LDG-${String(seq).padStart(4, "0")}-${chainSha256.slice(0, 8).toUpperCase()}`;
      const entry: LedgerEntryMetadata = {
        entryId,
        projectId: params.projectId,
        seq,
        entryType: "FIELD_OFFLINE_CAPTURE",
        recordedAt: syncedAtIso,
        recordedByActorId: params.actorId,
        recordedByRole: params.actorRole,
        prevChainSha256: prevHash,
        payloadSha256,
        chainSha256,
        payload,
      };

      insertRows.push({
        namespace: LEDGER_NAMESPACE,
        claim_key: `${params.projectId.toLowerCase()}:ledger:${String(seq).padStart(6, "0")}`,
        owner_signature: `${params.actorId}:${params.actorRole}:${chainSha256.slice(0, 16)}`,
        metadata: entry,
      });

      if (v.captureType === "NCR_DEFECT" && v.withholdingLienInr > 0) {
        newLiensCreatedInr = round2(newLiensCreatedInr + v.withholdingLienInr);
      }

      resultsMap.set(v.clientEventId, {
        clientEventId: v.clientEventId,
        status: "ACCEPTED",
        ledgerEntryId: entryId,
        chainSha256,
        offlineAgeHours: v.offlineAgeHours,
      });

      prevHash = chainSha256;
    }

    const { error: batchErr } = await supabase.from("v2_document_claims").insert(insertRows);
    if (batchErr) {
      throw new Error(`Ledger batch append failed: ${batchErr.message}`);
    }
  }

  const orderedResults = validated.map((v) => resultsMap.get(v.clientEventId)!);
  const maxOfflineAgeHours = validated.reduce((m, v) => Math.max(m, v.offlineAgeHours), 0);

  return {
    acceptedCount: newlyClaimed.length,
    duplicateCount: validated.length - newlyClaimed.length,
    maxOfflineAgeHours,
    newLiensCreatedInr,
    results: orderedResults,
    syncLatencyMs: Math.max(1, Date.now() - t0),
  };
}


export function computeEffectiveReversedEntryIds(entries: LedgerEntryMetadata[]): Set<string> {
  const reversed = new Set<string>();
  for (const e of entries) {
    if (e.entryType === "REVERSAL_ENTRY") {
      const p = e.payload as Partial<LedgerReversalPayload>;
      if (p?.targetEntryId) reversed.add(p.targetEntryId);
    } else if (e.entryType === "REINSTATE_ENTRY") {
      const p = e.payload as Partial<LedgerReinstatePayload>;
      if (p?.reinstatedEntryId) reversed.delete(p.reinstatedEntryId);
      if (p?.targetReversalEntryId) reversed.add(p.targetReversalEntryId);
    }
  }
  return reversed;
}

export function replayProjectLedgerSnapshot(params: {
  projectId: string;
  entries: LedgerEntryMetadata[];
  externalActiveLiens?: ActiveLienItem[];
  nowIso?: string;
}): ProjectLedgerSnapshot {
  const entries = [...params.entries].sort((a, b) => a.seq - b.seq);
  const reversedIds = computeEffectiveReversedEntryIds(entries);
  const resolvedIds = new Set<string>();
  const settledCreditReversalIds = new Set<string>();
  for (const e of entries) {
    if (e.entryType === "RA_BILL" && !reversedIds.has(e.entryId)) {
      const ra = e.payload as RaBillCascadeResult;
      for (const id of ra?.summary?.settledReversalEntryIds || []) settledCreditReversalIds.add(id);
    }
  }
  let pendingCreditAdjustmentsInr = 0;
  const unsettledCreditReversalIds: string[] = [];
  const nowMs = params.nowIso ? Date.parse(params.nowIso) : Date.now();
  const sevenDaysAgoMs = nowMs - 7 * 24 * 60 * 60 * 1000;
  let recentReversalCount = 0;

  for (const e of entries) {
    if (e.entryType === "HOLD_RESOLUTION" && !reversedIds.has(e.entryId)) {
      const p = e.payload as { resolvedHoldEntryId?: string };
      if (p?.resolvedHoldEntryId) resolvedIds.add(p.resolvedHoldEntryId);
    }
    if (e.entryType === "REVERSAL_ENTRY" && !reversedIds.has(e.entryId)) {
      const p = e.payload as Partial<LedgerReversalPayload>;
      if (Number(p?.postCertificationCreditInr) > 0 && !settledCreditReversalIds.has(e.entryId)) {
        pendingCreditAdjustmentsInr = round2(pendingCreditAdjustmentsInr + Number(p.postCertificationCreditInr));
        unsettledCreditReversalIds.push(e.entryId);
      }
      const ts = Date.parse(e.recordedAt);
      if (Number.isFinite(ts) && ts >= sevenDaysAgoMs) recentReversalCount += 1;
    }
  }

  const activeLiens: ActiveLienItem[] = (params.externalActiveLiens || [])
    .filter((l) => l && l.holdId && !reversedIds.has(l.holdId) && !resolvedIds.has(l.holdId) && l.amountInr > 0)
    .map((l) => ({ ...l, amountInr: round2(l.amountInr) }));

  const cumulativeBoqQty: Record<string, number> = {};
  let latestRaBillNumber: string | null = null;

  for (const e of entries) {
    if (reversedIds.has(e.entryId)) continue;
    if (e.entryType === "CLAUSE42_AUDIT" && !resolvedIds.has(e.entryId)) {
      const c42 = e.payload as Clause42ReconciliationResult;
      const rec = round2(c42?.totals?.totalCommercialRecoveryInr || 0);
      if (rec > 0) {
        activeLiens.push({ source: "CLAUSE42_LEDGER", holdId: e.entryId, reason: `CPWD Clause 42 (${c42.totals.overallVerdict})`, amountInr: rec });
      }
    }
    if (e.entryType === "FIELD_OFFLINE_CAPTURE" && !resolvedIds.has(e.entryId)) {
      const cap = e.payload as FieldOfflineCapturePayload;
      const lien = round2(Number(cap?.withholdingLienInr) || 0);
      if (cap?.captureType === "NCR_DEFECT" && lien > 0) {
        activeLiens.push({ source: "OFFLINE_FIELD_NCR", holdId: e.entryId, reason: `Offline Field NCR (${cap.zoneRef}): ${cap.summary.slice(0, 60)}`, amountInr: lien });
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
  return {
    projectId: params.projectId,
    entryCount: entries.length,
    entries,
    activeLiens,
    totalActiveLienInr,
    cumulativeBoqQty,
    latestRaBillNumber,
    reversedEntryIds: Array.from(reversedIds),
    pendingCreditAdjustmentsInr,
    unsettledCreditReversalIds,
    reversalChurnAlert: recentReversalCount >= 3,
    chainVerification,
    kpiSnapshot: {
      causalityInterlockActive: true,
      cumulativeBillingDriftPct: 0,
      chainCoveragePct: entries.length === 0 ? 100 : chainVerification.valid ? 100 : 0,
      statutoryExportFormats: ["PDF_BSA63", "XLSX_OPENXML", "TALLY_PRIME_XML"],
    },
  };
}
