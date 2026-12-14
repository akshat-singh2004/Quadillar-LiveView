import { requireV1ApiSession } from "@/lib/server/v1ApiGuard";
import { NextRequest, NextResponse } from "next/server";
import { auditNablCubeReport, CubeAuditInput } from "@/lib/governance/nablUlrVerifier";
import { persistGovernanceEvent } from "@/lib/governance/supabaseGovernanceSink";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import { claimAtomicLock } from "@/lib/governance/atomicClaimLock";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const __v1Auth = await requireV1ApiSession(req);
  if (!__v1Auth.ok) return __v1Auth.response;
  try {
    const parsed = await parseJsonObject(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data as Partial<CubeAuditInput>;

    if (
      typeof body?.projectId !== "string" || !body.projectId.trim() ||
      typeof body?.elementTag !== "string" || !body.elementTag.trim() ||
      typeof body?.ulrRawOrQrText !== "string" || !body.ulrRawOrQrText.trim() ||
      !Array.isArray(body?.cubeStrengthsMpa)
    ) {
      return NextResponse.json(
        {
          ok: false,
          error: "Required fields: projectId, elementTag, ulrRawOrQrText, reportDateIso, concreteGrade, testAgeDays, cubeStrengthsMpa[]",
        },
        { status: 400 }
      );
    }

    const normalizedProjectId = body.projectId.trim().toLowerCase();
    const elementTag = body.elementTag.trim();

    const verdict = auditNablCubeReport({
      projectId: normalizedProjectId,
      elementTag,
      elementGlobalId: typeof body.elementGlobalId === "string" ? body.elementGlobalId : undefined,
      ulrRawOrQrText: body.ulrRawOrQrText,
      reportDateIso: String(body.reportDateIso || new Date().toISOString().slice(0, 10)),
      pourDateIso: typeof body.pourDateIso === "string" ? body.pourDateIso : undefined,
      concreteGrade: String(body.concreteGrade || "M30"),
      testAgeDays: Number(body.testAgeDays ?? 28),
      cubeStrengthsMpa: body.cubeStrengthsMpa.map(Number),
      claimedAccreditedLab: body.claimedAccreditedLab !== false,
    });

    // N5 Atomic Anti-Photocopy Lock: PostgreSQL UNIQUE(project_id, seq) prevents parallel TOCTOU replay
    if (verdict.gateDecision === "RELEASE_MILESTONE" && verdict.ulr.validFormat && verdict.ulr.normalizedUlr) {
      const ownerSig = `${normalizedProjectId}|${elementTag}`;
      const claim = await claimAtomicLock({
        namespace: "ulr",
        key: verdict.ulr.normalizedUlr,
        ownerSignature: ownerSig,
        metadata: { projectId: normalizedProjectId, elementTag, ulr: verdict.ulr.normalizedUlr },
        allowSameOwner: true,
      });
      if (claim.status === "CONFLICT_FOREIGN_OWNER") {
        verdict.fraudFlags.push(
          `Atomic photocopy/replay block: NABL ULR '${verdict.ulr.normalizedUlr}' is already bound to '${claim.existingOwner}'.`
        );
        verdict.gateDecision = "HOLD_ESCROW_NCR";
      }
    }

    const isHold = verdict.gateDecision === "HOLD_ESCROW_NCR";
    const reasonText = [...verdict.fraudFlags, ...verdict.is456Check.failures].join("; ");

    const persistence = await persistGovernanceEvent({
      projectId: verdict.projectId,
      governor: "NABL-ULR-GATE",
      summary: `[${verdict.gateDecision}] ${verdict.elementTag} (${verdict.is456Check.grade}) • ULR=${verdict.ulr.normalizedUlr} • Mean=${verdict.is456Check.meanMpa} MPa${reasonText ? " • " + reasonText : ""}`,
      evidenceSha256: verdict.evidenceSha256,
      lockEscrow: isHold,
      ncrId: isHold ? `NCR-NABL-${verdict.elementTag.replace(/[^A-Z0-9]/gi, "").slice(0, 10)}-${verdict.evidenceSha256.slice(0, 6).toUpperCase()}` : undefined,
      bimZoneId: verdict.elementGlobalId || verdict.elementTag,
      bitId: "BIT-4",
      structuralElement: `${verdict.elementTag} (${verdict.is456Check.grade} Cube Test)`,
      concreteGrade: verdict.is456Check.grade,
      isCodeClause: "IS 456:2000 Table 11 + NABL ULR Anti-Fraud",
      withholdingLienInr: isHold ? 450000 : 0,
      blockingReason: reasonText || "NABL/IS 456 cube verification hold.",
    });

    return NextResponse.json(
      { ok: verdict.gateDecision === "RELEASE_MILESTONE", verdict, persistence },
      { status: verdict.gateDecision === "RELEASE_MILESTONE" ? 200 : 409 }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "NABL audit failed." },
      { status: 500 }
    );
  }
}
