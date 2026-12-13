import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { loadProjectLedgerSnapshot } from "@/lib/v2/projectLedger";
import { evaluateCommercialDefenseGate } from "@/lib/v2/dossierBundleEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
    const defense = evaluateCommercialDefenseGate(snapshot);

    return NextResponse.json(
      {
        ok: true,
        viewerRole: session.role,
        dbQueryLatencyMs,
        defense,
        activeLiens: snapshot.activeLiens,
        cumulativeBoqQty: snapshot.cumulativeBoqQty,
        recentEntries: snapshot.entries.slice(-12).reverse(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Could not evaluate commercial defense gate." },
      { status: 500 }
    );
  }
}
