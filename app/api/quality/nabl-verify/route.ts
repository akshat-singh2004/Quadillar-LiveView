import { NextRequest, NextResponse } from "next/server";
import { auditNablCubeReport, CubeAuditInput } from "@/lib/governance/nablUlrVerifier";
import { persistGovernanceEvent } from "@/lib/governance/supabaseGovernanceSink";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<CubeAuditInput>;
    if (!body?.projectId || !body?.elementTag || !body?.ulrRawOrQrText || !Array.isArray(body?.cubeStrengthsMpa)) {
      return NextResponse.json(
        {
          ok: false,
          error: "Required fields: projectId, elementTag, ulrRawOrQrText, reportDateIso, concreteGrade, testAgeDays, cubeStrengthsMpa[]",
        },
        { status: 400 }
      );
    }

    const verdict = auditNablCubeReport({
      projectId: String(body.projectId),
      elementTag: String(body.elementTag),
      elementGlobalId: body.elementGlobalId ? String(body.elementGlobalId) : undefined,
      ulrRawOrQrText: String(body.ulrRawOrQrText),
      reportDateIso: String(body.reportDateIso || new Date().toISOString().slice(0, 10)),
      concreteGrade: String(body.concreteGrade || "M30"),
      testAgeDays: Number(body.testAgeDays || 28),
      cubeStrengthsMpa: body.cubeStrengthsMpa.map(Number),
      claimedAccreditedLab: body.claimedAccreditedLab !== false,
    });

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

    return NextResponse.json({ ok: verdict.gateDecision === "RELEASE_MILESTONE", verdict, persistence }, { status: verdict.gateDecision === "RELEASE_MILESTONE" ? 200 : 409 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "NABL audit failed." },
      { status: 500 }
    );
  }
}
