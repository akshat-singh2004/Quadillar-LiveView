import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import { evaluateDynamicRippleCascade, type DynamicRippleCascadeInput } from "@/lib/v2/dynamicRippleOrchestrator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ ok: false, code: "SESSION_REQUIRED", error: "Active project session required." }, { status: 401 });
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
    return NextResponse.json({ ok: true, viewerRole: session.role, cascade }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : "Could not evaluate dynamic ripple cascade." }, { status: 400 });
  }
}
