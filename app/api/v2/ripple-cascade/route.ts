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
import { loadProjectLedgerSnapshot } from "@/lib/v2/projectLedger";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import {
  evaluateLiveProjectInterlocks,
  type HotTelemetryRow,
} from "@/lib/v2/liveInterlockBridge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
    let hotRows: HotTelemetryRow[] = [];
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data } = await sb
        .from("iot_raw_telemetry_stream")
        .select("id, device_id, telemetry_category, raw_payload, created_at")
        .eq("project_id", session.projectId)
        .order("created_at", { ascending: false })
        .limit(100);
      if (Array.isArray(data)) hotRows = data as HotTelemetryRow[];
    }

    const { cascade } = evaluateLiveProjectInterlocks(session.projectId, snapshot, hotRows);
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
