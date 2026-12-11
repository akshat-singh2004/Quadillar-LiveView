import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import { ensureProjectRowExists } from "@/lib/agents/hermes";
import { appendGovernorEvent, type LedgerEventType } from "@/lib/repositories/eventLedgerRepo";

export interface GovernancePersistenceInput {
  projectId: string;
  governor: string;
  summary: string;
  evidenceSha256: string;
  lockEscrow?: boolean;
  ncrId?: string;
  bimZoneId?: string;
  bitId?: string;
  structuralElement?: string;
  concreteGrade?: string;
  isCodeClause?: string;
  withholdingLienInr?: number;
  blockingReason?: string;
}

export interface GovernancePersistenceResult {
  attempted: boolean;
  resolvedProjectId: string;
  persistedLedger: boolean;
  persistedEscrowGate: boolean;
  persistedChain?: boolean;
  chainSeq?: number | null;
  ncrId: string | null;
  error?: string;
}

function inferLedgerEventType(governor: string): LedgerEventType {
  if (/VOICE|SARVAM/i.test(governor)) return "VERNACULAR_GROUNDING";
  if (/LORAWAN|PLC|MATURITY/i.test(governor)) return "IOT_INTERLOCK";
  if (/ULIP|EWAY|VISION|NABL/i.test(governor)) return "TRIANGULATION_ALERT";
  if (/RAZORPAY|ESCROW/i.test(governor)) return "KINETIC_ACTION";
  return "STATE_MUTATION";
}

export async function persistGovernanceEvent(
  input: GovernancePersistenceInput
): Promise<GovernancePersistenceResult> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return {
      attempted: false,
      resolvedProjectId: input.projectId,
      persistedLedger: false,
      persistedEscrowGate: false,
      persistedChain: false,
      chainSeq: null,
      ncrId: input.ncrId ?? null,
      error: "Supabase admin client not configured in environment.",
    };
  }

  const nowIso = new Date().toISOString();
  const normalizedInputPid = String(input.projectId || '').trim().toLowerCase();
  let resolvedProjectId = normalizedInputPid;
  let persistedLedger = false;
  let persistedEscrowGate = false;
  let persistedChain = false;
  let chainSeq: number | null = null;
  const errors: string[] = [];

  try {
    resolvedProjectId = await ensureProjectRowExists(supabase, normalizedInputPid);
  } catch (err) {
    errors.push(`project:${err instanceof Error ? err.message : "ensure_failed"}`);
  }

  // 1) Append immutable audit row into section_65b_audit_ledger
  try {
    const { error } = await supabase.from("section_65b_audit_ledger").insert({
      project_id: resolvedProjectId,
      primary_governor: input.governor,
      synthesis_report: input.summary.slice(0, 1000),
      merkle_root_hash: input.evidenceSha256,
      timestamp: nowIso,
      notarized_by: "QUADILLAR-GOVERNANCE-OS",
    });
    if (error) errors.push(`ledger:${error.message}`);
    else persistedLedger = true;
  } catch (err) {
    errors.push(`ledger:${err instanceof Error ? err.message : "insert_failed"}`);
  }

  // 2) Lock ncr_escrow_gates if this governance audit requires a payment/work hold
  const effectiveNcrId = input.lockEscrow
    ? input.ncrId || `NCR-${input.governor.slice(0, 8)}-${Date.now().toString().slice(-6)}`
    : null;
  const lienInr = input.lockEscrow ? Math.max(0, Math.round(Number(input.withholdingLienInr ?? 250000))) : 0;

  if (input.lockEscrow && effectiveNcrId) {
    try {
      const { error } = await supabase.from("ncr_escrow_gates").upsert(
        {
          ncr_id: effectiveNcrId,
          project_id: resolvedProjectId,
          bim_zone_id: input.bimZoneId || "BIT-3-CORE",
          bit_id: input.bitId || "BIT-3",
          structural_element: input.structuralElement || "Governed Structural Element",
          concrete_grade: input.concreteGrade || "M30",
          is_code_clause: input.isCodeClause || "IS 456:2000 / Governance OS",
          gate_status: "LOCKED",
          withholding_lien_inr: lienInr,
          blocking_reason: (input.blockingReason || input.summary).slice(0, 1000),
          core_readings_mpa: null,
          verified_mean_mpa: null,
          lab_certificate_ref: null,
          remediation_65b_hash: input.evidenceSha256,
          updated_at: nowIso,
        },
        { onConflict: "ncr_id" }
      );
      if (error) errors.push(`escrow:${error.message}`);
      else persistedEscrowGate = true;
    } catch (err) {
      errors.push(`escrow:${err instanceof Error ? err.message : "upsert_failed"}`);
    }
  }

  // 3) Seal into cryptographic prev_hash -> chain_hash ledger (governor_events) verified by /api/audit/verify-chain
  try {
    const chainRes = await appendGovernorEvent({
      projectId: resolvedProjectId,
      eventType: inferLedgerEventType(input.governor),
      actor: input.governor,
      source: "governance-os",
      mode: input.lockEscrow ? "escrow_hold" : "audit_cleared",
      httpStatus: input.lockEscrow ? 409 : 200,
      frozenInr: lienInr,
      netReleaseInr: 0,
      violationCount: input.lockEscrow ? 1 : 0,
      diffJson: {
        governor: input.governor,
        bitId: input.bitId ?? null,
        bimZoneId: input.bimZoneId ?? null,
        ncrId: effectiveNcrId,
        summary: input.summary.slice(0, 400),
      },
      snapshotHash: input.evidenceSha256,
      recordedAtUtc: nowIso,
    });
    persistedChain = chainRes.storageMode === "supabase";
    chainSeq = chainRes.event?.seq ?? null;
  } catch (err) {
    errors.push(`chain:${err instanceof Error ? err.message : "append_failed"}`);
  }

  return {
    attempted: true,
    resolvedProjectId,
    persistedLedger,
    persistedEscrowGate,
    persistedChain,
    chainSeq,
    ncrId: effectiveNcrId,
    error: errors.length ? errors.join(" | ") : undefined,
  };
}
