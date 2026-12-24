import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import {
  evaluateDynamicRippleCascade,
  type DynamicRippleCascadeInput,
} from "@/lib/v2/dynamicRippleOrchestrator";
import {
  buildSandboxRippleCascadeResponse,
  isServerSandboxMode,
} from "@/lib/sandbox/serverEngines";
import {
  computeEffectiveReversedEntryIds,
  loadProjectLedgerSnapshot,
  type FieldOfflineCapturePayload,
} from "@/lib/v2/projectLedger";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import type { FieldFusionSignal } from "@/lib/v2/signalFusionEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function buildLiveFusionSignalsFromLedger(
  entries: Awaited<ReturnType<typeof loadProjectLedgerSnapshot>>["snapshot"]["entries"],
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
    const zoneRef = String(
      p.zoneId || p.bimZoneId || (p.targetFloor !== undefined ? `FLOOR-${p.targetFloor}` : row.device_id || "SITE")
    ).toUpperCase();
    const ts = row.created_at || new Date().toISOString();
    if (cat === "MATERIAL_HOIST_COUNTER") {
      out.push({
        signalId: `HOT-${row.id || ts}`,
        zoneRef,
        signalType: "HOIST_TRIP",
        recordedAtIso: ts,
        deviceId: row.device_id,
        summary: `Hoist trips=${p.tripCount ?? p.trips ?? 1}`,
        metrics: {
          tripCount: Number(p.tripCount ?? p.trips ?? 1),
          targetFloor: Number(p.targetFloor ?? p.floor ?? 1),
          payloadKg: Number(p.payloadKg ?? p.weightKg ?? 0),
        },
      });
    } else if (cat === "POWER_CLAMP_SENSOR") {
      out.push({
        signalId: `HOT-${row.id || ts}`,
        zoneRef,
        signalType: "POWER_CLAMP",
        recordedAtIso: ts,
        deviceId: row.device_id,
        summary: `Power draw ${p.currentAmps ?? p.amps ?? 0}A`,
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
        summary: `${cat} batch volume`,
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

  const reversedEntryIds = computeEffectiveReversedEntryIds(entries);
  for (const e of entries) {
    if (e.entryType !== "FIELD_OFFLINE_CAPTURE") continue;
    if (reversedEntryIds.has(e.entryId)) continue;
    const cap = e.payload as Partial<FieldOfflineCapturePayload>;
    if (!cap?.zoneRef) continue;
    const isCert = Boolean(
      cap.metrics?.engineerCertified === true || cap.metrics?.nablCubeRef || cap.metrics?.seorSignoffRef
    );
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
    const scenario = req.nextUrl.searchParams.get("scenario");
    if (!scenario) return buildSandboxRippleCascadeResponse();
    return buildSandboxRippleCascadeResponse(scenario);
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

    const fusionSignals = buildLiveFusionSignalsFromLedger(snapshot.entries, hotRows);
    const maxWindMs = fusionSignals
      .filter((s) => s.signalType === "ANEMOMETER_WIND")
      .reduce((m, s) => Math.max(m, Number(s.metrics?.windSpeedMs) || 0), 0);

    const cascade = evaluateDynamicRippleCascade({
      projectId: session.projectId,
      contractValueInr: 0,
      originalDurationDays: 365,
      actualOrForecastDurationDays: 365,
      existingLiens: snapshot.activeLiens,
      fusionSignals: fusionSignals.length > 0 ? fusionSignals : undefined,
      windInput: maxWindMs > 0 ? { basicWindSpeedMs: 47, siteGustSpeedMs: maxWindMs, siteLabel: session.projectId } : undefined,
    });

    return NextResponse.json(
      { ok: true, viewerRole: session.role, cascade },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Could not load dynamic ripple cascade." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  if (isServerSandboxMode()) {
    const parsedSbx = await parseJsonObject(req);
    if (!parsedSbx.ok) return buildSandboxRippleCascadeResponse();
    const body = parsedSbx.data as Partial<DynamicRippleCascadeInput>;
    if (Object.keys(body).length === 0) return buildSandboxRippleCascadeResponse();
    const cascade = evaluateDynamicRippleCascade({
      ...body,
      projectId: body.projectId || "qct-hq-sandbox",
      contractValueInr: Number(body.contractValueInr) || 0,
      originalDurationDays: Number(body.originalDurationDays) || 365,
      actualOrForecastDurationDays: Number(body.actualOrForecastDurationDays) || 365,
    });
    return NextResponse.json(
      { ok: true, sandbox: true, viewerRole: "OWNER_CLIENT", cascade },
      { headers: { "Cache-Control": "no-store" } }
    );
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
  try {
    const body = parsed.data as Partial<DynamicRippleCascadeInput>;
    const cascade = evaluateDynamicRippleCascade({
      ...body,
      projectId: session.projectId,
      contractValueInr: Number(body.contractValueInr) || 0,
      originalDurationDays: Number(body.originalDurationDays) || 365,
      actualOrForecastDurationDays: Number(body.actualOrForecastDurationDays) || 365,
    });
    return NextResponse.json(
      { ok: true, viewerRole: session.role, cascade },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Could not evaluate dynamic ripple cascade." },
      { status: 400 }
    );
  }
}
