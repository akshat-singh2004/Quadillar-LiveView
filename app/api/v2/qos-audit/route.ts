import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import { runQosCaptureAudit, type QosCaptureMode } from "@/lib/v2/qosDefectFrequencyEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_ROLES = new Set(["SEOR", "ARCHITECT", "MEP_ENGINEER", "QS_FINANCE", "CONTRACTOR"]);

export async function POST(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project session required for QOS capture audits." },
      { status: 401 }
    );
  }
  if (!ALLOWED_ROLES.has(session.role)) {
    return NextResponse.json(
      {
        ok: false,
        code: "QOS_AUDIT_FORBIDDEN",
        error: `Role '${session.role}' cannot execute Drone LiDAR / 3DCP QOS audits.`,
      },
      { status: 403 }
    );
  }

  const parsed = await parseJsonObject(req);
  if (!parsed.ok) return parsed.response;

  const modeRaw = String(parsed.data.mode || "LIDAR_RCC").toUpperCase();
  const mode: QosCaptureMode = modeRaw === "SLIC3R_3DCP" ? "SLIC3R_3DCP" : "LIDAR_RCC";
  const csvText = typeof parsed.data.csvText === "string" ? parsed.data.csvText : "";

  if (!csvText.trim()) {
    return NextResponse.json(
      { ok: false, error: "Provide non-empty Drone LiDAR or 3DCP Slic3r CSV telemetry under 'csvText'." },
      { status: 400 }
    );
  }

  const report = runQosCaptureAudit(mode, csvText);
  return NextResponse.json(
    {
      ok: true,
      projectId: session.projectId,
      invokedByRole: session.role,
      ...report,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
