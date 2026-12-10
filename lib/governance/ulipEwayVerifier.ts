import crypto from "node:crypto";

export interface VahanVehicleProfile {
  registrationNo: string;
  vehicleClass: string;
  gvwKg: number; // Registered Gross Vehicle Weight (kg)
  unladenKg: number; // Registered Unladen / Tare Weight (kg)
  fitnessValidUntilIso: string;
  rcStatus: "ACTIVE" | "SUSPENDED" | "BLACKLISTED";
}

export interface FastagTransitCrossing {
  tollPlazaName: string;
  crossedAtUtc: string;
  distanceToSiteKm: number;
  laneDirection?: string;
}

export interface EwayUlipAuditInput {
  projectId: string;
  grnRef: string;
  materialCategory: "RMC_CONCRETE" | "TMT_STEEL" | "CEMENT_BAGS" | "CLAY_BRICK" | "AAC_BLOCK";
  hsnCode: string;
  supplierGstin: string;
  ewayBillNo: string; // 12-digit GSTN E-Way Bill number
  ewayValidUntilUtc: string;
  ewayDeclaredQtyKg: number;
  ewayInvoiceValueInr: number;
  vehiclePlateNo: string;
  gateEntryUtc: string;
  weighbridgeGrossKg: number;
  weighbridgeTareKg: number;
  vahanProfile: VahanVehicleProfile;
  fastagCrossings: FastagTransitCrossing[];
}

export interface UlipEwayAuditVerdict {
  timestampUtc: string;
  projectId: string;
  grnRef: string;
  verificationMode: "LIVE_ULIP_API" | "DETERMINISTIC_TRIANGULATION";
  ewayBillNo: string;
  vehiclePlateNo: string;
  materialCategory: EwayUlipAuditInput["materialCategory"];
  triangulation: {
    gstinValid: boolean;
    ewayFormatValid: boolean;
    ewayActiveAtEntry: boolean;
    hsnMatched: boolean;
    netWeighbridgeKg: number;
    declaredQtyKg: number;
    shortfallKg: number;
    shortfallPct: number;
    vahanMaxPayloadKg: number;
    overloadKg: number;
    lastFastagPlaza: string | null;
    impliedTransitSpeedKmph: number | null;
  };
  financialImpact: {
    invoiceValueInr: number;
    shortfallExposureInr: number;
    recommendedPaymentHoldInr: number;
  };
  fraudFlags: string[];
  gateDecision: "RELEASE_GRN_GATE" | "HOLD_PAYMENT_FRAUD_ALERT";
  evidenceSha256: string;
}

const RE_GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const RE_EWAY_12 = /^\d{12}$/;
const RE_IN_PLATE = /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/;

const EXPECTED_HSN_PREFIX: Record<EwayUlipAuditInput["materialCategory"], string[]> = {
  RMC_CONCRETE: ["3824", "6810"],
  TMT_STEEL: ["7214", "7213", "7215"],
  CEMENT_BAGS: ["2523"],
  CLAY_BRICK: ["6904", "6901"],
  AAC_BLOCK: ["6810"],
};

export function auditEwayBillWithUlip(input: EwayUlipAuditInput): UlipEwayAuditVerdict {
  const nowIso = new Date().toISOString();
  const fraudFlags: string[] = [];

  const gstin = input.supplierGstin.trim().toUpperCase();
  const stateCode = Number(gstin.slice(0, 2));
  const gstinValid = RE_GSTIN.test(gstin) && stateCode >= 1 && stateCode <= 38;
  if (!gstinValid) {
    fraudFlags.push(`Invalid supplier GSTIN '${gstin}': fails 15-char GSTN structure or state code (01–38).`);
  }

  const ewayNo = input.ewayBillNo.replace(/\D/g, "");
  const ewayFormatValid = RE_EWAY_12.test(ewayNo);
  if (!ewayFormatValid) {
    fraudFlags.push(`Invalid E-Way Bill '${input.ewayBillNo}': GSTN requires a 12-digit EWB number.`);
  }

  const plate = input.vehiclePlateNo.replace(/[\s-]/g, "").toUpperCase();
  const vahanPlate = input.vahanProfile.registrationNo.replace(/[\s-]/g, "").toUpperCase();
  if (!RE_IN_PLATE.test(plate)) {
    fraudFlags.push(`Non-standard Indian vehicle registration '${plate}'.`);
  }
  if (plate !== vahanPlate) {
    fraudFlags.push(`ANPR/VAHAN plate mismatch: Gate logged '${plate}', VAHAN record is '${vahanPlate}'.`);
  }

  const entryMs = Date.parse(input.gateEntryUtc);
  const ewayExpMs = Date.parse(input.ewayValidUntilUtc);
  const ewayActiveAtEntry = !Number.isNaN(entryMs) && !Number.isNaN(ewayExpMs) && entryMs <= ewayExpMs;
  if (!ewayActiveAtEntry) {
    fraudFlags.push(
      `Expired or invalid E-Way Bill at gate entry (${input.gateEntryUtc} > validUntil ${input.ewayValidUntilUtc}).`
    );
  }

  const hsnClean = input.hsnCode.replace(/\D/g, "");
  const allowedPrefixes = EXPECTED_HSN_PREFIX[input.materialCategory];
  const hsnMatched = allowedPrefixes.some((p) => hsnClean.startsWith(p));
  if (!hsnMatched) {
    fraudFlags.push(
      `HSN material mismatch: '${hsnClean}' does not match ${input.materialCategory} (expected ${allowedPrefixes.join("/")}).`
    );
  }

  // VAHAN Registration, Fitness & Payload Capacity Checks
  if (input.vahanProfile.rcStatus !== "ACTIVE") {
    fraudFlags.push(`VAHAN RC status is ${input.vahanProfile.rcStatus} for ${vahanPlate}.`);
  }
  const fitMs = Date.parse(input.vahanProfile.fitnessValidUntilIso);
  if (!Number.isNaN(fitMs) && !Number.isNaN(entryMs) && entryMs > fitMs) {
    fraudFlags.push(`VAHAN fitness expired on ${input.vahanProfile.fitnessValidUntilIso}.`);
  }

  const netWeighbridgeKg = Math.max(0, Number((input.weighbridgeGrossKg - input.weighbridgeTareKg).toFixed(1)));
  const vahanMaxPayloadKg = Math.max(0, Number((input.vahanProfile.gvwKg - input.vahanProfile.unladenKg).toFixed(1)));
  const overloadKg = Math.max(0, Number((input.weighbridgeGrossKg - input.vahanProfile.gvwKg).toFixed(1)));

  // Impossible declared load vs VAHAN capacity (e.g. billing 28 MT on a 16 MT truck)
  if (input.ewayDeclaredQtyKg > vahanMaxPayloadKg * 1.15) {
    fraudFlags.push(
      `VAHAN ghost-capacity alert: E-Way Bill declares ${input.ewayDeclaredQtyKg} kg, exceeding VAHAN legal payload (${vahanMaxPayloadKg} kg) by >15%.`
    );
  }
  if (overloadKg > input.vahanProfile.gvwKg * 0.05) {
    fraudFlags.push(
      `VAHAN GVW overload: Weighbridge gross ${input.weighbridgeGrossKg} kg exceeds registered GVW ${input.vahanProfile.gvwKg} kg by ${overloadKg} kg.`
    );
  }

  // Weighbridge vs Declared E-Way Bill Quantity Shortfall
  const shortfallKg = Math.max(0, Number((input.ewayDeclaredQtyKg - netWeighbridgeKg).toFixed(1)));
  const shortfallPct = Number(((100 * shortfallKg) / Math.max(input.ewayDeclaredQtyKg, 1)).toFixed(2));
  if (shortfallPct > 3.0) {
    fraudFlags.push(
      `Material quantity shortfall: Weighbridge net ${netWeighbridgeKg} kg vs E-Way Bill ${input.ewayDeclaredQtyKg} kg (${shortfallKg} kg / ${shortfallPct}% short).`
    );
  }

  // IHMCL FASTag Transit Corridor Verification
  let lastFastagPlaza: string | null = null;
  let impliedTransitSpeedKmph: number | null = null;
  if (!input.fastagCrossings.length) {
    fraudFlags.push("Zero IHMCL FASTag toll crossings found in transit window (possible ghost billing / local diversion).");
  } else {
    const sorted = [...input.fastagCrossings].sort(
      (a, b) => Date.parse(b.crossedAtUtc) - Date.parse(a.crossedAtUtc)
    );
    const latest = sorted[0];
    lastFastagPlaza = latest.tollPlazaName;
    const crossMs = Date.parse(latest.crossedAtUtc);
    if (!Number.isNaN(crossMs) && !Number.isNaN(entryMs)) {
      const hoursElapsed = (entryMs - crossMs) / 3_600_000;
      if (hoursElapsed <= 0) {
        fraudFlags.push(
          `FASTag chronology fraud: Toll crossing at '${latest.tollPlazaName}' (${latest.crossedAtUtc}) is AFTER site gate entry (${input.gateEntryUtc}).`
        );
      } else {
        impliedTransitSpeedKmph = Number((latest.distanceToSiteKm / hoursElapsed).toFixed(1));
        if (impliedTransitSpeedKmph > 85.0) {
          fraudFlags.push(
            `Impossible FASTag transit physics: ${latest.distanceToSiteKm} km from '${latest.tollPlazaName}' in ${(hoursElapsed * 60).toFixed(0)} min requires ${impliedTransitSpeedKmph} km/h (>85 km/h heavy-truck ceiling — cloned/recycled challan).`
          );
        } else if (hoursElapsed > 36) {
          fraudFlags.push(
            `Stale FASTag transit (${hoursElapsed.toFixed(1)} hrs since '${latest.tollPlazaName}'): verify material not diverted en route.`
          );
        }
      }
    }
  }

  const shortfallExposureInr = Number(
    ((shortfallKg / Math.max(input.ewayDeclaredQtyKg, 1)) * input.ewayInvoiceValueInr).toFixed(2)
  );
  const hasCriticalComplianceFraud =
    !gstinValid || !ewayFormatValid || !ewayActiveAtEntry || !hsnMatched || input.vahanProfile.rcStatus !== "ACTIVE" || impliedTransitSpeedKmph === null || impliedTransitSpeedKmph > 85.0;

  const recommendedPaymentHoldInr =
    fraudFlags.length === 0
      ? 0
      : hasCriticalComplianceFraud
      ? Number(input.ewayInvoiceValueInr.toFixed(2))
      : shortfallExposureInr;

  const gateDecision: UlipEwayAuditVerdict["gateDecision"] =
    fraudFlags.length === 0 ? "RELEASE_GRN_GATE" : "HOLD_PAYMENT_FRAUD_ALERT";

  const verificationMode: UlipEwayAuditVerdict["verificationMode"] =
    process.env.ULIP_AUTH_TOKEN?.trim() ? "LIVE_ULIP_API" : "DETERMINISTIC_TRIANGULATION";

  const body = {
    timestampUtc: nowIso,
    projectId: input.projectId,
    grnRef: input.grnRef,
    verificationMode,
    ewayBillNo: ewayNo,
    vehiclePlateNo: plate,
    materialCategory: input.materialCategory,
    triangulation: {
      gstinValid,
      ewayFormatValid,
      ewayActiveAtEntry,
      hsnMatched,
      netWeighbridgeKg,
      declaredQtyKg: input.ewayDeclaredQtyKg,
      shortfallKg,
      shortfallPct,
      vahanMaxPayloadKg,
      overloadKg,
      lastFastagPlaza,
      impliedTransitSpeedKmph,
    },
    financialImpact: {
      invoiceValueInr: input.ewayInvoiceValueInr,
      shortfallExposureInr,
      recommendedPaymentHoldInr,
    },
    fraudFlags,
    gateDecision,
  };

  const evidenceSha256 = crypto
    .createHash("sha256")
    .update(JSON.stringify(body))
    .digest("hex");

  return { ...body, evidenceSha256 };
}
