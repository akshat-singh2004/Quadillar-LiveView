import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { loadProjectLedgerSnapshot } from "@/lib/v2/projectLedger";
import {
  buildSandboxProjectLedgerSnapshot,
  buildSandboxRippleCascadeData,
  isServerSandboxMode,
} from "@/lib/sandbox/serverEngines";
import { buildBsa63DossierZip } from "@/lib/v2/dossierBundleEngine";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import {
  buildInterlockContextFromCascade,
  evaluateLiveProjectInterlocks,
  type HotTelemetryRow,
} from "@/lib/v2/liveInterlockBridge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  const sandboxFallback = !session && isServerSandboxMode();
  if (!session && !sandboxFallback) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project session required to download BSA-63 dossier bundle." },
      { status: 401 }
    );
  }

  try {
    const snapshot = sandboxFallback
      ? buildSandboxProjectLedgerSnapshot()
      : (await loadProjectLedgerSnapshot(session!.projectId)).snapshot;

    let interlocks;
    if (sandboxFallback) {
      interlocks = buildInterlockContextFromCascade(buildSandboxRippleCascadeData("MULTI_CAUSE_CYCLONE"));
    } else {
      let hotRows: HotTelemetryRow[] = [];
      const sb = getSupabaseAdmin();
      if (sb) {
        const { data } = await sb
          .from("iot_raw_telemetry_stream")
          .select("id, device_id, telemetry_category, raw_payload, created_at")
          .eq("project_id", session!.projectId)
          .order("created_at", { ascending: false })
          .limit(100);
        if (Array.isArray(data)) hotRows = data as HotTelemetryRow[];
      }
      interlocks = evaluateLiveProjectInterlocks(session!.projectId, snapshot, hotRows).interlocks;
    }

    const { zipBuffer, fileNames, defense } = buildBsa63DossierZip(snapshot, interlocks);
    const safeProj = snapshot.projectId.replace(/[^a-zA-Z0-9._-]/g, "_");

    return new NextResponse(new Uint8Array(zipBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${safeProj}-BSA63-Arbitration-Dossier.zip"`,
        "X-Quadillar-Head-SHA256": defense.headSha256,
        "X-Defense-Decision": defense.releaseDecision,
        "X-Effective-Release-Decision": defense.effectiveReleaseDecision || defense.releaseDecision,
        "X-Blocking-Interlocks": String(defense.blockingInterlocks?.length || 0),
        "X-Defense-Score": String(defense.defenseScore),
        "X-Dossier-File-Count": String(fileNames.length),
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to build BSA-63 dossier bundle." },
      { status: 500 }
    );
  }
}
