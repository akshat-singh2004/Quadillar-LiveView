import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import { ensureProjectRowExists } from "@/lib/agents/hermes";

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
  ncrId: string | null;
  error?: string;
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
      ncrId: input.ncrId ?? null,
      error: "Supabase admin client not configured in environment.",
    };
  }

  const nowIso = new Date().toISOString();
  let resolvedProjectId = input.projectId;
  let persistedLedger = false;
  let persistedEscrowGate = false;
  const errors: string[] = [];

  try {
    resolvedProjectId = await ensureProjectRowExists(supabase, input.projectId);
  } catch (err) {
    errors.push(`project:${err instanceof Error ? err.message : "ensure_failed"}`);
  }

  // 1) Always append immutable audit trail into section_65b_audit_ledger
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
          withholding_lien_inr: Math.max(0, Math.round(Number(input.withholdingLienInr ?? 250000))),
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

  return {
    attempted: true,
    resolvedProjectId,
    persistedLedger,
    persistedEscrowGate,
    ncrId: effectiveNcrId,
    error: errors.length ? errors.join(" | ") : undefined,
  };
}
