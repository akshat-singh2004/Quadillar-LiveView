import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import {
  computeAstmC1074Maturity,
  computeIs6403GeotechSbc,
  computeIs875WindCrane,
  type ConcreteMaturityInput,
  type GeotechSbcInput,
  type WindCraneInput,
} from "@/lib/v2/sitePhysicsEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_ROLES = new Set(["SEOR", "ARCHITECT", "MEP_ENGINEER", "QS_FINANCE", "CONTRACTOR"]);

export async function POST(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project session required." },
      { status: 401 }
    );
  }
  if (!ALLOWED_ROLES.has(session.role)) {
    return NextResponse.json(
      {
        ok: false,
        code: "SITE_PHYSICS_FORBIDDEN",
        error: `Role '${session.role}' cannot certify structural maturity, geotechnical SBC, or crane wind interlocks.`,
      },
      { status: 403 }
    );
  }

  const parsed = await parseJsonObject(req);
  if (!parsed.ok) return parsed.response;

  const action = String(parsed.data.action || "").trim().toUpperCase();
  try {
    if (action === "CONCRETE_MATURITY") {
      const result = computeAstmC1074Maturity(parsed.data as unknown as ConcreteMaturityInput);
      return NextResponse.json({ ok: true, projectId: session.projectId, certifiedByRole: session.role, ...result });
    }
    if (action === "GEOTECH_SBC") {
      const result = computeIs6403GeotechSbc(parsed.data as unknown as GeotechSbcInput);
      return NextResponse.json({ ok: true, projectId: session.projectId, certifiedByRole: session.role, ...result });
    }
    if (action === "WIND_CRANE") {
      const result = computeIs875WindCrane(parsed.data as unknown as WindCraneInput);
      return NextResponse.json({ ok: true, projectId: session.projectId, certifiedByRole: session.role, ...result });
    }
    return NextResponse.json(
      { ok: false, error: "Unsupported action. Use 'CONCRETE_MATURITY', 'GEOTECH_SBC', or 'WIND_CRANE'." },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Site physics computation failed." },
      { status: 400 }
    );
  }
}
