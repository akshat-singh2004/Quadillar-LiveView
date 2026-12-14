import { requireV1ApiSession } from "@/lib/server/v1ApiGuard";
import { NextRequest, NextResponse } from "next/server";
import {
  auditEwayBillWithUlip,
  EwayUlipAuditInput,
} from "@/lib/governance/ulipEwayVerifier";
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
    const body = parsed.data as Partial<EwayUlipAuditInput>;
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

    const normalizedProjectId = body.projectId.trim().toLowerCase();
    const grnRef = String(body.grnRef || `GRN-${Date.now()}`).trim();

    const verdict = auditEwayBillWithUlip({
      projectId: normalizedProjectId,
      grnRef,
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

    // N4 Atomic E-Way Bill Anti-Recycling Lock: same 12-digit EWB cannot clear two different GRNs
    if (verdict.gateDecision === "RELEASE_GRN_GATE" && verdict.triangulation.ewayFormatValid && verdict.ewayBillNo) {
      const ownerSig = `${normalizedProjectId}|${grnRef}`;
      const claim = await claimAtomicLock({
        namespace: "eway",
        key: verdict.ewayBillNo,
        ownerSignature: ownerSig,
        metadata: { projectId: normalizedProjectId, grnRef, ewayBillNo: verdict.ewayBillNo },
        allowSameOwner: true,
      });
      if (claim.status === "CONFLICT_FOREIGN_OWNER") {
        verdict.fraudFlags.push(
          `Recycled/replayed GSTN E-Way Bill '${verdict.ewayBillNo}' already consumed by '${claim.existingOwner}'.`
        );
        verdict.gateDecision = "HOLD_PAYMENT_FRAUD_ALERT";
        verdict.financialImpact.recommendedPaymentHoldInr = Number(verdict.financialImpact.invoiceValueInr.toFixed(2));
      }
    }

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
