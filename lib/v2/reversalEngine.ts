import type { CollaboratorRole } from "@/lib/v2/authorityEngine";
import { evaluateCommercialDefenseGate, type CommercialDefenseGateResult } from "@/lib/v2/dossierBundleEngine";
import {
  computePortfolioRippleMatrix,
  type PortfolioMemberRef,
  type PortfolioProjectInput,
} from "@/lib/v2/portfolioRippleEngine";
import {
  computeEffectiveReversedEntryIds,
  replayProjectLedgerSnapshot,
  sha256Hex,
  type ActiveLienItem,
  type FieldOfflineCapturePayload,
  type LedgerEntryMetadata,
  type LedgerReinstatePayload,
  type LedgerReversalPayload,
  type ProjectLedgerSnapshot,
  type ReversalApprovalRecord,
  type ReversalReasonCode,
} from "@/lib/v2/projectLedger";
import { sha256Canonical } from "@/lib/v2/safeIngestion";
import type { Clause42ReconciliationResult } from "@/lib/v2/clause42EotEngine";

export type ReversalCategory =
  | "STRUCTURAL_LIFE_SAFETY"
  | "COMMERCIAL_LIEN_OR_CLAUSE42"
  | "SAFETY_SENSOR_LOCKOUT"
  | "ROUTINE_FIELD_TYPO";

export interface ReversalActorInput {
  actorId: string;
  role: CollaboratorRole | string;
  designationLabel?: string | null;
}

export interface ReversalPolicyRequirement {
  category: ReversalCategory;
  escalatedOver24h: boolean;
  entryAgeHours: number;
  requiresDualSign: boolean;
  requiredApproverRoles: CollaboratorRole[];
  requiresEvidenceProof: boolean;
  lifeSafetyLocked: boolean;
  postCertificationCreditInr: number;
  priorBillRef: string | null;
  policyNote: string;
}

export interface ReversalRequestInput {
  snapshot: ProjectLedgerSnapshot;
  targetEntryId: string;
  reasonCode: ReversalReasonCode;
  justification: string;
  evidenceRefs?: string[];
  duplicateOfEntryId?: string | null;
  requester: ReversalActorInput;
  approvers?: ReversalActorInput[];
  nowIso?: string;
  // Optional portfolio context to simulate Hop-4 reverse contagion
  projectName?: string;
  contractValueInr?: number;
  members?: PortfolioMemberRef[];
  portfolioPeers?: PortfolioProjectInput[];
  externalActiveLiens?: ActiveLienItem[];
}

export interface ReversalEvaluationResult {
  allowed: boolean;
  rejectionCode?:
    | "TAMPER_FREEZE_IRREVERSIBLE_IN_APP"
    | "TARGET_NOT_FOUND"
    | "ALREADY_REVERSED"
    | "DIRECT_RA_BILL_EDIT_FORBIDDEN"
    | "READ_ONLY_OVERSIGHT_FORBIDDEN"
    | "SELF_APPROVAL_FORBIDDEN"
    | "LIFE_SAFETY_LOCK"
    | "INSUFFICIENT_APPROVERS"
    | "UNAUTHORIZED_APPROVER_ROLE"
    | "MISSING_COUNTER_EVIDENCE"
    | "INVALID_JUSTIFICATION";
  rejectionMessage?: string;
  policy: ReversalPolicyRequirement | null;
  preview: {
    liensRemoved: ActiveLienItem[];
    liensRemainingActive: ActiveLienItem[];
    lienDeltaInr: number;
    defenseBefore: CommercialDefenseGateResult;
    defenseAfter: CommercialDefenseGateResult;
    crossSiteRipplesBefore: number;
    crossSiteRipplesAfter: number;
    crossSiteContagionCleared: boolean;
    postCertificationCreditInr: number;
    priorBillRef: string | null;
    safetyLockoutsBefore: number;
    safetyLockoutsAfter: number;
    safetyLockoutUnwound: boolean;
    downstreamAlert: {
      alertSha256: string;
      affectedRoles: string[];
      message: string;
    };
    churnAlert: {
      triggered: boolean;
      recentReversals7d: number;
      detail: string;
    };
  } | null;
  proposedPayload: LedgerReversalPayload | null;
}

const READ_ONLY_OVERSIGHT_RX = /(RERA|Statutory|Compliance|Lender|Valuer|Auditor)/i;
const STRUCTURAL_RX = /(IS\s*456|M\d{2}\b|cube|core\s*test|d-?wall|rebar|sariya|jang|corrosion|honeycomb|deshutter|stripping|foundation|plinth|column|girder|structural)/i;
const SAFETY_SENSOR_RX = /(wind|cyclone|anemometer|hawa|hook|crane|ptw|lockout|height|gangplank|stop[- ]?work)/i;

const VALID_REASON_CODES = new Set<ReversalReasonCode>([
  "DUPLICATE_SUBMISSION",
  "WRONG_ZONE_OR_ELEMENT",
  "INPUT_OR_VOICE_MISPARSE",
  "SENSOR_CALIBRATION_FAULT",
  "WRONG_PROJECT_OR_TEST_ENTRY",
  "FACTUAL_REASSESSMENT",
]);

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function isReadOnlyOversight(actor: ReversalActorInput): boolean {
  return Boolean(actor.designationLabel && READ_ONLY_OVERSIGHT_RX.test(actor.designationLabel));
}

function getEntryLienAmount(entry: LedgerEntryMetadata): number {
  if (entry.entryType === "FIELD_OFFLINE_CAPTURE") {
    const cap = entry.payload as Partial<FieldOfflineCapturePayload>;
    return cap?.captureType === "NCR_DEFECT" ? round2(Number(cap?.withholdingLienInr) || 0) : 0;
  }
  if (entry.entryType === "CLAUSE42_AUDIT") {
    const c42 = entry.payload as Partial<Clause42ReconciliationResult>;
    return round2(Number(c42?.totals?.totalCommercialRecoveryInr) || 0);
  }
  return 0;
}

export function computeReversalPolicy(
  snapshot: ProjectLedgerSnapshot,
  target: LedgerEntryMetadata,
  nowIso?: string
): ReversalPolicyRequirement {
  const nowMs = nowIso ? Date.parse(nowIso) : Date.now();
  const recMs = Date.parse(target.recordedAt);
  const entryAgeHours = Number.isFinite(recMs) ? Math.max(0, round2((nowMs - recMs) / 3600000)) : 0;
  const escalatedOver24h = entryAgeHours > 24;

  // Check if a certified RA Bill was sealed AFTER this entry (post-certification cutoff -> credit carry-forward)
  const reversedIds = computeEffectiveReversedEntryIds(snapshot.entries);
  const laterRaBill = snapshot.entries.find(
    (e) => e.entryType === "RA_BILL" && !reversedIds.has(e.entryId) && e.seq > target.seq
  );
  const entryLienInr = getEntryLienAmount(target);
  const postCertificationCreditInr = laterRaBill && entryLienInr > 0 ? entryLienInr : 0;
  const priorBillRef = laterRaBill
    ? String((laterRaBill.payload as { raBillNumber?: string })?.raBillNumber || laterRaBill.entryId)
    : null;

  const textBlob =
    target.entryType === "FIELD_OFFLINE_CAPTURE"
      ? `${(target.payload as FieldOfflineCapturePayload).summary || ""} ${(target.payload as FieldOfflineCapturePayload).zoneRef || ""}`
      : "";

  // 1. Structural / Life-Safety Lock (SEOR only — Employer cannot override)
  if (
    target.entryType === "FIELD_OFFLINE_CAPTURE" &&
    (target.payload as FieldOfflineCapturePayload).captureType === "NCR_DEFECT" &&
    STRUCTURAL_RX.test(textBlob)
  ) {
    return {
      category: "STRUCTURAL_LIFE_SAFETY",
      escalatedOver24h,
      entryAgeHours,
      requiresDualSign: false,
      requiredApproverRoles: ["SEOR"],
      requiresEvidenceProof: true,
      lifeSafetyLocked: true,
      postCertificationCreditInr,
      priorBillRef,
      policyNote: "LIFE_SAFETY_LOCK: Structural / IS 456 reversal requires licensed SEOR sign-off + verification proof. Employer & Contractor overrides are blocked.",
    };
  }

  // 2. Safety / Sensor Lockout (HSE / PMC Lead + independent calibration proof, never Contractor/QS alone)
  if (
    target.entryType === "FIELD_OFFLINE_CAPTURE" &&
    ((target.payload as FieldOfflineCapturePayload).captureType === "SAFETY_OBSERVATION" || SAFETY_SENSOR_RX.test(textBlob))
  ) {
    return {
      category: "SAFETY_SENSOR_LOCKOUT",
      escalatedOver24h,
      entryAgeHours,
      requiresDualSign: false,
      requiredApproverRoles: ["SEOR", "MEP_ENGINEER", "ARCHITECT", "HOMEOWNER"],
      requiresEvidenceProof: true,
      lifeSafetyLocked: true,
      postCertificationCreditInr,
      priorBillRef,
      policyNote: "Safety/sensor lockout reversal requires independent calibration or site cross-check proof signed by SEOR/PMC/Authority (Contractor & QS blocked).",
    };
  }

  // 3. Commercial / Clause 42 / Financial Lien / >24h Escalated Entry -> Dual Sign (QS_FINANCE + HOMEOWNER)
  if (
    target.entryType === "CLAUSE42_AUDIT" ||
    target.entryType === "ESCALATION_CERT" ||
    entryLienInr > 0 ||
    escalatedOver24h
  ) {
    return {
      category: "COMMERCIAL_LIEN_OR_CLAUSE42",
      escalatedOver24h,
      entryAgeHours,
      requiresDualSign: true,
      requiredApproverRoles: ["QS_FINANCE", "HOMEOWNER"],
      requiresEvidenceProof: true,
      lifeSafetyLocked: false,
      postCertificationCreditInr,
      priorBillRef,
      policyNote: escalatedOver24h
        ? "Entry is >24h old (or carries commercial impact): escalated to Dual Sign-Off (QS_FINANCE + Employer/Authority) with counter-evidence."
        : "Commercial / Clause 42 / NCR lien reversal requires Dual Sign-Off (QS_FINANCE + Employer/Authority) with counter-evidence.",
    };
  }

  // 4. Routine Field Typo (<24h, zero lien) -> Single independent PMC / EIC approver (not original creator)
  return {
    category: "ROUTINE_FIELD_TYPO",
    escalatedOver24h: false,
    entryAgeHours,
    requiresDualSign: false,
    requiredApproverRoles: ["ARCHITECT", "SEOR", "QS_FINANCE", "HOMEOWNER"],
    requiresEvidenceProof: false,
    lifeSafetyLocked: false,
    postCertificationCreditInr: 0,
    priorBillRef,
    policyNote: "Routine <24h non-lien field correction requires an independent Engineer/PMC/Authority checker (self-approval blocked).",
  };
}

function buildSimulatedEntry(
  snapshot: ProjectLedgerSnapshot,
  entryType: "REVERSAL_ENTRY" | "REINSTATE_ENTRY",
  actor: ReversalActorInput,
  payload: LedgerReversalPayload | LedgerReinstatePayload,
  nowIso: string
): LedgerEntryMetadata {
  const seq = snapshot.entries.length > 0 ? snapshot.entries[snapshot.entries.length - 1].seq + 1 : 1;
  const prevChainSha256 = snapshot.chainVerification.headSha256;
  const payloadSha256 = sha256Hex(payload);
  const chainSha256 = sha256Hex({
    projectId: snapshot.projectId,
    seq,
    entryType,
    prevChainSha256,
    payloadSha256,
  });
  return {
    entryId: `LDG-${String(seq).padStart(4, "0")}-${chainSha256.slice(0, 8).toUpperCase()}`,
    projectId: snapshot.projectId,
    seq,
    entryType,
    recordedAt: nowIso,
    recordedByActorId: actor.actorId,
    recordedByRole: String(actor.role),
    prevChainSha256,
    payloadSha256,
    chainSha256,
    payload,
  };
}

export function evaluateLedgerReversal(input: ReversalRequestInput): ReversalEvaluationResult {
  const nowIso = input.nowIso || new Date().toISOString();
  const defenseBefore = evaluateCommercialDefenseGate(input.snapshot);

  // Guard 1: Tamper freeze is strictly irreversible in-app
  if (!input.snapshot.chainVerification.valid) {
    return {
      allowed: false,
      rejectionCode: "TAMPER_FREEZE_IRREVERSIBLE_IN_APP",
      rejectionMessage: "Ledger SHA-256 chain integrity is broken. Tamper freezes cannot be reversed inside the app; perform out-of-band forensic restore.",
      policy: null,
      preview: null,
      proposedPayload: null,
    };
  }

  // Guard 2: Read-only oversight (Lender / RERA / Auditor) cannot request reversals
  if (isReadOnlyOversight(input.requester)) {
    return {
      allowed: false,
      rejectionCode: "READ_ONLY_OVERSIGHT_FORBIDDEN",
      rejectionMessage: "Read-only Lender/RERA/Auditor roles cannot initiate or approve ledger reversals.",
      policy: null,
      preview: null,
      proposedPayload: null,
    };
  }

  const target = input.snapshot.entries.find((e) => e.entryId === input.targetEntryId);
  if (!target) {
    return {
      allowed: false,
      rejectionCode: "TARGET_NOT_FOUND",
      rejectionMessage: `Ledger entry ${input.targetEntryId} not found in project ${input.snapshot.projectId}.`,
      policy: null,
      preview: null,
      proposedPayload: null,
    };
  }

  if (target.entryType === "RA_BILL") {
    return {
      allowed: false,
      rejectionCode: "DIRECT_RA_BILL_EDIT_FORBIDDEN",
      rejectionMessage: "Certified RA Bills cannot be reversed directly; reverse the upstream mistaken source entry to emit a carry-forward credit note for the next RA Bill.",
      policy: null,
      preview: null,
      proposedPayload: null,
    };
  }

  const reversedBefore = computeEffectiveReversedEntryIds(input.snapshot.entries);
  if (reversedBefore.has(target.entryId)) {
    return {
      allowed: false,
      rejectionCode: "ALREADY_REVERSED",
      rejectionMessage: `Entry ${target.entryId} is already reversed in the append-only ledger.`,
      policy: null,
      preview: null,
      proposedPayload: null,
    };
  }

  const policy = computeReversalPolicy(input.snapshot, target, nowIso);

  // Compute Dry-Run Reverse-Ripple Preview BEFORE checking final approval so Preview mode always shows exact diff
  const nowMs = Date.parse(nowIso);
  const sevenDaysAgoMs = nowMs - 7 * 24 * 60 * 60 * 1000;
  const priorReversals7d = input.snapshot.entries.filter(
    (e) => e.entryType === "REVERSAL_ENTRY" && !reversedBefore.has(e.entryId) && Date.parse(e.recordedAt) >= sevenDaysAgoMs
  ).length;
  const recentReversals7d = priorReversals7d + 1;
  const churnTriggered = recentReversals7d >= 3;

  const evidenceRefs = (input.evidenceRefs || []).map((r) => String(r || "").trim()).filter(Boolean);
  const approvers = input.approvers || [];
  const approvalRecords: ReversalApprovalRecord[] = approvers.map((a) => ({
    actorId: a.actorId,
    role: String(a.role),
    approvedAtIso: nowIso,
    signatureSha256: sha256Canonical({ targetEntryId: target.entryId, actorId: a.actorId, role: a.role, reasonCode: input.reasonCode, approvedAtIso: nowIso }),
  }));

  const draftPayload: LedgerReversalPayload = {
    kind: "REVERSAL_ENTRY",
    targetEntryId: target.entryId,
    targetEntryType: target.entryType,
    reasonCode: input.reasonCode,
    justification: String(input.justification || "").trim(),
    evidenceRefs,
    duplicateOfEntryId: input.duplicateOfEntryId || null,
    requestedByActorId: input.requester.actorId,
    requestedByRole: String(input.requester.role),
    approvals: approvalRecords,
    postCertificationCreditInr: policy.postCertificationCreditInr,
    priorBillRef: policy.priorBillRef,
    reverseRippleSummary: {
      lienDeltaInr: 0,
      defenseScoreBefore: defenseBefore.defenseScore,
      defenseScoreAfter: defenseBefore.defenseScore,
      remainingActiveLiensCount: input.snapshot.activeLiens.length,
      crossSiteContagionCleared: false,
      churnAlertTriggered: churnTriggered,
    },
  };

  const simEntry = buildSimulatedEntry(input.snapshot, "REVERSAL_ENTRY", approvers[0] || input.requester, draftPayload, nowIso);
  const externalLiens =
    input.externalActiveLiens ||
    input.snapshot.activeLiens.filter((l) => l.source === "NCR_ESCROW_GATE");

  const replayedAfter = replayProjectLedgerSnapshot({
    projectId: input.snapshot.projectId,
    entries: [...input.snapshot.entries, simEntry],
    externalActiveLiens: externalLiens,
    nowIso,
  });

  const defenseAfter = evaluateCommercialDefenseGate(replayedAfter);
  const afterHoldIds = new Set(replayedAfter.activeLiens.map((l) => l.holdId));
  const liensRemoved = input.snapshot.activeLiens.filter((l) => !afterHoldIds.has(l.holdId));
  const lienDeltaInr = round2(replayedAfter.totalActiveLienInr - input.snapshot.totalActiveLienInr);

  // Hop-4 Portfolio Reverse-Contagion Simulation
  let crossSiteRipplesBefore = 0;
  let crossSiteRipplesAfter = 0;
  if (Array.isArray(input.portfolioPeers) && input.portfolioPeers.length > 0) {
    const baseSelf = {
      projectId: input.snapshot.projectId,
      projectName: input.projectName || input.snapshot.projectId,
      scaleTier: "MEGA_EPC",
      contractValueInr: input.contractValueInr || 0,
      members: input.members || [],
    };
    crossSiteRipplesBefore = computePortfolioRippleMatrix([
      { ...baseSelf, snapshot: input.snapshot },
      ...input.portfolioPeers,
    ]).crossProjectRipples.filter((r) => r.sourceProjectId === input.snapshot.projectId).length;

    crossSiteRipplesAfter = computePortfolioRippleMatrix([
      { ...baseSelf, snapshot: replayedAfter },
      ...input.portfolioPeers,
    ]).crossProjectRipples.filter((r) => r.sourceProjectId === input.snapshot.projectId).length;
  }

  const crossSiteContagionCleared = crossSiteRipplesBefore > 0 && crossSiteRipplesAfter === 0;
  draftPayload.reverseRippleSummary = {
    lienDeltaInr,
    defenseScoreBefore: defenseBefore.defenseScore,
    defenseScoreAfter: defenseAfter.defenseScore,
    remainingActiveLiensCount: replayedAfter.activeLiens.length,
    crossSiteContagionCleared,
    churnAlertTriggered: churnTriggered,
  };

  const countSafetyLockouts = (snap: ProjectLedgerSnapshot) => {
    const rev = computeEffectiveReversedEntryIds(snap.entries);
    return snap.entries.filter((e) => {
      if (rev.has(e.entryId) || e.entryType !== "FIELD_OFFLINE_CAPTURE") return false;
      const cap = e.payload as Partial<FieldOfflineCapturePayload>;
      return cap?.captureType === "SAFETY_OBSERVATION" || SAFETY_SENSOR_RX.test(`${cap?.summary || ""} ${cap?.zoneRef || ""}`);
    }).length;
  };
  const safetyLockoutsBefore = countSafetyLockouts(input.snapshot);
  const safetyLockoutsAfter = countSafetyLockouts(replayedAfter);
  const safetyLockoutUnwound = safetyLockoutsBefore > 0 && safetyLockoutsAfter === 0;
  const affectedRoles =
    policy.category === "SAFETY_SENSOR_LOCKOUT"
      ? ["HSE_OFFICER", "CRANE_OPS", "SEOR", "LENDER_AUDITOR"]
      : policy.category === "STRUCTURAL_LIFE_SAFETY"
      ? ["SEOR", "QA_QC", "QS_FINANCE", "LENDER_AUDITOR"]
      : ["QS_FINANCE", "EMPLOYER", "LENDER_AUDITOR"];
  const alertMsg = `Reversal of ${target.entryId} (${input.reasonCode}): lien Δ ₹${lienDeltaInr.toLocaleString("en-IN")}, surviving safety lockouts: ${safetyLockoutsAfter}, defense score ${defenseBefore.defenseScore}→${defenseAfter.defenseScore}.`;
  const downstreamAlert = {
    alertSha256: sha256Canonical({ originalEntryId: target.entryId, reasonCode: input.reasonCode, affectedRoles, lienDeltaInr, safetyLockoutsAfter, nowIso }),
    affectedRoles,
    message: alertMsg,
  };

  const preview = {
    liensRemoved,
    liensRemainingActive: replayedAfter.activeLiens,
    lienDeltaInr,
    defenseBefore,
    defenseAfter,
    crossSiteRipplesBefore,
    crossSiteRipplesAfter,
    crossSiteContagionCleared,
    postCertificationCreditInr: policy.postCertificationCreditInr,
    priorBillRef: policy.priorBillRef,
    safetyLockoutsBefore,
    safetyLockoutsAfter,
    safetyLockoutUnwound,
    downstreamAlert,
    churnAlert: {
      triggered: churnTriggered,
      recentReversals7d,
      detail: churnTriggered
        ? `REVERSAL_CHURN_ALERT: ${recentReversals7d} reversals within 7 days — flagged for Employer & Lender oversight.`
        : `${recentReversals7d} reversal(s) in trailing 7-day window (within normal threshold).`,
    },
  };

  // Validate Reason Code & Justification
  if (!VALID_REASON_CODES.has(input.reasonCode) || draftPayload.justification.length < 12) {
    return {
      allowed: false,
      rejectionCode: "INVALID_JUSTIFICATION",
      rejectionMessage: "Valid structured reasonCode and justification (>= 12 characters) are mandatory.",
      policy,
      preview,
      proposedPayload: null,
    };
  }

  // Validate Proof Symmetry
  const proofNeeded =
    policy.requiresEvidenceProof ||
    input.reasonCode === "FACTUAL_REASSESSMENT" ||
    input.reasonCode === "SENSOR_CALIBRATION_FAULT";
  if (proofNeeded && evidenceRefs.length === 0) {
    return {
      allowed: false,
      rejectionCode: "MISSING_COUNTER_EVIDENCE",
      rejectionMessage: "Counter-evidence reference (geo-photo hash, calibration cert, weighbridge slip, or duplicate ref) is mandatory for this reversal.",
      policy,
      preview,
      proposedPayload: null,
    };
  }
  if (input.reasonCode === "DUPLICATE_SUBMISSION" && !String(input.duplicateOfEntryId || "").trim()) {
    return {
      allowed: false,
      rejectionCode: "MISSING_COUNTER_EVIDENCE",
      rejectionMessage: "DUPLICATE_SUBMISSION requires specifying duplicateOfEntryId.",
      policy,
      preview,
      proposedPayload: null,
    };
  }

  // Validate Approvers (Maker-Checker, No Self-Approval, Life-Safety Lock, Dual Sign)
  if (approvers.length === 0) {
    return {
      allowed: false,
      rejectionCode: "INSUFFICIENT_APPROVERS",
      rejectionMessage: `Requires approval from: ${policy.requiredApproverRoles.join(policy.requiresDualSign ? " + " : " or ")}.`,
      policy,
      preview,
      proposedPayload: null,
    };
  }

  for (const ap of approvers) {
    if (isReadOnlyOversight(ap)) {
      return {
        allowed: false,
        rejectionCode: "READ_ONLY_OVERSIGHT_FORBIDDEN",
        rejectionMessage: `Oversight actor ${ap.actorId} is read-only and cannot approve reversals.`,
        policy,
        preview,
        proposedPayload: null,
      };
    }
    if (ap.actorId === target.recordedByActorId || ap.actorId === input.requester.actorId) {
      return {
        allowed: false,
        rejectionCode: "SELF_APPROVAL_FORBIDDEN",
        rejectionMessage: "Maker-Checker violation: neither the original entry creator nor the reversal requester can self-approve.",
        policy,
        preview,
        proposedPayload: null,
      };
    }
  }

  const approverRoles = new Set(approvers.map((a) => String(a.role).toUpperCase()));
  if (policy.category === "STRUCTURAL_LIFE_SAFETY" && !approverRoles.has("SEOR")) {
    return {
      allowed: false,
      rejectionCode: "LIFE_SAFETY_LOCK",
      rejectionMessage: "LIFE_SAFETY_LOCK: Only a licensed SEOR can approve structural/IS 456 reversals (Employer/Authority override is forbidden).",
      policy,
      preview,
      proposedPayload: null,
    };
  }

  if (policy.requiresDualSign) {
    const distinctActors = new Set(approvers.map((a) => a.actorId));
    const missingRoles = policy.requiredApproverRoles.filter((r) => !approverRoles.has(r));
    if (missingRoles.length > 0 || distinctActors.size < 2) {
      return {
        allowed: false,
        rejectionCode: "INSUFFICIENT_APPROVERS",
        rejectionMessage: `Dual Sign-Off required (${policy.requiredApproverRoles.join(" + ")} by 2 distinct actors). Missing: ${missingRoles.join(", ") || "second distinct actor"}.`,
        policy,
        preview,
        proposedPayload: null,
      };
    }
  } else {
    const hasAuthorized = policy.requiredApproverRoles.some((r) => approverRoles.has(r));
    if (!hasAuthorized) {
      return {
        allowed: false,
        rejectionCode: "UNAUTHORIZED_APPROVER_ROLE",
        rejectionMessage: `Approver role not authorized for ${policy.category}. Allowed: ${policy.requiredApproverRoles.join(", ")}.`,
        policy,
        preview,
        proposedPayload: null,
      };
    }
  }

  return {
    allowed: true,
    policy,
    preview,
    proposedPayload: draftPayload,
  };
}

export function evaluateReinstateRequest(input: {
  snapshot: ProjectLedgerSnapshot;
  targetReversalEntryId: string;
  justification: string;
  evidenceRefs?: string[];
  requester: ReversalActorInput;
  approvers: ReversalActorInput[];
  nowIso?: string;
}): {
  allowed: boolean;
  rejectionCode?: string;
  rejectionMessage?: string;
  proposedPayload: LedgerReinstatePayload | null;
} {
  const nowIso = input.nowIso || new Date().toISOString();
  if (!input.snapshot.chainVerification.valid) {
    return { allowed: false, rejectionCode: "TAMPER_FREEZE_IRREVERSIBLE_IN_APP", rejectionMessage: "Broken ledger chain cannot be modified.", proposedPayload: null };
  }
  const revEntry = input.snapshot.entries.find(
    (e) => e.entryId === input.targetReversalEntryId && e.entryType === "REVERSAL_ENTRY"
  );
  if (!revEntry) {
    return { allowed: false, rejectionCode: "TARGET_NOT_FOUND", rejectionMessage: "Target REVERSAL_ENTRY not found.", proposedPayload: null };
  }
  const revPayload = revEntry.payload as LedgerReversalPayload;
  const validApprover = (input.approvers || []).find(
    (a) =>
      !isReadOnlyOversight(a) &&
      a.actorId !== input.requester.actorId &&
      ["SEOR", "QS_FINANCE", "HOMEOWNER", "ARCHITECT"].includes(String(a.role).toUpperCase())
  );
  if (!validApprover) {
    return { allowed: false, rejectionCode: "SELF_APPROVAL_FORBIDDEN", rejectionMessage: "Reinstating a reversed record requires an independent SEOR/QS/Authority approver.", proposedPayload: null };
  }
  return {
    allowed: true,
    proposedPayload: {
      kind: "REINSTATE_ENTRY",
      targetReversalEntryId: revEntry.entryId,
      reinstatedEntryId: revPayload.targetEntryId,
      justification: String(input.justification || "").trim(),
      evidenceRefs: (input.evidenceRefs || []).map((r) => String(r).trim()).filter(Boolean),
      requestedByActorId: input.requester.actorId,
      requestedByRole: String(input.requester.role),
      approvals: input.approvers.map((a) => ({
        actorId: a.actorId,
        role: String(a.role),
        approvedAtIso: nowIso,
        signatureSha256: sha256Canonical({ targetReversalEntryId: revEntry.entryId, actorId: a.actorId, approvedAtIso: nowIso }),
      })),
    },
  };
}
