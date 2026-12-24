import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import {
  buildSandboxSignalFusionResponse,
  handleSandboxSignalFusionPost,
  isServerSandboxMode,
} from "@/lib/sandbox/serverEngines";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import {
  appendProjectLedgerEntry,
  computeEffectiveReversedEntryIds,
  loadProjectLedgerSnapshot,
  type FieldOfflineCapturePayload,
} from "@/lib/v2/projectLedger";
import {
  evaluateFieldSignalFusion,
  type FieldFusionSignal,
  type SubcontractScheduleTask,
} from "@/lib/v2/signalFusionEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function mapLedgerAndHotStreamToSignals(
  ledgerEntries: Awaited<ReturnType<typeof loadProjectLedgerSnapshot>>["snapshot"]["entries"],
  hotRows: Array<{
    id?: string;
    device_id?: string;
    telemetry_category?: string;
    raw_payload?: Record<string, unknown>;
    created_at?: string;
  }>
): FieldFusionSignal[] {
  const out: FieldFusionSignal[] = [];

  for (const row of hotRows) {
    const p = row.raw_payload || {};
    const cat = String(row.telemetry_category || "").toUpperCase();
    const zoneRef = String(p.zoneId || p.bimZoneId || (p.targetFloor !== undefined ? `FLOOR-${p.targetFloor}` : row.device_id || "SITE")).toUpperCase();
    const ts = row.created_at || new Date().toISOString();

    if (cat === "MATERIAL_HOIST_COUNTER") {
      out.push({
        signalId: `HOT-${row.id || ts}`,
        zoneRef,
        signalType: "HOIST_TRIP",
        recordedAtIso: ts,
        deviceId: row.device_id,
        summary: `Hoist trips=${p.tripCount ?? p.trips ?? 1} (${p.materialType || "MATERIAL"})`,
        metrics: {
          tripCount: Number(p.tripCount ?? p.trips ?? 1),
          targetFloor: Number(p.targetFloor ?? p.floor ?? 1),
          payloadKg: Number(p.payloadKg ?? p.weightKg ?? 0),
          materialType: String(p.materialType || "BRICKS_BLOCKS"),
        },
      });
    } else if (cat === "POWER_CLAMP_SENSOR") {
      out.push({
        signalId: `HOT-${row.id || ts}`,
        zoneRef,
        signalType: "POWER_CLAMP",
        recordedAtIso: ts,
        deviceId: row.device_id,
        summary: `Power draw ${p.currentAmps ?? p.amps ?? 0}A (${p.equipmentType || "EQUIPMENT"})`,
        metrics: {
          currentAmps: Number(p.currentAmps ?? p.amps ?? 0),
          activeMinutes: Number(p.activeMinutes ?? p.runtimeMin ?? 0),
        },
      });
    } else if (cat === "BATCHING_PLANT_PLC" || cat === "WEIGHBRIDGE_ANPR") {
      out.push({
        signalId: `HOT-${row.id || ts}`,
        zoneRef,
        signalType: cat === "BATCHING_PLANT_PLC" ? "BATCHING_PLC" : "WEIGHBRIDGE_TICKET",
        recordedAtIso: ts,
        deviceId: row.device_id,
        summary: `${cat} logged concrete/material batch`,
        metrics: {
          volumeCum: Number(p.plcBatchVolumeM3 ?? p.batchVolumeM3 ?? p.challanVolumeM3 ?? 0),
        },
      });
    } else if (cat === "WEATHER_ANEMOMETER" || cat === "CRANE_LMI") {
      out.push({
        signalId: `HOT-${row.id || ts}`,
        zoneRef,
        signalType: "ANEMOMETER_WIND",
        recordedAtIso: ts,
        deviceId: row.device_id,
        summary: `Wind reading ${p.windSpeedMs ?? 0} m/s`,
        metrics: { windSpeedMs: Number(p.windSpeedMs ?? 0) },
      });
    }
  }

  const reversedEntryIds = computeEffectiveReversedEntryIds(ledgerEntries);
  for (const e of ledgerEntries) {
    if (e.entryType !== "FIELD_OFFLINE_CAPTURE") continue;
    if (reversedEntryIds.has(e.entryId)) continue;
    const cap = e.payload as Partial<FieldOfflineCapturePayload>;
    if (!cap?.zoneRef) continue;
    const isCert = Boolean(cap.metrics?.engineerCertified === true || cap.metrics?.nablCubeRef || cap.metrics?.seorSignoffRef);
    out.push({
      signalId: e.entryId,
      zoneRef: cap.zoneRef,
      signalType: isCert ? "ENGINEER_CERTIFICATION" : "FOREMAN_VOICE_DPR",
      recordedAtIso: e.recordedAt,
      actorId: e.recordedByActorId,
      actorRole: e.recordedByRole,
      summary: cap.summary || "Field DPR",
      metrics: {
        claimedQtyCum: Number(cap.metrics?.measuredQtyCum ?? cap.metrics?.claimedQtyCum ?? 0) || undefined,
        claimedComplete: Boolean(cap.metrics?.claimedComplete),
        nablCubeRef: typeof cap.metrics?.nablCubeRef === "string" ? cap.metrics.nablCubeRef : undefined,
        seorSignoffRef: typeof cap.metrics?.seorSignoffRef === "string" ? cap.metrics.seorSignoffRef : undefined,
        slipDaysReported: Number(cap.metrics?.slipDaysReported ?? 0) || undefined,
      },
    });
  }

  return out;
}

export async function GET(req: NextRequest) {
  if (isServerSandboxMode()) {
    return buildSandboxSignalFusionResponse();
  }
  const session = readV2SessionFromRequest(req);

  if (!session) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project session required." },
      { status: 401 }
    );
  }

  try {
    const { snapshot } = await loadProjectLedgerSnapshot(session.projectId);
    let hotRows: Array<Record<string, unknown>> = [];
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data } = await sb
        .from("iot_raw_telemetry_stream")
        .select("id, device_id, telemetry_category, raw_payload, created_at")
        .eq("project_id", session.projectId)
        .order("created_at", { ascending: false })
        .limit(100);
      if (Array.isArray(data)) hotRows = data as Array<Record<string, unknown>>;
    }

    const signals = mapLedgerAndHotStreamToSignals(snapshot.entries, hotRows);
    const fusion = evaluateFieldSignalFusion({
      projectId: session.projectId,
      signals,
    });

    return NextResponse.json(
      { ok: true, signalCount: signals.length, ...fusion },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to compute signal fusion." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  if (isServerSandboxMode()) {
    const parsedSandbox = await parseJsonObject(req);
    if (!parsedSandbox.ok) return parsedSandbox.response;
    return handleSandboxSignalFusionPost(parsedSandbox.data);
  }
  const session = readV2SessionFromRequest(req);

  if (!session) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project session required." },
      { status: 401 }
    );
  }

  const parsed = await parseJsonObject(req);
  if (!parsed.ok) return parsed.response;

  const action = String(parsed.data.action || "EVALUATE").trim().toUpperCase();

  if (action === "RESOLVE_QUESTION") {
    const questionId = String(parsed.data.questionId || "").trim();
    const zoneRef = String(parsed.data.zoneRef || "").trim().toUpperCase();
    const resolutionAnswer = String(parsed.data.answer || "").trim();
    const evidenceRef = String(parsed.data.evidenceRef || "").trim();

    if (!questionId || !zoneRef || !resolutionAnswer) {
      return NextResponse.json(
        { ok: false, error: "Provide questionId, zoneRef, and resolution answer." },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const { entry } = await appendProjectLedgerEntry({
      projectId: session.projectId,
      actorId: session.actorId,
      actorRole: session.role,
      entryType: "FIELD_OFFLINE_CAPTURE",
      payload: {
        engine: "QUADILLAR_OFFLINE_PWA_SYNC_V1",
        clientEventId: `FUSION-RES-${questionId}-${Date.now()}`,
        captureType: "DPR_SHIFT",
        capturedAtIso: nowIso,
        syncedAtIso: nowIso,
        offlineAgeHours: 0,
        zoneRef,
        summary: `Discrepancy ${questionId} resolved by ${session.role}: ${resolutionAnswer}`,
        metrics: {
          questionId,
          evidenceRef: evidenceRef || "ENGINEER_ATTESTATION",
          engineerCertified: ["SEOR", "ARCHITECT", "MEP_ENGINEER", "QS_FINANCE"].includes(session.role),
          ...(parsed.data.nablCubeRef ? { nablCubeRef: String(parsed.data.nablCubeRef) } : {}),
          ...(parsed.data.seorSignoffRef ? { seorSignoffRef: String(parsed.data.seorSignoffRef) } : {}),
        },
        gpsLat: null,
        gpsLng: null,
        withholdingLienInr: 0,
        deviceId: `WEB-FUSION-${session.role}`,
        clientPayloadSha256: "0".repeat(64),
      },
    });

    return NextResponse.json(
      { ok: true, action: "RESOLVE_QUESTION", entry },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const signals = Array.isArray(parsed.data.signals)
    ? (parsed.data.signals as FieldFusionSignal[])
    : [];
  const scheduleTasks = Array.isArray(parsed.data.scheduleTasks)
    ? (parsed.data.scheduleTasks as SubcontractScheduleTask[])
    : undefined;
  const explicitZoneSlips = Array.isArray(parsed.data.explicitZoneSlips)
    ? (parsed.data.explicitZoneSlips as Array<{ zoneRef: string; slipDays: number }>)
    : undefined;
  const roleDirectory =
    parsed.data.roleDirectory && typeof parsed.data.roleDirectory === "object"
      ? (parsed.data.roleDirectory as Record<string, string>)
      : undefined;

  const fusion = evaluateFieldSignalFusion({
    projectId: session.projectId,
    signals,
    roleDirectory,
    scheduleTasks,
    explicitZoneSlips,
  });

  return NextResponse.json(
    { ok: true, ...fusion },
    { headers: { "Cache-Control": "no-store" } }
  );
}
