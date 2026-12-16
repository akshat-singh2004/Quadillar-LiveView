import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { buildSandboxCpmScheduleResponse, isServerSandboxMode } from "@/lib/sandbox/serverEngines";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import {
  computeDeterministicCpmAndEvm,
  parsePrimaveraXer,
  parseScheduleCsv,
  type RawScheduleTask,
} from "@/lib/v2/deterministicCpmEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_ROLES = new Set(["SEOR", "ARCHITECT", "MEP_ENGINEER", "QS_FINANCE", "CONTRACTOR"]);

export async function GET(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  if (!session && isServerSandboxMode()) {
    return NextResponse.json(buildSandboxCpmScheduleResponse(), {
      headers: { "Cache-Control": "no-store" },
    });
  }
  if (!session) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project session required." },
      { status: 401 }
    );
  }
  if (!ALLOWED_ROLES.has(session.role)) {
    return NextResponse.json(
      { ok: false, code: "SCHEDULE_CPM_FORBIDDEN", error: `Role '${session.role}' cannot access engineering CPM/EVM controls.` },
      { status: 403 }
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, error: "Supabase admin unavailable." }, { status: 503 });
  }

  const [{ data: project }, { data: gates }] = await Promise.all([
    supabase
      .from("v2_projects")
      .select("project_id, project_name, scale_tier, contract_value_inr")
      .eq("project_id", session.projectId)
      .maybeSingle(),
    supabase
      .from("v2_stage_gates")
      .select("gate_id, stage_order, stage_name, gate_type, status, stage_payout_inr")
      .eq("project_id", session.projectId)
      .order("stage_order", { ascending: true }),
  ]);

  if (!project) {
    return NextResponse.json({ ok: false, error: "Active project not found." }, { status: 404 });
  }

  // Derive deterministic live baseline schedule from the active project's real governed gates (zero ghost data)
  const gateList = gates || [];
  const stageTasks: RawScheduleTask[] = gateList.map((g: any, idx: number) => {
    const durationDays = g.gate_type === "GFC_DRAWING_FREEZE" ? 5 : 14;
    const status = String(g.status || "PENDING_SUBMISSION");
    const pct =
      status === "APPROVED" ? 100 : status === "IN_REVIEW" ? 75 : status === "REJECTED_REMEDIATION" ? 50 : 0;
    const budget = Number(g.stage_payout_inr || 0);
    const actual = status === "APPROVED" ? budget : status === "REJECTED_REMEDIATION" ? Math.round(budget * 0.55) : 0;

    return {
      id: String(g.gate_id),
      code: `STG-${String(g.stage_order ?? idx).padStart(2, "0")}`,
      name: String(g.stage_name || g.gate_type),
      durationDays,
      predecessors: idx > 0 ? [{ predId: String(gateList[idx - 1].gate_id), type: "FS", lagDays: 0 }] : [],
      budgetInr: budget,
      actualCostInr: actual,
      percentComplete: pct,
    };
  });

  const computed = computeDeterministicCpmAndEvm(stageTasks, "LIVE_PROJECT_GATES");

  return NextResponse.json(
    {
      ok: true,
      project,
      viewerRole: session.role,
      ...computed,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const rawSession = readV2SessionFromRequest(req);
  const session =
    rawSession ||
    (isServerSandboxMode()
      ? { projectId: "QCT-HQ-01", role: "SEOR", actorId: "sandbox-director" }
      : null);
  if (!session) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project session required." },
      { status: 401 }
    );
  }
  if (!ALLOWED_ROLES.has(session.role)) {
    return NextResponse.json(
      { ok: false, code: "SCHEDULE_CPM_FORBIDDEN", error: `Role '${session.role}' cannot run CPM/EVM computations.` },
      { status: 403 }
    );
  }

  try {
    const contentType = (req.headers.get("content-type") || "").toLowerCase();
    let tasks: RawScheduleTask[] = [];
    let sourceFormat: "XER" | "CSV" | "JSON" = "JSON";
    let dataDateDay: number | undefined;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File) || file.size === 0) {
        return NextResponse.json({ ok: false, error: "Upload a valid Primavera P6 .xer or .csv schedule file." }, { status: 400 });
      }
      if (file.size > 4 * 1024 * 1024) {
        return NextResponse.json({ ok: false, error: "Schedule file exceeds 4 MB limit." }, { status: 400 });
      }
      const text = await file.text();
      const lower = file.name.toLowerCase();
      if (lower.endsWith(".xer") || text.includes("%T\tTASK")) {
        sourceFormat = "XER";
        tasks = parsePrimaveraXer(text);
      } else {
        sourceFormat = "CSV";
        tasks = parseScheduleCsv(text);
      }
      const dd = form.get("dataDateDay");
      if (dd && Number.isFinite(Number(dd))) dataDateDay = Number(dd);
    } else {
      const parsed = await parseJsonObject(req);
      if (!parsed.ok) return parsed.response;
      const body = parsed.data;
      if (typeof body.xerText === "string" && body.xerText.trim()) {
        sourceFormat = "XER";
        tasks = parsePrimaveraXer(body.xerText);
      } else if (typeof body.csvText === "string" && body.csvText.trim()) {
        sourceFormat = "CSV";
        tasks = parseScheduleCsv(body.csvText);
      } else if (Array.isArray(body.tasks)) {
        sourceFormat = "JSON";
        tasks = body.tasks as RawScheduleTask[];
      }
      if (typeof body.dataDateDay === "number" && Number.isFinite(body.dataDateDay)) {
        dataDateDay = body.dataDateDay;
      }
    }

    if (tasks.length === 0) {
      return NextResponse.json(
        { ok: false, error: "No valid schedule activities found in payload. Check .xer (%T TASK) or CSV headers." },
        { status: 400 }
      );
    }

    const computed = computeDeterministicCpmAndEvm(tasks, sourceFormat, dataDateDay);
    return NextResponse.json({
      ok: true,
      projectId: session.projectId,
      viewerRole: session.role,
      ...computed,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "CPM/EVM calculation error." },
      { status: 400 }
    );
  }
}
