import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";

export interface MilestoneSyncResult {
  updated: boolean;
  milestoneId?: string;
  sequenceLabel?: string;
  title?: string;
  previousStatus?: string;
  nextStatus?: string;
  gateName?: string;
  financialConditionCleared?: boolean;
  reason?: string;
}

interface MilestoneRow {
  id: string;
  project_id: string;
  sequence_number: number;
  sequence_label: string;
  title: string;
  work_scope?: string | null;
  status: "IN_PROGRESS" | "READY_FOR_SUBMISSION" | "SUBMITTED" | "CERTIFIED_RELEASED";
  hold_gates?: Array<Record<string, unknown>> | null;
  financial_condition_cleared?: boolean;
}

function formatInrCompact(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `₹${safe.toLocaleString("en-IN")}`;
}

function pickTargetMilestone(
  rows: MilestoneRow[],
  ifcClass: string,
  zoneId: string,
  windLatchActive: boolean
): MilestoneRow | null {
  if (!rows.length) return null;
  const active = rows.filter((r) => r.status !== "CERTIFIED_RELEASED");
  const pool = active.length > 0 ? active : rows;
  const zoneUpper = (zoneId || "").toUpperCase();

  // 1. Crane wind lockout or L4 slab/wall defect -> MS-04 (Typical Floor Slabs L4-L6)
  if (
    windLatchActive ||
    ifcClass === "IfcSlab" ||
    ifcClass === "IfcWall" ||
    zoneUpper.includes("SLAB") ||
    zoneUpper.includes("WALL")
  ) {
    const slabMatch = pool.find((r) =>
      /(slab|l4|l6|facade|ms-04)/i.test(`${r.sequence_label} ${r.title}`)
    );
    if (slabMatch) return slabMatch;
  }

  // 2. Primary Structural Girder / IfcBeam -> MS-03
  if (ifcClass === "IfcBeam" || zoneUpper.includes("TG03") || zoneUpper.includes("STRUCT-G03")) {
    const girderMatch = pool.find((r) =>
      /(tg-03|girder|level 3|ms-03)/i.test(`${r.sequence_label} ${r.title}`)
    );
    if (girderMatch) return girderMatch;
  }

  // 3. Raft / Footing -> MS-01 only if still active; otherwise latest active milestone
  if (ifcClass === "IfcFooting" || zoneUpper.includes("RAFT")) {
    const raftMatch = active.find((r) => /(raft|foundation|ms-01)/i.test(`${r.sequence_label} ${r.title}`));
    if (raftMatch) return raftMatch;
  }

  // Default: highest-sequence active milestone
  return pool[pool.length - 1];
}

export async function syncMilestoneFromVoiceGrounding(params: {
  rawProjectId: string;
  ifcClass: string;
  zoneId: string;
  httpStatus: 200 | 422;
  recommendedEscrowHoldInr: number;
  discrepancyCodes: string[];
  windLatchActive: boolean;
  latchedWindMs: number;
  chainHash: string;
}): Promise<MilestoneSyncResult> {
  const admin = getSupabaseAdmin() as any;
  if (!admin) {
    return { updated: false, reason: "Supabase admin client unavailable" };
  }

  const candidateIds = Array.from(
    new Set([params.rawProjectId?.trim(), "GOMTI-NAGAR-PH1-FITOUT"].filter(Boolean))
  );

  let rows: MilestoneRow[] = [];
  for (const pid of candidateIds) {
    const { data, error } = await admin
      .from("governed_milestone_ledger")
      .select("id, project_id, sequence_number, sequence_label, title, work_scope, status, hold_gates, financial_condition_cleared")
      .eq("project_id", pid)
      .order("sequence_number", { ascending: true });

    if (!error && Array.isArray(data) && data.length > 0) {
      rows = data as MilestoneRow[];
      break;
    }
  }

  const target = pickTargetMilestone(rows, params.ifcClass, params.zoneId, params.windLatchActive);
  if (!target) {
    return { updated: false, reason: `No milestone rows found for ${candidateIds.join(" / ")}` };
  }

  const shouldLock = params.httpStatus === 422 || params.windLatchActive;
  if (!shouldLock) {
    return {
      updated: false,
      milestoneId: target.id,
      sequenceLabel: target.sequence_label,
      title: target.title,
      previousStatus: target.status,
      nextStatus: target.status,
      financialConditionCleared: Boolean(target.financial_condition_cleared),
      reason: "Compliant voice report logged; fail-safe policy requires Director sign-off to release gates.",
    };
  }

  const existingGates = Array.isArray(target.hold_gates) ? [...target.hold_gates] : [];
  const primaryCode = params.windLatchActive
    ? `CRANE_WIND_LOCK_${params.latchedWindMs}MS`
    : params.discrepancyCodes[0] || "FIELD_VOICE_HOLD_422";
  const gateId = `field-voice-${primaryCode.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 32)}`;
  const holdSuffix =
    params.recommendedEscrowHoldInr > 0
      ? ` (${formatInrCompact(params.recommendedEscrowHoldInr)} Hold)`
      : "";
  const gateName = `Field Voice Hold: ${primaryCode.replace(/_/g, " ")}${holdSuffix}`;
  const shortHash = (params.chainHash || "BSA-SEC63").slice(0, 12);

  const newGate = {
    id: gateId,
    name: gateName,
    label: gateName,
    title: gateName,
    is_mandatory: true,
    status: "PENDING",
    verified_by: null,
    verified_at: null,
    spec_ref: `${params.zoneId} · ${params.ifcClass} · BSA ${shortHash}`,
  };

  let updatedGates = existingGates.map((g) => {
    if (
      params.windLatchActive &&
      /wind|is 875/i.test(String(g?.name || g?.label || g?.title || ""))
    ) {
      return { ...g, status: "PENDING", verified_by: null, verified_at: null };
    }
    return g;
  });

  const existingIdx = updatedGates.findIndex((g) => String(g?.id || "") === gateId);
  if (existingIdx >= 0) {
    updatedGates[existingIdx] = newGate;
  } else {
    updatedGates = [...updatedGates, newGate];
  }

  const nextStatus: MilestoneRow["status"] =
    target.status === "SUBMITTED" || target.status === "READY_FOR_SUBMISSION"
      ? "IN_PROGRESS"
      : target.status;

  const { error: updateErr } = await admin
    .from("governed_milestone_ledger")
    .update({
      hold_gates: updatedGates,
      financial_condition_cleared: false,
      status: nextStatus,
    })
    .eq("id", target.id);

  if (updateErr) {
    return {
      updated: false,
      milestoneId: target.id,
      sequenceLabel: target.sequence_label,
      title: target.title,
      reason: `DB update failed: ${updateErr.message}`,
    };
  }

  return {
    updated: true,
    milestoneId: target.id,
    sequenceLabel: target.sequence_label,
    title: target.title,
    previousStatus: target.status,
    nextStatus,
    gateName,
    financialConditionCleared: false,
  };
}
