import type { RaBillCascadeResult } from "@/lib/v2/cpwdBillingEngine";
import { PLATFORM_VERSION } from "@/lib/v2/platformManifest";
import {
  buildRaBillPdf,
  buildRaBillTallyXml,
  buildRaBillXlsx,
  buildZipStore,
} from "@/lib/v2/ledgerExporters";
import type {
  FieldOfflineCapturePayload,
  LedgerEntryMetadata,
  ProjectLedgerSnapshot,
} from "@/lib/v2/projectLedger";

export interface CommercialBlockingInterlock {
  code:
    | "LIFE_SAFETY_CRANE_LOCK"
    | "LIFE_SAFETY_STRIPPING_LOCK"
    | "LIFE_SAFETY_EXCAVATION_LOCK"
    | "SIGNAL_FUSION_UNRESOLVED_CONFLICT"
    | "CPM_DEPENDENCY_CYCLE_TRAP"
    | "BIM_IDS_GFC_HOLD";
  domain: "SAFETY_PHYSICS" | "QUALITY_NCR" | "FIELD_INGRESS" | "SCHEDULE_EOT" | "BIM_BCF_RFI";
  severity: "CRITICAL" | "HIGH";
  summary: string;
  clearsWith: string;
}

export interface CommercialInterlockContext {
  craneLockoutCauses?: string[];
  strippingLockoutCauses?: string[];
  excavationLockoutCauses?: string[];
  unresolvedFusionConflicts?: number;
  cpmCycleDetected?: boolean;
  cpmCycleTaskIds?: string[];
  bimIdsCriticalFailures?: number;
  bimIdsFailedRules?: string[];
}

export interface CommercialDefenseVector {
  vector:
    | "CHAIN_INTEGRITY"
    | "ACTIVE_LIEN_EXPOSURE"
    | "BILLING_DRIFT_GUARD"
    | "OFFLINE_RESILIENCE_PROOF"
    | "STATUTORY_EXPORT_READINESS"
    | "LIFE_SAFETY_AND_FUSION_INTERLOCK";
  status: "PASS" | "HOLD_DEDUCTION" | "BLOCK";
  pointsEarned: number;
  maxPoints: number;
  detail: string;
}

export interface CommercialDefenseGateResult {
  engine: "QUADILLAR_COMMERCIAL_DEFENSE_GATE_V1";
  projectId: string;
  evaluatedAtIso: string;
  defenseScore: number;
  maxScore: 100;
  releaseDecision:
    | "CLEAR_FOR_RTGS_RELEASE"
    | "CONDITIONAL_RELEASE_WITH_LIEN_DEDUCTION"
    | "HARD_FREEZE_TAMPER_OR_HOLD";
  effectiveReleaseDecision?:
    | "CLEAR_FOR_RTGS_RELEASE"
    | "CONDITIONAL_RELEASE_WITH_LIEN_DEDUCTION"
    | "HARD_FREEZE_LIFE_SAFETY_OR_CONFLICT"
    | "HARD_FREEZE_TAMPER_OR_HOLD";
  rtgsReleaseBlocked?: boolean;
  blockingInterlocks?: CommercialBlockingInterlock[];
  entryCount: number;
  raBillCount: number;
  offlineCaptureCount: number;
  totalActiveLienInr: number;
  activeLienCount: number;
  chainValid: boolean;
  headSha256: string;
  cumulativeCertifiedWorkInr: number;
  latestCertifiedNetInr: number;
  approvedExtraItemsInr: number;
  excludedExtraItemsInr: number;
  boqOverrunCount: number;
  auditFlags: RaBillCascadeResult["auditFlags"];
  vectors: CommercialDefenseVector[];
}

export function evaluateCommercialDefenseGate(
  snapshot: ProjectLedgerSnapshot,
  interlocks?: CommercialInterlockContext | null
): CommercialDefenseGateResult {
  const reversedSet = new Set(snapshot.reversedEntryIds || []);
  const raEntries = snapshot.entries.filter((e) => e.entryType === "RA_BILL" && !reversedSet.has(e.entryId));
  const offlineEntries = snapshot.entries.filter((e) => e.entryType === "FIELD_OFFLINE_CAPTURE" && !reversedSet.has(e.entryId));
  const maxOfflineAge = offlineEntries.reduce((mx, e) => {
    const p = e.payload as FieldOfflineCapturePayload;
    return Math.max(mx, Number(p?.offlineAgeHours) || 0);
  }, 0);

  const chainValid = snapshot.chainVerification.valid;
  const hasLiens = snapshot.totalActiveLienInr > 0;
  const hasRaBill = raEntries.length > 0;

  const latestRaPayload = hasRaBill ? (raEntries[raEntries.length - 1].payload as RaBillCascadeResult) : null;
  const auditFlags: RaBillCascadeResult["auditFlags"] = Array.isArray(latestRaPayload?.auditFlags)
    ? latestRaPayload.auditFlags
    : [];
  const boqOverrunCount = auditFlags.filter((f) => String(f?.code || "") === "BOQ_QUANTITY_OVERRUN").length;
  const round2 = (n: number) => Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
  const cumulativeCertifiedWorkInr = round2(Number(latestRaPayload?.summary?.cumulativeWorkDoneInr) || 0);
  const latestCertifiedNetInr = round2(Number(latestRaPayload?.summary?.netPayableRtgsInr) || 0);
  const approvedExtraItemsInr = round2(Number(latestRaPayload?.summary?.approvedExtraItemsInr) || 0);
  const excludedExtraItemsInr = round2(Number(latestRaPayload?.summary?.excludedExtraItemsInr) || 0);
  const hasCommercialDrift = boqOverrunCount > 0 || excludedExtraItemsInr > 0;

  const vectors: CommercialDefenseVector[] = [
    {
      vector: "CHAIN_INTEGRITY",
      status: chainValid ? "PASS" : "BLOCK",
      pointsEarned: chainValid ? 30 : 0,
      maxPoints: 30,
      detail: chainValid
        ? `All ${snapshot.entryCount} ledger entries verified via canonical SHA-256 chain (head ${snapshot.chainVerification.headSha256.slice(0, 12)}…).`
        : `Tamper/break detected at ledger sequence #${snapshot.chainVerification.brokenAtSeq}.`,
    },
    {
      vector: "ACTIVE_LIEN_EXPOSURE",
      status: hasLiens ? "HOLD_DEDUCTION" : "PASS",
      pointsEarned: hasLiens ? 15 : 25,
      maxPoints: 25,
      detail: hasLiens
        ? `INR ${snapshot.totalActiveLienInr} active across ${snapshot.activeLiens.length} Clause 42 / Offline NCR / Escrow hold(s) — auto-deducted at RA Bill release.`
        : "Zero open Clause 42, NCR, or escrow withholding liens.",
    },
    {
      vector: "BILLING_DRIFT_GUARD",
      status: hasCommercialDrift ? "HOLD_DEDUCTION" : "PASS",
      pointsEarned: hasCommercialDrift ? 10 : 20,
      maxPoints: 20,
      detail: hasCommercialDrift
        ? `Commercial variance on ${snapshot.latestRaBillNumber || "latest RA"}: ${boqOverrunCount} BOQ overrun(s) (>100% contract qty) & INR ${excludedExtraItemsInr.toLocaleString("en-IN")} unsanctioned extra item(s) pending Technical Sanction.`
        : `0.00% cumulative BOQ drift enforced across ${Object.keys(snapshot.cumulativeBoqQty).length} tracked BOQ code(s).`,
    },
    {
      vector: "OFFLINE_RESILIENCE_PROOF",
      status: "PASS",
      pointsEarned: 10,
      maxPoints: 10,
      detail: `${offlineEntries.length} idempotent offline/vernacular capture(s) sealed (max verified offline age: ${maxOfflineAge}h).`,
    },
    {
      vector: "STATUTORY_EXPORT_READINESS",
      status: hasRaBill ? "PASS" : "HOLD_DEDUCTION",
      pointsEarned: hasRaBill ? 15 : 5,
      maxPoints: 15,
      detail: hasRaBill
        ? `Latest certified bill ${snapshot.latestRaBillNumber} ready for binary BSA-63 PDF, OpenXML XLSX & balanced Tally Prime XML export.`
        : "No RA Bill certified yet; ledger initialized and awaiting first IS 1200 e-MB certification.",
    },
  ];

  const blockingInterlocks: CommercialBlockingInterlock[] = [];
  if (interlocks) {
    const craneCauses = interlocks.craneLockoutCauses || [];
    const stripCauses = interlocks.strippingLockoutCauses || [];
    const excavCauses = interlocks.excavationLockoutCauses || [];
    const conflicts = Math.max(0, Number(interlocks.unresolvedFusionConflicts) || 0);

    if (craneCauses.length > 0) {
      blockingInterlocks.push({
        code: "LIFE_SAFETY_CRANE_LOCK",
        domain: "SAFETY_PHYSICS",
        severity: "CRITICAL",
        summary: `Crane/height PTW locked (${craneCauses.join(", ")})`,
        clearsWith: "Safe wind telemetry (<15 m/s) + HSE stand-down clearance",
      });
    }
    if (stripCauses.length > 0) {
      blockingInterlocks.push({
        code: "LIFE_SAFETY_STRIPPING_LOCK",
        domain: "QUALITY_NCR",
        severity: "CRITICAL",
        summary: `Formwork stripping PTW locked (${stripCauses.join(", ")})`,
        clearsWith: "ASTM C1074 maturity >=70% target MPa & SEOR + NABL verification",
      });
    }
    if (excavCauses.length > 0) {
      blockingInterlocks.push({
        code: "LIFE_SAFETY_EXCAVATION_LOCK",
        domain: "SAFETY_PHYSICS",
        severity: "CRITICAL",
        summary: `Excavation/footing PTW locked (${excavCauses.join(", ")})`,
        clearsWith: "IS 6403 footing redesign / dewatering & SEOR sign-off",
      });
    }
    if (conflicts > 0) {
      blockingInterlocks.push({
        code: "SIGNAL_FUSION_UNRESOLVED_CONFLICT",
        domain: "FIELD_INGRESS",
        severity: "CRITICAL",
        summary: `${conflicts} unresolved sensor-vs-DPR Signal Fusion discrepancy question(s)`,
        clearsWith: "Named Site Engineer / SEOR evidence upload & resolution",
      });
    }
    if (interlocks.cpmCycleDetected) {
      blockingInterlocks.push({
        code: "CPM_DEPENDENCY_CYCLE_TRAP",
        domain: "SCHEDULE_EOT",
        severity: "HIGH",
        summary: `Circular CPM schedule dependency detected (${(interlocks.cpmCycleTaskIds || []).join(", ")})`,
        clearsWith: "Planner removal of circular task predecessor link",
      });
    }
    const bimIdsFailures = Math.max(0, Number(interlocks.bimIdsCriticalFailures) || 0);
    if (bimIdsFailures > 0) {
      const ruleNote =
        Array.isArray(interlocks.bimIdsFailedRules) && interlocks.bimIdsFailedRules.length > 0
          ? ` (${interlocks.bimIdsFailedRules.join(", ")})`
          : "";
      blockingInterlocks.push({
        code: "BIM_IDS_GFC_HOLD",
        domain: "BIM_BCF_RFI",
        severity: "HIGH",
        summary: `${bimIdsFailures} critical buildingSMART IDS 1.0 compliance failure(s)${ruleNote} holding GFC approval`,
        clearsWith: "Architect / BIM Manager IFC remediation passing all CRITICAL IDS rules",
      });
    }

    if (blockingInterlocks.length > 0) {
      vectors.push({
        vector: "LIFE_SAFETY_AND_FUSION_INTERLOCK",
        status: "BLOCK",
        pointsEarned: 0,
        maxPoints: 0,
        detail: `${blockingInterlocks.length} upstream physics/fusion interlock(s) hard-freezing RTGS release: ${blockingInterlocks.map((b) => b.code).join(", ")}.`,
      });
    }
  }

  const baseScore = vectors.reduce((s, v) => s + v.pointsEarned, 0);
  const interlockPenalty = blockingInterlocks.length > 0 ? Math.min(40, blockingInterlocks.length * 15) : 0;
  const defenseScore = Math.max(0, baseScore - interlockPenalty);

  const releaseDecision: CommercialDefenseGateResult["releaseDecision"] =
    !chainValid || blockingInterlocks.length > 0
      ? "HARD_FREEZE_TAMPER_OR_HOLD"
      : hasLiens || hasCommercialDrift
      ? "CONDITIONAL_RELEASE_WITH_LIEN_DEDUCTION"
      : "CLEAR_FOR_RTGS_RELEASE";

  const effectiveReleaseDecision: CommercialDefenseGateResult["effectiveReleaseDecision"] = !chainValid
    ? "HARD_FREEZE_TAMPER_OR_HOLD"
    : blockingInterlocks.length > 0
    ? "HARD_FREEZE_LIFE_SAFETY_OR_CONFLICT"
    : hasLiens || hasCommercialDrift
    ? "CONDITIONAL_RELEASE_WITH_LIEN_DEDUCTION"
    : "CLEAR_FOR_RTGS_RELEASE";

  const rtgsReleaseBlocked = !chainValid || blockingInterlocks.length > 0;

  return {
    engine: "QUADILLAR_COMMERCIAL_DEFENSE_GATE_V1",
    projectId: snapshot.projectId,
    evaluatedAtIso: new Date().toISOString(),
    defenseScore,
    maxScore: 100,
    releaseDecision,
    effectiveReleaseDecision,
    rtgsReleaseBlocked,
    blockingInterlocks,
    entryCount: snapshot.entryCount,
    raBillCount: raEntries.length,
    offlineCaptureCount: offlineEntries.length,
    totalActiveLienInr: snapshot.totalActiveLienInr,
    activeLienCount: snapshot.activeLiens.length,
    chainValid,
    headSha256: snapshot.chainVerification.headSha256,
    cumulativeCertifiedWorkInr,
    latestCertifiedNetInr,
    approvedExtraItemsInr,
    excludedExtraItemsInr,
    boqOverrunCount,
    auditFlags,
    vectors,
  };
}

export function buildBsa63DossierZip(
  snapshot: ProjectLedgerSnapshot,
  interlocks?: CommercialInterlockContext | null
): {
  zipBuffer: Buffer;
  fileNames: string[];
  defense: CommercialDefenseGateResult;
} {
  const defense = evaluateCommercialDefenseGate(snapshot, interlocks);
  const reversedSet = new Set(snapshot.reversedEntryIds || []);
  const raEntries = snapshot.entries.filter((e) => e.entryType === "RA_BILL" && !reversedSet.has(e.entryId));
  const latestRaEntry: LedgerEntryMetadata | null = raEntries.length > 0 ? raEntries[raEntries.length - 1] : null;
  const remediatedCount = snapshot.entries.filter((e) => e.entryType === "HOLD_RESOLUTION" && !reversedSet.has(e.entryId)).length;
  const reversedCount = reversedSet.size;

  const certLines = [
    "CERTIFICATE UNDER SECTION 63 OF THE BHARATIYA SAKSHYA ADHINIYAM, 2023 (BSA-63)",
    "==============================================================================",
    `Platform          : Quadillar LiveView Governance OS (v${PLATFORM_VERSION})`,
    `Project ID        : ${snapshot.projectId}`,
    `Generated At UTC  : ${defense.evaluatedAtIso}`,
    `Ledger Entries    : ${snapshot.entryCount}`,
    `Chain Integrity   : ${snapshot.chainVerification.valid ? "VERIFIED (100% CANONICAL SHA-256 MATCH)" : "INTEGRITY VIOLATION"}`,
    `Head Chain Digest : ${snapshot.chainVerification.headSha256}`,
    `Defense Decision  : ${defense.effectiveReleaseDecision || defense.releaseDecision} (${defense.defenseScore}/100)`,
    ...(defense.blockingInterlocks && defense.blockingInterlocks.length > 0
      ? [`Active Interlocks : ${defense.blockingInterlocks.length} (${defense.blockingInterlocks.map((b) => b.code).join(", ")})`]
      : []),
    `Active Lien Total : INR ${snapshot.totalActiveLienInr.toFixed(2)} (${snapshot.activeLiens.length} active hold(s))`,
    `Remediated Holds  : ${remediatedCount} (REMEDIATED_FIXED)`,
    `Reversed Entries  : ${reversedCount} (REVERSED_MISTAKE — append-only compensating record, never deleted)`,
    ...(Number(snapshot.pendingCreditAdjustmentsInr) > 0 ? [`Prior-Bill Credit : INR ${Number(snapshot.pendingCreditAdjustmentsInr).toFixed(2)} (carry-forward to next RA Bill)`] : []),
    "------------------------------------------------------------------------------",
    "ATTESTATION",
    "The electronic records bundled in this archive were generated in the regular",
    "course of construction governance by Quadillar LiveView's deterministic compute",
    "kernel, stored in tamper-evident PostgreSQL rows, and linked via recursive",
    "canonical JSON SHA-256 parent-child hashing. Independent verification can be",
    "performed against 06_Full_SHA256_Ledger_Chain.json included in this bundle.",
    "==============================================================================",
  ].join("\n");

  const files: Array<{ name: string; content: Buffer }> = [
    { name: "01_BSA63_Section63_Certificate.txt", content: Buffer.from(certLines, "utf8") },
  ];

  if (latestRaEntry) {
    const bill = latestRaEntry.payload as RaBillCascadeResult;
    const meta = {
      projectId: latestRaEntry.projectId,
      entryId: latestRaEntry.entryId,
      seq: latestRaEntry.seq,
      recordedAt: latestRaEntry.recordedAt,
      recordedByRole: latestRaEntry.recordedByRole,
      prevChainSha256: latestRaEntry.prevChainSha256,
      chainSha256: latestRaEntry.chainSha256,
      interlockSummary: latestRaEntry.interlockSummary,
    };
    const pdfBuf = buildRaBillPdf(bill, meta);
    const xlsxBuf = buildRaBillXlsx(bill, meta);
    const tally = buildRaBillTallyXml(bill, meta);

    files.push(
      { name: "02_Latest_RA_Bill_BSA63.pdf", content: pdfBuf },
      { name: "03_Latest_IS1200_eMB.xlsx", content: xlsxBuf },
      { name: "04_Latest_TallyPrime_Voucher.xml", content: Buffer.from(tally.xml, "utf8") }
    );
  }

  files.push(
    { name: "05_Commercial_Defense_Gate_Report.json", content: Buffer.from(JSON.stringify(defense, null, 2), "utf8") },
    {
      name: "06_Full_SHA256_Ledger_Chain.json",
      content: Buffer.from(
        JSON.stringify(
          {
            projectId: snapshot.projectId,
            chainVerification: snapshot.chainVerification,
            activeLiens: snapshot.activeLiens,
            cumulativeBoqQty: snapshot.cumulativeBoqQty,
            entries: snapshot.entries,
          },
          null,
          snapshot.entries.length > 5 ? undefined : 2
        ),
        "utf8"
      ),
    }
  );

  const zipBuffer = buildZipStore(files);
  return { zipBuffer, fileNames: files.map((f) => f.name), defense };
}
