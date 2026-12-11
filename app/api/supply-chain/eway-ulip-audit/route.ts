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
    const vp = body?.vahanProfile as Record<string, unknown> | undefined;
    if (
      typeof body?.projectId !== "string" || !body.projectId.trim() ||
      typeof body?.ewayBillNo !== "string" || !body.ewayBillNo.trim() ||
      typeof body?.vehiclePlateNo !== "string" || !body.vehiclePlateNo.trim() ||
      typeof body?.supplierGstin !== "string" || !body.supplierGstin.trim() ||
      typeof body?.hsnCode !== "string" || !body.hsnCode.trim() ||
      !vp || typeof vp !== "object" || Array.isArray(vp) ||
      typeof vp.registrationNo !== "string" || !vp.registrationNo.trim() ||
      typeof vp.rcStatus !== "string" ||
      typeof vp.fitnessValidUntilIso !== "string" ||
      !Number.isFinite(Number(vp.gvwKg)) ||
      !Number.isFinite(Number(vp.unladenKg)) ||
      (body.fastagCrossings !== undefined && !Array.isArray(body.fastagCrossings))
    ) {
      return NextResponse.json(
        {
          ok: false,
          error: "Required typed fields: projectId, grnRef, materialCategory, hsnCode (string), supplierGstin (string), ewayBillNo (string), vehiclePlateNo (string), vahanProfile { registrationNo, gvwKg, unladenKg, fitnessValidUntilIso, rcStatus }, fastagCrossings[]",
        },
        { status: 400 }
      );
    }

    const verdict = auditEwayBillWithUlip({
      projectId: body.projectId.trim().toLowerCase(),
      grnRef: String(body.grnRef || `GRN-${Date.now()}`),
      materialCategory: body.materialCategory || "TMT_STEEL",
      hsnCode: body.hsnCode,
      supplierGstin: body.supplierGstin,
      ewayBillNo: body.ewayBillNo,
      ewayValidUntilUtc: String(body.ewayValidUntilUtc || new Date(Date.now() + 86400000).toISOString()),
      ewayDeclaredQtyKg: Number(body.ewayDeclaredQtyKg ?? 0),
      ewayInvoiceValueInr: Number(body.ewayInvoiceValueInr ?? 0),
      vehiclePlateNo: body.vehiclePlateNo,
      gateEntryUtc: String(body.gateEntryUtc || new Date().toISOString()),
      weighbridgeGrossKg: Number(body.weighbridgeGrossKg ?? 0),
      weighbridgeTareKg: Number(body.weighbridgeTareKg ?? 0),
      vahanProfile: {
        registrationNo: String(vp.registrationNo),
        vehicleClass: String(vp.vehicleClass || "HGV"),
        gvwKg: Number(vp.gvwKg),
        unladenKg: Number(vp.unladenKg),
        fitnessValidUntilIso: String(vp.fitnessValidUntilIso),
        rcStatus: vp.rcStatus as "ACTIVE" | "SUSPENDED" | "BLACKLISTED",
      },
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
      { ok: !isFraud, verdict, persistence },
      { status: isFraud ? 409 : 200 }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "E-Way/ULIP audit failed." },
      { status: 500 }
    );
  }
}
