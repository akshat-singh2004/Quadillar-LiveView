import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { loadProjectLedgerSnapshot } from "@/lib/v2/projectLedger";
import { buildSandboxProjectLedgerSnapshot, isServerSandboxMode } from "@/lib/sandbox/serverEngines";
import { buildBsa63DossierZip } from "@/lib/v2/dossierBundleEngine";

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
    const { zipBuffer, fileNames, defense } = buildBsa63DossierZip(snapshot);
    const safeProj = snapshot.projectId.replace(/[^a-zA-Z0-9._-]/g, "_");

    return new NextResponse(new Uint8Array(zipBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${safeProj}-BSA63-Arbitration-Dossier.zip"`,
        "X-Quadillar-Head-SHA256": defense.headSha256,
        "X-Defense-Decision": defense.releaseDecision,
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
