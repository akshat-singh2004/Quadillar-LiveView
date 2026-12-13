import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import {
  ingestOfflineFieldBatch,
  loadProjectLedgerSnapshot,
  MAX_OFFLINE_SURVIVAL_HOURS,
  type FieldOfflineCapturePayload,
  type OfflineFieldCaptureInput,
} from "@/lib/v2/projectLedger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WRITE_ROLES = new Set(["SEOR", "ARCHITECT", "MEP_ENGINEER", "QS_FINANCE", "CONTRACTOR"]);

export async function GET(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project session required." },
      { status: 401 }
    );
  }

  try {
    const { snapshot, dbQueryLatencyMs } = await loadProjectLedgerSnapshot(session.projectId);
    const offlineCaptures = snapshot.entries.filter((e) => e.entryType === "FIELD_OFFLINE_CAPTURE");
    const maxOfflineAgeHours = offlineCaptures.reduce((mx, e) => {
      const p = e.payload as FieldOfflineCapturePayload;
      return Math.max(mx, Number(p?.offlineAgeHours) || 0);
    }, 0);

    return NextResponse.json(
      {
        ok: true,
        projectId: session.projectId,
        maxOfflineSurvivalHours: MAX_OFFLINE_SURVIVAL_HOURS,
        syncedCount: offlineCaptures.length,
        maxVerifiedOfflineAgeHours: maxOfflineAgeHours,
        chainValid: snapshot.chainVerification.valid,
        activeOfflineNcrLiens: snapshot.activeLiens.filter((l) => l.source === "OFFLINE_FIELD_NCR"),
        totalActiveLienInr: snapshot.totalActiveLienInr,
        captures: offlineCaptures.slice(-30).reverse(),
        dbQueryLatencyMs,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Could not load offline sync state." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project session required to sync offline field captures." },
      { status: 401 }
    );
  }
  if (!WRITE_ROLES.has(session.role)) {
    return NextResponse.json(
      {
        ok: false,
        code: "OFFLINE_SYNC_FORBIDDEN",
        error: `Role '${session.role}' cannot commit field DPR/NCR captures into the project ledger.`,
      },
      { status: 403 }
    );
  }

  const parsed = await parseJsonObject(req);
  if (!parsed.ok) return parsed.response;

  const events = Array.isArray(parsed.data.events) ? (parsed.data.events as OfflineFieldCaptureInput[]) : [];
  try {
    const outcome = await ingestOfflineFieldBatch({
      projectId: session.projectId,
      actorId: session.actorId,
      actorRole: session.role,
      events,
    });
    return NextResponse.json({
      ok: true,
      projectId: session.projectId,
      syncedByRole: session.role,
      ...outcome,
    });
  } catch (err) {
    const code = (err as Error & { code?: string })?.code || "OFFLINE_SYNC_BAD_REQUEST";
    return NextResponse.json(
      { ok: false, code, error: err instanceof Error ? err.message : "Offline sync batch failed." },
      { status: 400 }
    );
  }
}
