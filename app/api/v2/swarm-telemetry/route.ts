import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import {
  checkRateLimit,
  extractClientIp,
  rateLimitExceededResponse,
} from "@/lib/server/securityGuard";
import {
  getSwarmTelemetrySummary,
  recordSwarmFeedback,
  type HumanFeedbackVerdict,
} from "@/lib/quadmax/swarm/telemetry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_VERDICTS = new Set<HumanFeedbackVerdict>(["accepted", "edited", "rejected"]);

export async function GET(req: NextRequest) {
  const isSandbox = process.env.NEXT_PUBLIC_APP_MODE === "sandbox";

  if (!isSandbox) {
    const session = readV2SessionFromRequest(req);
    if (!session) {
      return NextResponse.json(
        { ok: false, code: "SESSION_REQUIRED", error: "Active role session required for swarm telemetry." },
        { status: 401 }
      );
    }
  }

  const projectId = (req.nextUrl.searchParams.get("projectId") || "")
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 64);

  const summary = await getSwarmTelemetrySummary(projectId || undefined);
  return NextResponse.json({
    ok: true,
    apiVersion: "5.7.6",
    appMode: isSandbox ? "sandbox" : "production",
    ...summary,
  });
}

export async function POST(req: NextRequest) {
  const isSandbox = process.env.NEXT_PUBLIC_APP_MODE === "sandbox";
  let actorRole = "sandbox_reviewer";

  if (!isSandbox) {
    const session = readV2SessionFromRequest(req);
    if (!session) {
      return NextResponse.json(
        { ok: false, code: "SESSION_REQUIRED", error: "Active role session required to submit swarm feedback." },
        { status: 401 }
      );
    }
    actorRole = String((session as { role?: string }).role || "authenticated");
  }

  const rl = await checkRateLimit(extractClientIp(req), {
    bucket: isSandbox ? "swarm_feedback_sandbox" : "swarm_feedback_prod",
    limit: 30,
    windowSec: 60,
  });
  if (!rl.allowed) return rateLimitExceededResponse(rl);

  let body: { runId?: unknown; projectId?: unknown; verdict?: unknown; note?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const runId = String(body.runId || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
  const verdict = String(body.verdict || "") as HumanFeedbackVerdict;
  if (!runId || !ALLOWED_VERDICTS.has(verdict)) {
    return NextResponse.json(
      { ok: false, error: "Valid runId and verdict (accepted|edited|rejected) are required." },
      { status: 400 }
    );
  }

  const projectId = String(body.projectId || (isSandbox ? "QCT-HQ-01" : "UNSELECTED"))
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 64);
  const note = body.note ? String(body.note).trim().slice(0, 300) : undefined;

  const result = await recordSwarmFeedback({
    runId,
    createdAt: new Date().toISOString(),
    projectId,
    verdict,
    actorRole,
    note,
  });

  return NextResponse.json({ ok: true, runId, verdict, persisted: result.persisted });
}
