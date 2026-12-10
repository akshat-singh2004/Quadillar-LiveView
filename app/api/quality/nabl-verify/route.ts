import { NextRequest, NextResponse } from "next/server";
import { auditNablCubeReport, CubeAuditInput } from "@/lib/governance/nablUlrVerifier";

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
    return NextResponse.json({ ok: true, verdict });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "NABL audit failed." },
      { status: 500 }
    );
  }
}
