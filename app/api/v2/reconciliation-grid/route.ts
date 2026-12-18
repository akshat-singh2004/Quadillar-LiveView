import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { verifyServerSecret } from "@/lib/server/security";
import {
  evaluateReconciliationShards,
  GRID_LIMITS,
  type ReconciliationShardInput,
} from "@/lib/agents/reconciliationCore";
import { runProjectReconciliationGrid } from "@/lib/agents/reconciliationGrid";
import { SynapseDaemon } from "@/lib/agents/synapse-daemon";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorized(req: NextRequest): boolean {
  const session = readV2SessionFromRequest(req);
  if (session) return true;
  const cron = verifyServerSecret(req, "CRON_SECRET");
  return cron.allowed;
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json(
      { ok: false, code: "AUTH_REQUIRED", error: "Active role session or CRON_SECRET required." },
      { status: 401 }
    );
  }
  return NextResponse.json({
    ok: true,
    gridVersion: "5.9.0",
    limits: GRID_LIMITS,
    quorums: [
      "STEEL_CLAUSE42_MISMATCH (Vulcan x Daedalus x Plutus)",
      "QUALITY_HOLD_PAYOUT_CONFLICT (Aegis x Plutus)",
      "LABOR_GHOST_HEADCOUNT_GAP (Plutus x Hermes)",
      "WIND_SAFETY_INTERLOCK_BREACH (Argus x Ananke x Chronos)",
    ],
    modes: ["dry_run", "live"],
  });
}

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json(
      { ok: false, code: "AUTH_REQUIRED", error: "Active role session or CRON_SECRET required." },
      { status: 401 }
    );
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      mode?: "dry_run" | "live";
      projectId?: string;
      shards?: Omit<ReconciliationShardInput, "projectId">;
      drainSynapse?: boolean;
    };

    const projectId = String(body.projectId || "QCT-HQ-01").trim().slice(0, 120);
    const mode = body.mode === "dry_run" ? "dry_run" : "live";

    if (mode === "dry_run") {
      const report = evaluateReconciliationShards({
        projectId,
        ...(body.shards || {}),
      });
      return NextResponse.json({ ok: true, mode: "dry_run", report });
    }

    const liveResult = await runProjectReconciliationGrid(projectId, {
      persist: true,
      dispatchAlerts: true,
    });

    const synapseResult =
      body.drainSynapse !== false
        ? await SynapseDaemon.processPendingEvents(projectId)
        : null;

    return NextResponse.json({
      ok: true,
      mode: "live",
      ...liveResult,
      synapseResult,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Reconciliation grid execution failed.",
      },
      { status: 500 }
    );
  }
}
