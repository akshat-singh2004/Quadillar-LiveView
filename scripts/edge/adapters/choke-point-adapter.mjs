#!/usr/bin/env node
/**
 * Quadillar LiveView — Choke-Point Sensor Adapter (Hoist / CT Clamp / Weighbridge)
 * Normalizes raw Modbus/RS-485/GPIO/CSV field readings into Quadillar telemetry frames
 * and forwards them to the local offline-buffered Edge Gateway (http://127.0.0.1:4190/ingest).
 *
 * Usage:
 *   node scripts/edge/adapters/choke-point-adapter.mjs --dry-run
 *   node scripts/edge/adapters/choke-point-adapter.mjs --input ./shift-readings.ndjson --gateway http://127.0.0.1:4190
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function normalizeRawSensorReading(raw, defaults = {}) {
  const kind = String(raw.kind || raw.sensorType || "").trim().toUpperCase();
  const projectId = raw.projectId || defaults.projectId || "QCT-PILOT-01";
  const zoneId = String(raw.zoneId || defaults.zoneId || "FLOOR-01").trim().toUpperCase();

  if (kind === "HOIST_PULSE" || kind === "MATERIAL_HOIST_COUNTER") {
    const payloadKg = Number(raw.payloadKg ?? raw.loadKg ?? 0);
    const ratedCapacityKg = Number(raw.ratedCapacityKg ?? 1500);
    const overload = payloadKg > ratedCapacityKg;
    return {
      projectId,
      deviceId: String(raw.deviceId || "HOIST-NORTH-01"),
      protocol: "MODBUS_TCP",
      category: "MATERIAL_HOIST_COUNTER",
      applyToGovernor: overload,
      data: {
        zoneId,
        tripCount: Math.max(0, Number(raw.tripCount ?? raw.pulses ?? 1)),
        targetFloor: Number(raw.targetFloor ?? raw.floor ?? 1),
        payloadKg,
        ratedCapacityKg,
        materialType: String(raw.materialType || "AAC_BLOCKS"),
      },
    };
  }

  if (kind === "CT_CLAMP" || kind === "POWER_CLAMP_SENSOR") {
    const currentAmps = Number(raw.currentAmps ?? raw.amps ?? 0);
    const maxSafeAmps = Number(raw.maxSafeAmps ?? 65);
    const overload = currentAmps > maxSafeAmps;
    return {
      projectId,
      deviceId: String(raw.deviceId || "CLAMP-MIXER-01"),
      protocol: "MODBUS_TCP",
      category: "POWER_CLAMP_SENSOR",
      applyToGovernor: overload,
      data: {
        zoneId,
        equipmentType: String(raw.equipmentType || "CONCRETE_MIXER"),
        currentAmps,
        voltageV: Number(raw.voltageV ?? 415),
        activeMinutes: Number(raw.activeMinutes ?? 15),
        maxSafeAmps,
      },
    };
  }

  if (kind === "WEIGHBRIDGE_TICKET" || kind === "WEIGHBRIDGE_ANPR") {
    return {
      projectId,
      deviceId: String(raw.deviceId || "WB-GATE-01"),
      protocol: "MODBUS_TCP",
      category: "WEIGHBRIDGE_ANPR",
      applyToGovernor: true,
      data: {
        zoneId,
        challanNo: String(raw.challanNo || `WB-${Date.now()}`),
        vehiclePlate: String(raw.vehiclePlate || "UNKNOWN"),
        vendorName: String(raw.vendorName || "Site RMC Supplier"),
        challanVolumeM3: Number(raw.challanVolumeM3 ?? 0),
        weighbridgeNetKg: Number(raw.weighbridgeNetKg ?? 0),
      },
    };
  }

  if (kind === "CURING_WIRE" || kind === "CURING_MATURITY_WIRE" || kind === "THERMOCOUPLE_RTD") {
    const coreTempC = Number(raw.coreTempC ?? raw.tempC ?? 35);
    const surfaceTempC = Number(raw.surfaceTempC ?? Math.max(20, coreTempC - 8));
    const thermalDeltaC = Math.abs(coreTempC - surfaceTempC);
    const targetGradeMpa = Number(raw.targetGradeMpa ?? raw.claimedGradeMpa ?? 50);
    const inSituEstimatedMpa = Number(raw.inSituEstimatedMpa ?? targetGradeMpa);
    const interlock = coreTempC >= 70 || thermalDeltaC > 20 || inSituEstimatedMpa < targetGradeMpa * 0.7;
    return {
      projectId,
      deviceId: String(raw.deviceId || "WIRE-SLAB-01"),
      protocol: "LORAWAN",
      category: "CURING_MATURITY_WIRE",
      applyToGovernor: interlock,
      data: {
        zoneId,
        elementRef: String(raw.elementRef || zoneId),
        targetGradeMpa,
        claimedGradeMpa: targetGradeMpa,
        inSituEstimatedMpa,
        coreTempC,
        surfaceTempC,
        tempC: coreTempC,
        durationHours: Number(raw.durationHours ?? raw.ageHours ?? 24),
      },
    };
  }

  if (kind === "GEOTECH_PIEZO" || kind === "GEOTECH_PIEZOMETER" || kind === "MULTI_RAY_SPATIAL_SENSOR") {
    return {
      projectId,
      deviceId: String(raw.deviceId || "PIEZO-F1"),
      protocol: "MODBUS_TCP",
      category: "MULTI_RAY_SPATIAL_SENSOR",
      applyToGovernor: true,
      data: {
        zoneId,
        footingRef: String(raw.footingRef || zoneId),
        footingShape: String(raw.footingShape || "SQUARE").toUpperCase(),
        widthM: Number(raw.widthM ?? 2.0),
        depthM: Number(raw.depthM ?? 1.5),
        cohesionKpa: Number(raw.cohesionKpa ?? 12),
        frictionAngleDeg: Number(raw.frictionAngleDeg ?? 22),
        unitWeightKnM3: Number(raw.unitWeightKnM3 ?? 18),
        waterTableDepthM: Number(raw.waterTableDepthM ?? 4.0),
        appliedColumnLoadKn: Number(raw.appliedColumnLoadKn ?? 900),
      },
    };
  }

  if (kind === "ANEMOMETER" || kind === "WEATHER_ANEMOMETER" || kind === "CRANE_LMI") {
    const windSpeedMs = Number(raw.windSpeedMs ?? raw.gustMs ?? 0);
    const rainfallRateMmh = Number(raw.rainfallRateMmh ?? raw.rainMmh ?? 0);
    const interlock = windSpeedMs >= 15.0 || rainfallRateMmh > 5.0;
    return {
      projectId,
      deviceId: String(raw.deviceId || (kind === "CRANE_LMI" ? "CRANE-LMI-01" : "ANEMO-TOWER-01")),
      protocol: "MODBUS_TCP",
      category: kind === "CRANE_LMI" ? "CRANE_LMI" : "WEATHER_ANEMOMETER",
      applyToGovernor: interlock,
      data: {
        zoneId,
        windSpeedMs,
        rainfallRateMmh,
        ...(raw.hookLoadKg !== undefined ? { hookLoadKg: Number(raw.hookLoadKg) } : {}),
      },
    };
  }

  if (kind === "BATCHING_PLC" || kind === "BATCHING_PLANT_PLC") {
    const batchVol = Number(raw.plcBatchVolumeM3 ?? raw.batchVolumeM3 ?? raw.volumeCum ?? 0);
    return {
      projectId,
      deviceId: String(raw.deviceId || "RMC-PLC-01"),
      protocol: "MODBUS_TCP",
      category: "BATCHING_PLANT_PLC",
      applyToGovernor: true,
      data: {
        zoneId,
        batchId: String(raw.batchId || `PLC-${Date.now()}`),
        grade: String(raw.grade || "M40"),
        plcBatchVolumeM3: batchVol,
        batchVolumeM3: batchVol,
        cementKg: Number(raw.cementKg ?? 0),
        waterKg: Number(raw.waterKg ?? 0),
      },
    };
  }

    throw new Error(`Unsupported sensor reading kind: "${kind}"`);
}

export async function forwardReadingToGateway(frame, gatewayBaseUrl = "http://127.0.0.1:4190", fetchImpl = globalThis.fetch) {
  const url = `${String(gatewayBaseUrl).replace(/\/+$/, "")}/ingest`;
  const res = await fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(frame),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.status === 202 || res.ok, body: json };
}

async function runCli() {
  const argv = process.argv.slice(2);
  const dryRun = argv.includes("--dry-run");
  const gwIdx = argv.indexOf("--gateway");
  const gatewayUrl = gwIdx >= 0 && argv[gwIdx + 1] ? argv[gwIdx + 1] : "http://127.0.0.1:4190";
  const inIdx = argv.indexOf("--input");
  const inputPath = inIdx >= 0 && argv[inIdx + 1] ? argv[inIdx + 1] : null;

  if (dryRun) {
    const samples = [
      { kind: "HOIST_PULSE", deviceId: "HOIST-01", zoneId: "FLOOR-9", tripCount: 12, targetFloor: 9, payloadKg: 920, ratedCapacityKg: 1500 },
      { kind: "CT_CLAMP", deviceId: "CLAMP-03", zoneId: "FLOOR-9", currentAmps: 21.4, activeMinutes: 35, maxSafeAmps: 65 },
      { kind: "CT_CLAMP", deviceId: "CLAMP-03", zoneId: "FLOOR-9", currentAmps: 81.0, activeMinutes: 10, maxSafeAmps: 65 },
      { kind: "WEIGHBRIDGE_TICKET", deviceId: "WB-01", zoneId: "GATE-A", challanNo: "CHLN-101", challanVolumeM3: 7.0, weighbridgeNetKg: 16800 },
      { kind: "CURING_WIRE", deviceId: "WIRE-01", zoneId: "RAFT-01", coreTempC: 74.5, surfaceTempC: 46.0, targetGradeMpa: 50, inSituEstimatedMpa: 31.2, durationHours: 36 },
      { kind: "GEOTECH_PIEZO", deviceId: "PIEZO-01", zoneId: "FOOTING-F1", widthM: 2.0, depthM: 1.5, waterTableDepthM: 1.0, appliedColumnLoadKn: 1650 },
    ];
    const frames = samples.map((s) => normalizeRawSensorReading(s, { projectId: "PILOT-FLOOR-9" }));
    if (
      frames[0].applyToGovernor !== false ||
      frames[2].applyToGovernor !== true ||
      frames[3].category !== "WEIGHBRIDGE_ANPR" ||
      frames[4].category !== "CURING_MATURITY_WIRE" ||
      frames[4].applyToGovernor !== true ||
      frames[5].category !== "MULTI_RAY_SPATIAL_SENSOR"
    ) {
      throw new Error("Adapter dry-run normalization assertions failed.");
    }
    console.log(`[ADAPTER DRY-RUN OK] normalized=${frames.length} (hoistNominal=hotPath, clampOverload=coldPath, weighbridge=ready, curing+geotech=ready)`);
    return;
  }

  if (!inputPath) {
    console.error("Usage: node scripts/edge/adapters/choke-point-adapter.mjs --input <file.ndjson> [--gateway http://127.0.0.1:4190]");
    process.exit(1);
  }

  const lines = fs.readFileSync(inputPath, "utf8").split(/\r?\n/).filter((l) => l.trim());
  let forwarded = 0;
  for (const line of lines) {
    const frame = normalizeRawSensorReading(JSON.parse(line), {
      projectId: process.env.PROJECT_ID || "QCT-PILOT-01",
    });
    const out = await forwardReadingToGateway(frame, gatewayUrl);
    if (!out.ok) throw new Error(`Gateway rejected frame (${out.status}): ${JSON.stringify(out.body)}`);
    forwarded++;
  }
  console.log(`[ADAPTER FORWARDED] count=${forwarded} -> ${gatewayUrl}/ingest`);
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  runCli().catch((err) => {
    console.error("[ADAPTER FATAL]", err);
    process.exit(1);
  });
}
