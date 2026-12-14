import { requireV1ApiSession } from "@/lib/server/v1ApiGuard";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import { NextRequest, NextResponse } from "next/server";
import {
  evaluateConcreteMaturity,
  parseChirpStackPayload,
} from "@/lib/governance/concreteMaturityGate";
import { persistGovernanceEvent } from "@/lib/governance/supabaseGovernanceSink";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const __v1Auth = await requireV1ApiSession(req, { requireWriteRole: true });
  if (!__v1Auth.ok) return __v1Auth.response;
  try {
    const __parsed = await parseJsonObject(req);
    if (!__parsed.ok) return __parsed.response;
    const raw = __parsed.data as Record<string, unknown>;
    if (!raw || typeof raw !== "object") {
      return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
    }
    const parsed = parseChirpStackPayload(raw);
    const verdict = evaluateConcreteMaturity(parsed);

    const isThermalHold = verdict.deshutteringDecision === "THERMAL_CRACK_INTERVENTION";
    const persistence = await persistGovernanceEvent({
      projectId: verdict.projectId,
      governor: "LORAWAN-MATURITY-OS",
      summary: `[${verdict.deshutteringDecision}] ${verdict.pourId} (${verdict.concreteGrade}) • Est=${verdict.metrics.estimatedStrengthMpa} MPa • Peak=${verdict.metrics.peakCoreTempC}C • dT=${verdict.metrics.maxThermalDifferentialC}C`,
      evidenceSha256: verdict.evidenceSha256,
      lockEscrow: isThermalHold,
      ncrId: isThermalHold ? `NCR-THERM-${verdict.pourId.replace(/[^A-Z0-9]/gi, "").slice(-8)}` : undefined,
      bimZoneId: verdict.elementGlobalId || verdict.pourId,
      bitId: "BIT-4",
      structuralElement: `${verdict.pourId} (${verdict.concreteGrade} LoRaWAN Curing)`,
      concreteGrade: verdict.concreteGrade,
      isCodeClause: "ASTM C1074 / IS 456 Cl. 11.3.1 Thermal & Maturity Gate",
      withholdingLienInr: isThermalHold ? 525000 : 0,
      blockingReason: [...verdict.thermalAlerts, ...verdict.blockingReasons].join("; "),
    });

    const httpStatus = verdict.deshutteringDecision === "APPROVE_DESHUTTERING" ? 200 : 409;
    return NextResponse.json({ ok: true, verdict, persistence }, { status: httpStatus });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "LoRaWAN concrete maturity audit failed." },
      { status: 500 }
    );
  }
}
