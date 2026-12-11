import crypto from "node:crypto";

export type ScaleTier = "HOME_VILLA" | "COMMERCIAL_MIDRISE" | "MEGA_EPC";

export type CollaboratorRole =
  | "HOMEOWNER"
  | "ARCHITECT"
  | "SEOR"
  | "MEP_ENGINEER"
  | "QS_FINANCE"
  | "CONTRACTOR"
  | "SUPERVISOR";

export type GateType =
  | "GFC_DRAWING_FREEZE"
  | "FOUNDATION_PLINTH"
  | "PRE_POUR_STEEL"
  | "CONCRETE_QUALITY"
  | "MASONRY_PLASTER"
  | "CONCEALED_MEP_WATERPROOF"
  | "MATERIAL_FINISH_SPEC"
  | "VARIATION_EXTRA_WORK"
  | "HANDOVER_DLP_WARRANTY"
  | "STAGE_PAYMENT_RELEASE";

export type GateStatus =
  | "PENDING_SUBMISSION"
  | "IN_REVIEW"
  | "REJECTED_REMEDIATION"
  | "APPROVED";

export interface GateAuthorityRule {
  gateType: GateType;
  allowedSubmitters: CollaboratorRole[];
  requiredApproverRoles: CollaboratorRole[];
  lifeSafetyLocked: boolean;
  ownerCanOverride: boolean;
  description: string;
}

export const GATE_AUTHORITY_MATRIX: Record<GateType, GateAuthorityRule> = {
  GFC_DRAWING_FREEZE: {
    gateType: "GFC_DRAWING_FREEZE",
    allowedSubmitters: ["ARCHITECT", "SEOR"],
    requiredApproverRoles: ["SEOR"],
    lifeSafetyLocked: true,
    ownerCanOverride: false,
    description: "Only licensed Architect/SEOR can freeze Good-For-Construction drawings.",
  },
  FOUNDATION_PLINTH: {
    gateType: "FOUNDATION_PLINTH",
    allowedSubmitters: ["CONTRACTOR", "SUPERVISOR"],
    requiredApproverRoles: ["SEOR"],
    lifeSafetyLocked: true,
    ownerCanOverride: false,
    description: "Life-safety lock: Only Structural Engineer (SEOR) can verify excavation, footing rebar & plinth.",
  },
  PRE_POUR_STEEL: {
    gateType: "PRE_POUR_STEEL",
    allowedSubmitters: ["CONTRACTOR", "SUPERVISOR"],
    requiredApproverRoles: ["SEOR"],
    lifeSafetyLocked: true,
    ownerCanOverride: false,
    description: "Life-safety lock: Only Structural Engineer (SEOR) can approve steel before concrete pour.",
  },
  CONCRETE_QUALITY: {
    gateType: "CONCRETE_QUALITY",
    allowedSubmitters: ["CONTRACTOR", "SUPERVISOR"],
    requiredApproverRoles: ["SEOR"],
    lifeSafetyLocked: true,
    ownerCanOverride: false,
    description: "Life-safety lock: Only Structural Engineer (SEOR) can clear concrete strength & deshuttering.",
  },
  MASONRY_PLASTER: {
    gateType: "MASONRY_PLASTER",
    allowedSubmitters: ["CONTRACTOR", "SUPERVISOR"],
    requiredApproverRoles: ["ARCHITECT"],
    lifeSafetyLocked: false,
    ownerCanOverride: false,
    description: "Design geometry lock: Only Principal Architect verifies wall alignment, lintels & openings.",
  },
  CONCEALED_MEP_WATERPROOF: {
    gateType: "CONCEALED_MEP_WATERPROOF",
    allowedSubmitters: ["CONTRACTOR", "SUPERVISOR"],
    requiredApproverRoles: ["MEP_ENGINEER"],
    lifeSafetyLocked: true,
    ownerCanOverride: false,
    description: "Point-of-no-return lock: Only MEP Engineer clears concealed plumbing pressure & 48h waterproofing ponding.",
  },
  MATERIAL_FINISH_SPEC: {
    gateType: "MATERIAL_FINISH_SPEC",
    allowedSubmitters: ["CONTRACTOR", "SUPERVISOR"],
    requiredApproverRoles: ["ARCHITECT", "HOMEOWNER"],
    lifeSafetyLocked: false,
    ownerCanOverride: false,
    description: "Dual sign-off: Architect verifies specification compliance; Owner approves finish quality.",
  },
  VARIATION_EXTRA_WORK: {
    gateType: "VARIATION_EXTRA_WORK",
    allowedSubmitters: ["CONTRACTOR"],
    requiredApproverRoles: ["ARCHITECT", "HOMEOWNER"],
    lifeSafetyLocked: false,
    ownerCanOverride: false,
    description: "Anti-surprise-bill lock: Requires consultant rate check AND Owner budget approval before execution.",
  },
  HANDOVER_DLP_WARRANTY: {
    gateType: "HANDOVER_DLP_WARRANTY",
    allowedSubmitters: ["CONTRACTOR", "SUPERVISOR"],
    requiredApproverRoles: ["ARCHITECT", "HOMEOWNER"],
    lifeSafetyLocked: false,
    ownerCanOverride: false,
    description: "Final snag-free handover & 5% Defect Liability Period (DLP) warranty retention release.",
  },
  STAGE_PAYMENT_RELEASE: {
    gateType: "STAGE_PAYMENT_RELEASE",
    allowedSubmitters: ["CONTRACTOR", "QS_FINANCE", "HOMEOWNER"],
    requiredApproverRoles: ["QS_FINANCE"],
    lifeSafetyLocked: true,
    ownerCanOverride: false,
    description: "Deterministic escrow release unlocked strictly after required technical gates pass.",
  },
};

export interface StageGateRecord {
  gate_id: string;
  project_id: string;
  stage_order: number;
  stage_name: string;
  gate_type: GateType;
  title: string;
  layman_summary: string;
  required_approver_roles: string[];
  owner_can_override: boolean;
  is_optional_variation: boolean;
  requires_drawing_code: string | null;
  active_drawing_sha256: string | null;
  stage_payout_inr: number;
  status: GateStatus;
  submission_actor_id: string | null;
  submission_proof_json: Record<string, unknown>;
  submission_sha256: string | null;
  rejection_reason: string | null;
  remediation_count: number;
  approved_by_roles: string[];
  approved_by_actors: Array<{ actorId: string; role: string; signedAtUtc: string }>;
  updated_at?: string;
}

export function sha256Canonical(payload: unknown): string {
  return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

export function buildDefaultStageGates(
  projectId: string,
  scaleTier: ScaleTier,
  contractValueInr = 0
): Omit<StageGateRecord, "updated_at">[] {
  const pid = projectId.trim().toLowerCase();
  const isHome = scaleTier === "HOME_VILLA";
  const baseVal = Number.isFinite(contractValueInr) && contractValueInr > 0 ? contractValueInr : 0;

  return [
    {
      gate_id: `${pid}:g0-gfc-struct`,
      project_id: pid,
      stage_order: 0,
      stage_name: "Stage 0 — Blueprint & Drawing Freeze",
      gate_type: "GFC_DRAWING_FREEZE",
      title: "Official Structural Blueprint Freeze (STR-S1)",
      layman_summary: "Locks the approved construction blueprint so no site team builds from an outdated file.",
      required_approver_roles: ["SEOR"],
      owner_can_override: false,
      is_optional_variation: false,
      requires_drawing_code: "STR-S1",
      active_drawing_sha256: null,
      stage_payout_inr: 0,
      status: "PENDING_SUBMISSION",
      submission_actor_id: null,
      submission_proof_json: {},
      submission_sha256: null,
      rejection_reason: null,
      remediation_count: 0,
      approved_by_roles: [],
      approved_by_actors: [],
    },
    {
      gate_id: `${pid}:g1-foundation`,
      project_id: pid,
      stage_order: 1,
      stage_name: "Stage 1 — Foundation & Plinth",
      gate_type: "FOUNDATION_PLINTH",
      title: "Excavation Depth, Footing Rebar & Plinth Beam Lock",
      layman_summary: "Structural Engineer verifies foundation depth, anti-termite work, and footing steel before backfilling.",
      required_approver_roles: ["SEOR"],
      owner_can_override: false,
      is_optional_variation: false,
      requires_drawing_code: "STR-S1",
      active_drawing_sha256: null,
      stage_payout_inr: Math.round(baseVal * 0.20),
      status: "PENDING_SUBMISSION",
      submission_actor_id: null,
      submission_proof_json: {},
      submission_sha256: null,
      rejection_reason: null,
      remediation_count: 0,
      approved_by_roles: [],
      approved_by_actors: [],
    },
    {
      gate_id: `${pid}:g2-slab-steel`,
      project_id: pid,
      stage_order: 2,
      stage_name: "Stage 2 — Primary Structure & Slab",
      gate_type: "PRE_POUR_STEEL",
      title: isHome
        ? "Structural Steel, Cover Blocks & Shuttering Pre-Pour Check"
        : "Primary Reinforcement & Pre-Pour Verification",
      layman_summary: "Structural Engineer verifies steel placement and spacing before concrete is poured.",
      required_approver_roles: ["SEOR"],
      owner_can_override: false,
      is_optional_variation: false,
      requires_drawing_code: "STR-S1",
      active_drawing_sha256: null,
      stage_payout_inr: Math.round(baseVal * 0.25),
      status: "PENDING_SUBMISSION",
      submission_actor_id: null,
      submission_proof_json: {},
      submission_sha256: null,
      rejection_reason: null,
      remediation_count: 0,
      approved_by_roles: [],
      approved_by_actors: [],
    },
    {
      gate_id: `${pid}:g3-masonry`,
      project_id: pid,
      stage_order: 3,
      stage_name: "Stage 3 — Masonry, Lintels & Openings",
      gate_type: "MASONRY_PLASTER",
      title: "Wall Plumb, Door/Window Openings & Lintel Band Check",
      layman_summary: "Architect verifies room dimensions, wall straightness, and openings match your approved floor plan.",
      required_approver_roles: ["ARCHITECT"],
      owner_can_override: false,
      is_optional_variation: false,
      requires_drawing_code: null,
      active_drawing_sha256: null,
      stage_payout_inr: Math.round(baseVal * 0.15),
      status: "PENDING_SUBMISSION",
      submission_actor_id: null,
      submission_proof_json: {},
      submission_sha256: null,
      rejection_reason: null,
      remediation_count: 0,
      approved_by_roles: [],
      approved_by_actors: [],
    },
    {
      gate_id: `${pid}:g4-concealed-mep`,
      project_id: pid,
      stage_order: 4,
      stage_name: "Stage 4 — Concealed Services & Waterproofing",
      gate_type: "CONCEALED_MEP_WATERPROOF",
      title: "Concealed Plumbing Pressure, Conduits & 48h Waterproofing Lock",
      layman_summary: "Blocks plastering and tiling until hidden pipes and waterproofing pass leak tests — archived in your Wall X-Ray Vault.",
      required_approver_roles: ["MEP_ENGINEER"],
      owner_can_override: false,
      is_optional_variation: false,
      requires_drawing_code: null,
      active_drawing_sha256: null,
      stage_payout_inr: Math.round(baseVal * 0.15),
      status: "PENDING_SUBMISSION",
      submission_actor_id: null,
      submission_proof_json: {},
      submission_sha256: null,
      rejection_reason: null,
      remediation_count: 0,
      approved_by_roles: [],
      approved_by_actors: [],
    },
    {
      gate_id: `${pid}:g5-finish-spec`,
      project_id: pid,
      stage_order: 5,
      stage_name: "Stage 5 — Finishes & Material Spec",
      gate_type: "MATERIAL_FINISH_SPEC",
      title: "Material Brand, Quality & Finish Verification",
      layman_summary: "Architect checks specification compliance and Owner approves final quality before release.",
      required_approver_roles: ["ARCHITECT", "HOMEOWNER"],
      owner_can_override: false,
      is_optional_variation: false,
      requires_drawing_code: null,
      active_drawing_sha256: null,
      stage_payout_inr: Math.round(baseVal * 0.20),
      status: "PENDING_SUBMISSION",
      submission_actor_id: null,
      submission_proof_json: {},
      submission_sha256: null,
      rejection_reason: null,
      remediation_count: 0,
      approved_by_roles: [],
      approved_by_actors: [],
    },
    {
      gate_id: `${pid}:g6-handover-dlp`,
      project_id: pid,
      stage_order: 6,
      stage_name: "Stage 6 — Handover & 5% DLP Warranty Retention",
      gate_type: "HANDOVER_DLP_WARRANTY",
      title: "Snag-Free Handover & Defect Liability Warranty Release (5% Retention)",
      layman_summary: "Holds 5% warranty retention safely until final snagging and the agreed Defect Liability Period complete cleanly.",
      required_approver_roles: ["ARCHITECT", "HOMEOWNER"],
      owner_can_override: false,
      is_optional_variation: false,
      requires_drawing_code: null,
      active_drawing_sha256: null,
      stage_payout_inr: Math.round(baseVal * 0.05),
      status: "PENDING_SUBMISSION",
      submission_actor_id: null,
      submission_proof_json: {},
      submission_sha256: null,
      rejection_reason: null,
      remediation_count: 0,
      approved_by_roles: [],
      approved_by_actors: [],
    },
    {
      gate_id: `${pid}:g5-extra-work`,
      project_id: pid,
      stage_order: 5,
      stage_name: "Change Order — Extra Work Governance",
      gate_type: "VARIATION_EXTRA_WORK",
      title: "Pre-Execution Change Order / Extra Work Lock",
      layman_summary: "No extra work is payable unless rate/scope is verified by your consultant AND budget is approved by the Owner.",
      required_approver_roles: isHome ? ["ARCHITECT", "HOMEOWNER"] : ["QS_FINANCE", "HOMEOWNER"],
      owner_can_override: false,
      is_optional_variation: true,
      requires_drawing_code: null,
      active_drawing_sha256: null,
      stage_payout_inr: 0,
      status: "PENDING_SUBMISSION",
      submission_actor_id: null,
      submission_proof_json: {},
      submission_sha256: null,
      rejection_reason: null,
      remediation_count: 0,
      approved_by_roles: [],
      approved_by_actors: [],
    },
  ];
}

export function validateScaleProof(
  scaleTier: ScaleTier,
  gateType: GateType,
  proof: Record<string, unknown>
): { ok: true } | { ok: false; error: string } {
  const photos = Array.isArray(proof?.photoHashes)
    ? Array.from(new Set(proof.photoHashes.filter((x) => typeof x === "string" && x.trim().length >= 8)))
    : [];

  if (gateType === "PRE_POUR_STEEL" || gateType === "FOUNDATION_PLINTH") {
    if (photos.length < 2) {
      return {
        ok: false,
        error: "Attach at least 2 distinct site photos (duplicate identical photos are blocked by anti-fraud verification).",
      };
    }
    return { ok: true };
  }

  if (gateType === "CONCEALED_MEP_WATERPROOF" || gateType === "MASONRY_PLASTER") {
    if (photos.length < 1) {
      return {
        ok: false,
        error: "Attach at least 1 timestamped site photo before requesting professional sign-off.",
      };
    }
    return { ok: true };
  }

  if (gateType === "CONCRETE_QUALITY" && scaleTier === "MEGA_EPC") {
    if (!proof?.nablUlr && !proof?.maturityCuringHours) {
      return { ok: false, error: "MEGA_EPC concrete verification requires NABL ULR or LoRaWAN maturity telemetry." };
    }
  }

  return { ok: true };
}

export function authorizeGateReview(params: {
  gate: StageGateRecord;
  actorId: string;
  actorRole: CollaboratorRole;
  decision: "APPROVE" | "REJECT";
}): { ok: true } | { ok: false; httpStatus: number; code: string; error: string } {
  const { gate, actorId, actorRole, decision } = params;
  const rule = GATE_AUTHORITY_MATRIX[gate.gate_type];

  if (gate.status !== "IN_REVIEW") {
    return {
      ok: false,
      httpStatus: 409,
      code: "GATE_NOT_IN_REVIEW",
      error: `Gate '${gate.gate_id}' is '${gate.status}'. Contractor/Supervisor must submit proof first.`,
    };
  }

  if (gate.submission_actor_id && gate.submission_actor_id === actorId) {
    return {
      ok: false,
      httpStatus: 403,
      code: "SELF_APPROVAL_FORBIDDEN",
      error: "Separation of Duties violation: The person who submitted site proof can NEVER approve or reject the same gate.",
    };
  }

  if (actorRole === "CONTRACTOR" || actorRole === "SUPERVISOR") {
    return {
      ok: false,
      httpStatus: 403,
      code: "CONTRACTOR_APPROVAL_FORBIDDEN",
      error: `Role '${actorRole}' can submit site proof and fixes, but is permanently blocked from approving governance gates.`,
    };
  }

  const requiredRoles =
    Array.isArray(gate.required_approver_roles) && gate.required_approver_roles.length > 0
      ? gate.required_approver_roles
      : rule.requiredApproverRoles;

  if (actorRole === "HOMEOWNER" && rule.lifeSafetyLocked && !requiredRoles.includes("HOMEOWNER")) {
    return {
      ok: false,
      httpStatus: 403,
      code: "LIFE_SAFETY_LOCK",
      error: `Safety lock active: Homeowners cannot override '${gate.gate_type}'. Waiting on dedicated professional (${requiredRoles.join(", ")}).`,
    };
  }

  if (!requiredRoles.includes(actorRole)) {
    return {
      ok: false,
      httpStatus: 403,
      code: "UNAUTHORIZED_ROLE",
      error: `Role '${actorRole}' is not authorized to ${decision.toLowerCase()} '${gate.gate_type}'. Required role(s): ${requiredRoles.join(", ")}.`,
    };
  }

  return { ok: true };
}

export function formatDualLensGate(gate: StageGateRecord, viewerRole: CollaboratorRole) {
  const approvedRoles = Array.isArray(gate.approved_by_roles) ? gate.approved_by_roles : [];
  const missingRoles = gate.required_approver_roles.filter((r) => !approvedRoles.includes(r));

  const trafficLight =
    gate.status === "APPROVED"
      ? "GREEN"
      : gate.status === "REJECTED_REMEDIATION"
      ? "RED"
      : "AMBER";

  const friendlyRole = (r: string) =>
    r === "SEOR"
      ? "Structural Engineer"
      : r === "MEP_ENGINEER"
      ? "Plumbing & Electrical Engineer"
      : r === "ARCHITECT"
      ? "Architect"
      : r === "HOMEOWNER"
      ? "Owner (You)"
      : r === "QS_FINANCE"
      ? "Finance / QS Auditor"
      : r;

  const waitingText =
    gate.status === "APPROVED"
      ? "Verified & Safe — cleared for next step."
      : gate.status === "REJECTED_REMEDIATION"
      ? `Paused for safety fix: ${gate.rejection_reason || "Contractor must rectify defect and re-upload proof."}`
      : gate.status === "PENDING_SUBMISSION"
      ? "Waiting for Contractor / Site Supervisor to upload site photos."
      : `Waiting for sign-off from: ${missingRoles.map(friendlyRole).join(" + ")}.`;

  const actionForYou =
    gate.status === "IN_REVIEW" && missingRoles.includes(viewerRole)
      ? "YOUR ACTION NEEDED: Inspect evidence and tap Sign Off or Request Fix."
      : viewerRole === "CONTRACTOR" && (gate.status === "PENDING_SUBMISSION" || gate.status === "REJECTED_REMEDIATION")
      ? "YOUR ACTION NEEDED: Complete work/fix and upload distinct timestamped photos."
      : "Nothing needed from you right now. Escrow remains protected automatically.";

  return {
    gateId: gate.gate_id,
    stageOrder: gate.stage_order,
    stageName: gate.stage_name,
    laymanView: {
      trafficLight,
      headline: gate.title,
      plainExplanation: gate.layman_summary,
      moneyProtectedInr: Number(gate.stage_payout_inr || 0),
      moneySafeInEscrow: gate.status !== "APPROVED",
      statusMessage: waitingText,
      whatYouNeedToDo: actionForYou,
    },
    proView: {
      gateType: gate.gate_type,
      status: gate.status,
      requiredApproverRoles: gate.required_approver_roles,
      approvedByRoles: approvedRoles,
      approvedByActors: Array.isArray(gate.approved_by_actors) ? gate.approved_by_actors : [],
      missingRoles,
      lifeSafetyLocked: !gate.owner_can_override,
      requiresDrawingCode: gate.requires_drawing_code,
      activeDrawingSha256: gate.active_drawing_sha256,
      submissionActorId: gate.submission_actor_id,
      submissionSha256: gate.submission_sha256,
      remediationCount: gate.remediation_count,
      rejectionReason: gate.rejection_reason,
    },
  };
}
