import { NextRequest, NextResponse } from "next/server";
import {
  auditEwayBillWithUlip,
  EwayUlipAuditInput,
} from "@/lib/governance/ulipEwayVerifier";
import { persistGovernanceEvent } from "@/lib/governance/supabaseGovernanceSink";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<EwayUlipAuditInput>;
    if (!body?.projectId || !body?.ewayBillNo || !body?.vehiclePlateNo || !body?.vahanProfile) {
      return NextResponse.json(
        {
          ok: false,
          error: "Required fields: projectId, grnRef, materialCategory, hsnCode, supplierGstin, ewayBillNo, vehiclePlateNo, vahanProfile, fastagCrossings[]",
        },
        { status: 400 }
      );
    }

    const verdict = auditEwayBillWithUlip({
      projectId: String(body.projectId),
      grnRef: String(body.grnRef || `GRN-${Date.now()}`),
      materialCategory: body.materialCategory || "TMT_STEEL",
      hsnCode: String(body.hsnCode || "7214"),
      supplierGstin: String(body.supplierGstin || ""),
      ewayBillNo: String(body.ewayBillNo),
      ewayValidUntilUtc: String(body.ewayValidUntilUtc || new Date(Date.now() + 86400000).toISOString()),
      ewayDeclaredQtyKg: Number(body.ewayDeclaredQtyKg ?? 0),
      ewayInvoiceValueInr: Number(body.ewayInvoiceValueInr ?? 0),
      vehiclePlateNo: String(body.vehiclePlateNo),
      gateEntryUtc: String(body.gateEntryUtc || new Date().toISOString()),
      weighbridgeGrossKg: Number(body.weighbridgeGrossKg ?? 0),
      weighbridgeTareKg: Number(body.weighbridgeTareKg ?? 0),
      vahanProfile: body.vahanProfile,
      fastagCrossings: Array.isArray(body.fastagCrossings) ? body.fastagCrossings : [],
    });

    const isFraud = verdict.gateDecision === "HOLD_PAYMENT_FRAUD_ALERT";
    const persistence = await persistGovernanceEvent({
      projectId: verdict.projectId,
      governor: "ULIP-EWAY-GUARD",
      summary: `[${verdict.gateDecision}] ${verdict.grnRef} • ${verdict.vehiclePlateNo} (${verdict.materialCategory}) • Hold INR ${verdict.financialImpact.recommendedPaymentHoldInr.toLocaleString("en-IN")} • Flags=${verdict.fraudFlags.length}`,
      evidenceSha256: verdict.evidenceSha256,
      lockEscrow: isFraud,
      ncrId: isFraud ? `NCR-ULIP-${verdict.grnRef.replace(/[^A-Z0-9]/gi, "").slice(-8)}` : undefined,
      bimZoneId: "GATE-WEIGHBRIDGE",
      bitId: "GATE-01",
      structuralElement: `Supply Gate ${verdict.grnRef} (${verdict.vehiclePlateNo} / ${verdict.materialCategory})`,
      concreteGrade: "N/A",
      isCodeClause: "GSTN E-Way Bill + ULIP VAHAN/FASTag Anti-Fraud",
      withholdingLienInr: verdict.financialImpact.recommendedPaymentHoldInr,
      blockingReason: verdict.fraudFlags.join("; "),
    });

    return NextResponse.json(
      { ok: true, verdict, persistence },
      { status: isFraud ? 409 : 200 }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "E-Way/ULIP audit failed." },
      { status: 500 }
    );
  }
}
