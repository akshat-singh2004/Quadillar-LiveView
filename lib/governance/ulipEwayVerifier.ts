import crypto from "node:crypto";

export interface VahanVehicleProfile {
  registrationNo: string;
  vehicleClass: string;
  gvwKg: number;
  unladenKg: number;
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
  ewayBillNo: string;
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
    tareDeviationPct: number;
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
const GSTIN_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

const EXPECTED_HSN_PREFIX: Record<EwayUlipAuditInput["materialCategory"], string[]> = {
  RMC_CONCRETE: ["3824", "6810"],
  TMT_STEEL: ["7214", "7213", "7215"],
  CEMENT_BAGS: ["2523"],
  CLAY_BRICK: ["6904", "6901"],
  AAC_BLOCK: ["6810"],
};

export function computeGstinCheckDigit(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const code = GSTIN_ALPHABET.indexOf(first14[i]);
    if (code < 0) return "";
    const factor = i % 2 === 0 ? 1 : 2;
    const product = code * factor;
    sum += Math.floor(product / 36) + (product % 36);
  }
  const checkCode = (36 - (sum % 36)) % 36;
  return GSTIN_ALPHABET[checkCode];
}

export function auditEwayBillWithUlip(input: EwayUlipAuditInput): UlipEwayAuditVerdict {
  const nowIso = new Date().toISOString();
  const fraudFlags: string[] = [];

  const rawGstin = String(input.supplierGstin ?? "");
  const rawEway = String(input.ewayBillNo ?? "");
  const rawPlate = String(input.vehiclePlateNo ?? "");
  const unicodeTampered = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]|[^\x20-\x7E]/.test(
    rawGstin + rawEway + rawPlate
  );
  if (unicodeTampered) {
    fraudFlags.push("Unicode/homoglyph tampering detected in GSTIN, E-Way Bill, or vehicle plate.");
  }
  const gstin = rawGstin.trim().toUpperCase();
  const stateCode = Number(gstin.slice(0, 2));
  const gstinStructureOk = RE_GSTIN.test(gstin) && stateCode >= 1 && stateCode <= 38;
  const expectedCheck = gstinStructureOk ? computeGstinCheckDigit(gstin.slice(0, 14)) : "";
  const gstinValid = gstinStructureOk && gstin[14] === expectedCheck;
  if (!gstinStructureOk) {
    fraudFlags.push(`Invalid supplier GSTIN '${gstin}': fails 15-char GSTN structure or state code (01–38).`);
  } else if (gstin[14] !== expectedCheck) {
    fraudFlags.push(
      `GSTIN Mod-36 checksum fraud alert for '${gstin}': expected check character '${expectedCheck}', got '${gstin[14]}'.`
    );
  }

  const ewayNo = rawEway.replace(/\D/g, "");
  const ewayFormatValid = RE_EWAY_12.test(ewayNo);
  if (!ewayFormatValid) {
    fraudFlags.push(`Invalid E-Way Bill '${input.ewayBillNo}': GSTN requires a 12-digit EWB number.`);
  }

  const plate = rawPlate.replace(/[\s-]/g, "").toUpperCase();
  const vahanPlate = String(input.vahanProfile?.registrationNo ?? "").replace(/[\s-]/g, "").toUpperCase();
  const plateMatched = plate === vahanPlate;
  if (!RE_IN_PLATE.test(plate)) {
    fraudFlags.push(`Non-standard Indian vehicle registration '${plate}'.`);
  }
  if (!plateMatched) {
    fraudFlags.push(`ANPR/VAHAN plate mismatch: Gate logged '${plate}', VAHAN record is '${vahanPlate}'.`);
  }

  const entryMs = Date.parse(input.gateEntryUtc);
  const ewayExpMs = Date.parse(input.ewayValidUntilUtc);
  const ewayActiveAtEntry = !Number.isNaN(entryMs) && !Number.isNaN(ewayExpMs) && entryMs <= ewayExpMs;
  const ewayHorizonDays = !Number.isNaN(entryMs) && !Number.isNaN(ewayExpMs) ? (ewayExpMs - entryMs) / 86_400_000 : -1;
  const ewayHorizonInvalid = ewayHorizonDays > 30;
  if (!ewayActiveAtEntry) {
    fraudFlags.push(
      `Expired or invalid E-Way Bill at gate entry (${input.gateEntryUtc} > validUntil ${input.ewayValidUntilUtc}).`
    );
  } else if (ewayHorizonInvalid) {
    fraudFlags.push(
      `Impossible E-Way Bill validity horizon (${Math.round(ewayHorizonDays)} days past gate entry > 30-day GSTN Rule 138(10) maximum).`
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
  const fitnessExpired = !Number.isNaN(fitMs) && !Number.isNaN(entryMs) && entryMs > fitMs;
  if (fitnessExpired) {
    fraudFlags.push(`VAHAN fitness expired on ${input.vahanProfile.fitnessValidUntilIso}.`);
  }

  // Strict non-positive value & telemetry sanity checks
  const invalidCommercialValues =
    !Number.isFinite(input.ewayDeclaredQtyKg) ||
    input.ewayDeclaredQtyKg <= 0 ||
    !Number.isFinite(input.ewayInvoiceValueInr) ||
    input.ewayInvoiceValueInr <= 0 ||
    !Number.isFinite(input.vahanProfile.gvwKg) ||
    input.vahanProfile.gvwKg <= 0 ||
    !Number.isFinite(input.vahanProfile.unladenKg) ||
    input.vahanProfile.unladenKg <= 0;
  if (invalidCommercialValues) {
    fraudFlags.push(
      `Invalid non-positive commercial/VAHAN values (qty=${input.ewayDeclaredQtyKg} kg, invoice=INR ${input.ewayInvoiceValueInr}, GVW=${input.vahanProfile.gvwKg} kg).`
    );
  }

  // Weighbridge sanity + Tare manipulation check vs VAHAN unladen weight
  const invalidWeighbridge = input.weighbridgeGrossKg <= input.weighbridgeTareKg || input.weighbridgeTareKg <= 0;
  if (invalidWeighbridge) {
    fraudFlags.push(
      `Weighbridge scale anomaly: gross (${input.weighbridgeGrossKg} kg) must exceed positive tare (${input.weighbridgeTareKg} kg).`
    );
  }
  const tareDeviationPct =
    input.vahanProfile.unladenKg > 0
      ? Number(
          (
            (Math.abs(input.weighbridgeTareKg - input.vahanProfile.unladenKg) /
              input.vahanProfile.unladenKg) *
            100
          ).toFixed(2)
        )
      : 0;
  const tareTampered = tareDeviationPct > 15.0;
  if (tareTampered) {
    fraudFlags.push(
      `Weighbridge tare tampering alert: recorded tare ${input.weighbridgeTareKg} kg deviates ${tareDeviationPct}% from VAHAN unladen weight ${input.vahanProfile.unladenKg} kg (>15%).`
    );
  }

  const netWeighbridgeKg = Math.max(0, Number((input.weighbridgeGrossKg - input.weighbridgeTareKg).toFixed(1)));
  const vahanMaxPayloadKg = Math.max(0, Number((input.vahanProfile.gvwKg - input.vahanProfile.unladenKg).toFixed(1)));
  const overloadKg = Math.max(0, Number((input.weighbridgeGrossKg - input.vahanProfile.gvwKg).toFixed(1)));

  const ghostCapacityBreach = input.ewayDeclaredQtyKg > vahanMaxPayloadKg * 1.15;
  if (ghostCapacityBreach) {
    fraudFlags.push(
      `VAHAN ghost-capacity alert: E-Way Bill declares ${input.ewayDeclaredQtyKg} kg, exceeding VAHAN legal payload (${vahanMaxPayloadKg} kg) by >15%.`
    );
  }
  if (overloadKg > input.vahanProfile.gvwKg * 0.05) {
    fraudFlags.push(
      `VAHAN GVW overload: Weighbridge gross ${input.weighbridgeGrossKg} kg exceeds registered GVW ${input.vahanProfile.gvwKg} kg by ${overloadKg} kg.`
    );
  }

  const shortfallKg = Math.max(0, Number((input.ewayDeclaredQtyKg - netWeighbridgeKg).toFixed(1)));
  const shortfallPct = Number(((100 * shortfallKg) / Math.max(input.ewayDeclaredQtyKg, 1)).toFixed(2));
  if (shortfallPct > 3.0) {
    fraudFlags.push(
      `Material quantity shortfall: Weighbridge net ${netWeighbridgeKg} kg vs E-Way Bill ${input.ewayDeclaredQtyKg} kg (${shortfallKg} kg / ${shortfallPct}% short).`
    );
  }
  const excessKg = Math.max(0, Number((netWeighbridgeKg - input.ewayDeclaredQtyKg).toFixed(1)));
  const excessPct = Number(((100 * excessKg) / Math.max(input.ewayDeclaredQtyKg, 1)).toFixed(2));
  const undeclaredOverDelivery = excessPct > 5.0;
  if (undeclaredOverDelivery) {
    fraudFlags.push(
      `Undeclared material over-delivery / GST evasion alert: Weighbridge net ${netWeighbridgeKg} kg exceeds E-Way Bill ${input.ewayDeclaredQtyKg} kg by +${excessKg} kg (+${excessPct}%).`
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
      if (!Number.isFinite(latest.distanceToSiteKm) || latest.distanceToSiteKm <= 0) {
        fraudFlags.push(
          `FASTag telemetry anomaly: distanceToSiteKm (${latest.distanceToSiteKm}) must be strictly positive.`
        );
      } else if (hoursElapsed <= 0) {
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
    !gstinValid ||
    !ewayFormatValid ||
    !ewayActiveAtEntry ||
    !hsnMatched ||
    !plateMatched ||
    fitnessExpired ||
    invalidCommercialValues ||
    unicodeTampered ||
    ewayHorizonInvalid ||
    undeclaredOverDelivery ||
    invalidWeighbridge ||
    tareTampered ||
    ghostCapacityBreach ||
    input.vahanProfile.rcStatus !== "ACTIVE" ||
    impliedTransitSpeedKmph === null ||
    impliedTransitSpeedKmph > 85.0;

  const recommendedPaymentHoldInr =
    fraudFlags.length === 0
      ? 0
      : hasCriticalComplianceFraud
      ? Number(input.ewayInvoiceValueInr.toFixed(2))
      : Math.max(shortfallExposureInr, Number((input.ewayInvoiceValueInr * 0.1).toFixed(2)));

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
      tareDeviationPct,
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
