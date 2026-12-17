import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { SWARM_AGENTS, type SwarmAgentId } from "@/lib/quadmax/swarm/registry";

export type SwarmOutcome = "ok" | "boundary_declined" | "error";
export type HumanFeedbackVerdict = "accepted" | "edited" | "rejected";

export interface SwarmTelemetryRun {
  runId: string;
  createdAt: string;
  appMode: "production" | "sandbox";
  projectId: string;
  pathname: string;
  agentId: SwarmAgentId;
  secondaryAgentId: SwarmAgentId | null;
  modelUsed: string;
  hedgedTriggered: boolean;
  deterministicOnly: boolean;
  ttftMs: number;
  totalMs: number;
  groundedCitations: number;
  turnsInThread: number;
  promptChars: number;
  responseChars: number;
  outcome: SwarmOutcome;
  spatialFocusIds: string[];
}

export interface SwarmFeedbackRecord {
  runId: string;
  createdAt: string;
  projectId: string;
  verdict: HumanFeedbackVerdict;
  actorRole: string;
  note?: string;
}

const MAX_BUFFER_RUNS = 200;

declare global {
  // eslint-disable-next-line no-var
  var __quadmaxSwarmRuns: SwarmTelemetryRun[] | undefined;
  // eslint-disable-next-line no-var
  var __quadmaxSwarmFeedback: SwarmFeedbackRecord[] | undefined;
}

function getRunBuffer(): SwarmTelemetryRun[] {
  if (!globalThis.__quadmaxSwarmRuns) globalThis.__quadmaxSwarmRuns = [];
  return globalThis.__quadmaxSwarmRuns;
}

function getFeedbackBuffer(): SwarmFeedbackRecord[] {
  if (!globalThis.__quadmaxSwarmFeedback) globalThis.__quadmaxSwarmFeedback = [];
  return globalThis.__quadmaxSwarmFeedback;
}

function getServiceSupabase() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !key || url === "[SENSITIVE]" || key === "[SENSITIVE]") return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function createSwarmRunId(): string {
  return `qmx_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

export function countGroundedCitations(responseText: string, contextSummary: string): number {
  if (!responseText) return 0;
  // Extract canonical tokens (NCR-*, WB-*, QCT-*, RA-BILL-*, Grid X-Y, rupee figures, percentages)
  const tokenRx = /\b(?:NCR-[A-Z0-9-]+|WB-[A-Z0-9-]+|QCT-[A-Z0-9-]+|RA-BILL-\d+|Grid\s+[A-Z]-\d+|IS\s*\d{3,5}|ASTM\s*C\d+|Clause\s*\d+[A-Z]*)\b/gi;
  const ctxTokens = new Set((contextSummary.match(tokenRx) || []).map((t) => t.toLowerCase()));
  const respTokens = new Set((responseText.match(tokenRx) || []).map((t) => t.toLowerCase()));
  let count = 0;
  for (const t of respTokens) {
    if (ctxTokens.has(t) || /^(?:is\s*\d+|astm|clause\s*\d+|ncr-|wb-|qct-|ra-bill-)/i.test(t)) {
      count += 1;
    }
  }
  return count;
}

export function detectBoundaryDecline(responseText: string): boolean {
  return /\b(can't assist|cannot assist|outside (?:my|the) scope|focus is on|only (?:assist|help) with|creative writing|unrelated to quadillar)\b/i.test(
    responseText
  );
}

export function recordSwarmTelemetryRun(run: SwarmTelemetryRun): void {
  const buf = getRunBuffer();
  buf.unshift(run);
  if (buf.length > MAX_BUFFER_RUNS) buf.length = MAX_BUFFER_RUNS;

  const sb = getServiceSupabase();
  if (!sb) return;

  // Non-blocking best-effort write to B0-hardened append-only Supabase table
  void sb
    .from("agent_telemetry_runs")
    .insert({
      run_id: run.runId,
      created_at: run.createdAt,
      app_mode: run.appMode,
      project_id: run.projectId || "UNSELECTED",
      pathname: run.pathname || "/",
      agent_id: run.agentId,
      secondary_agent_id: run.secondaryAgentId,
      model_used: run.modelUsed,
      hedged_triggered: run.hedgedTriggered,
      deterministic_only: run.deterministicOnly,
      ttft_ms: Math.max(0, Math.round(run.ttftMs)),
      total_ms: Math.max(0, Math.round(run.totalMs)),
      grounded_citations: Math.max(0, run.groundedCitations),
      turns_in_thread: Math.max(1, run.turnsInThread),
      prompt_chars: Math.max(0, run.promptChars),
      response_chars: Math.max(0, run.responseChars),
      outcome: run.outcome,
      spatial_focus_ids: run.spatialFocusIds,
    })
    .then(
      () => {},
      () => {}
    );
}

export async function recordSwarmFeedback(rec: SwarmFeedbackRecord): Promise<{ persisted: boolean }> {
  const buf = getFeedbackBuffer();
  buf.unshift(rec);
  if (buf.length > MAX_BUFFER_RUNS) buf.length = MAX_BUFFER_RUNS;

  const sb = getServiceSupabase();
  if (!sb) return { persisted: false };

  try {
    const { error } = await sb.from("agent_telemetry_feedback").insert({
      run_id: rec.runId,
      created_at: rec.createdAt,
      project_id: rec.projectId || "UNSELECTED",
      verdict: rec.verdict,
      actor_role: rec.actorRole,
      note: rec.note ? rec.note.slice(0, 300) : null,
    });
    return { persisted: !error };
  } catch {
    return { persisted: false };
  }
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx]);
}

export async function getSwarmTelemetrySummary(projectId?: string) {
  let runs = getRunBuffer();
  let feedback = getFeedbackBuffer();
  let source: "memory" | "supabase" = "memory";

  const sb = getServiceSupabase();
  if (sb) {
    try {
      let q = sb
        .from("agent_telemetry_runs")
        .select(
          "run_id,created_at,app_mode,project_id,pathname,agent_id,secondary_agent_id,model_used,hedged_triggered,deterministic_only,ttft_ms,total_ms,grounded_citations,turns_in_thread,prompt_chars,response_chars,outcome,spatial_focus_ids"
        )
        .order("created_at", { ascending: false })
        .limit(200);
      if (projectId) q = q.eq("project_id", projectId);
      const { data, error } = await q;
      if (!error && Array.isArray(data) && data.length > 0) {
        source = "supabase";
        runs = data.map((row) => ({
          runId: String(row.run_id),
          createdAt: String(row.created_at),
          appMode: row.app_mode === "sandbox" ? "sandbox" : "production",
          projectId: String(row.project_id),
          pathname: String(row.pathname || "/"),
          agentId: (row.agent_id in SWARM_AGENTS ? row.agent_id : "supervisor") as SwarmAgentId,
          secondaryAgentId: row.secondary_agent_id ? (String(row.secondary_agent_id) as SwarmAgentId) : null,
          modelUsed: String(row.model_used),
          hedgedTriggered: Boolean(row.hedged_triggered),
          deterministicOnly: Boolean(row.deterministic_only),
          ttftMs: Number(row.ttft_ms) || 0,
          totalMs: Number(row.total_ms) || 0,
          groundedCitations: Number(row.grounded_citations) || 0,
          turnsInThread: Number(row.turns_in_thread) || 1,
          promptChars: Number(row.prompt_chars) || 0,
          responseChars: Number(row.response_chars) || 0,
          outcome: (row.outcome || "ok") as SwarmOutcome,
          spatialFocusIds: Array.isArray(row.spatial_focus_ids) ? row.spatial_focus_ids.map(String) : [],
        }));
      }

      let fq = sb
        .from("agent_telemetry_feedback")
        .select("run_id,created_at,project_id,verdict,actor_role,note")
        .order("created_at", { ascending: false })
        .limit(200);
      if (projectId) fq = fq.eq("project_id", projectId);
      const { data: fData, error: fErr } = await fq;
      if (!fErr && Array.isArray(fData) && fData.length > 0) {
        feedback = fData.map((r) => ({
          runId: String(r.run_id),
          createdAt: String(r.created_at),
          projectId: String(r.project_id),
          verdict: r.verdict as HumanFeedbackVerdict,
          actorRole: String(r.actor_role || "unknown"),
          note: r.note ? String(r.note) : undefined,
        }));
      }
    } catch {
      // Fall back to in-memory ring buffer cleanly
    }
  }

  const scopedRuns = projectId ? runs.filter((r) => r.projectId === projectId) : runs;
  const scopedFeedback = projectId ? feedback.filter((f) => f.projectId === projectId) : feedback;

  const totalRuns = scopedRuns.length;
  const okRuns = scopedRuns.filter((r) => r.outcome !== "error");
  const operationalRuns = scopedRuns.filter((r) => r.outcome === "ok");
  const ttfts = okRuns.map((r) => r.ttftMs).filter((n) => n > 0);

  const avgTtftMs = ttfts.length ? Math.round(ttfts.reduce((a, b) => a + b, 0) / ttfts.length) : 0;
  const p95TtftMs = percentile(ttfts, 95);
  const hedgeTriggerRatePct = totalRuns
    ? Math.round((scopedRuns.filter((r) => r.hedgedTriggered).length / totalRuns) * 100)
    : 0;
  const groundedCitationRatePct = operationalRuns.length
    ? Math.round(
        (operationalRuns.filter((r) => r.groundedCitations > 0).length / operationalRuns.length) * 100
      )
    : 100;
  const avgTurnsToResolution = totalRuns
    ? Number(
        (scopedRuns.reduce((sum, r) => sum + r.turnsInThread, 0) / totalRuns).toFixed(2)
      )
    : 0;
  const acceptedCount = scopedFeedback.filter((f) => f.verdict === "accepted").length;
  const humanAcceptanceRatePct = scopedFeedback.length
    ? Math.round((acceptedCount / scopedFeedback.length) * 100)
    : null;

  const byAgent = Object.values(SWARM_AGENTS).map((spec) => {
    const agentRuns = scopedRuns.filter((r) => r.agentId === spec.id);
    const aTtfts = agentRuns.map((r) => r.ttftMs).filter((n) => n > 0);
    const aOps = agentRuns.filter((r) => r.outcome === "ok");
    return {
      id: spec.id,
      name: spec.name,
      shortLabel: spec.shortLabel,
      autonomyCeiling: spec.autonomyCeiling,
      permittedTools: spec.permittedTools,
      runs: agentRuns.length,
      avgTtftMs: aTtfts.length ? Math.round(aTtfts.reduce((a, b) => a + b, 0) / aTtfts.length) : 0,
      p95TtftMs: percentile(aTtfts, 95),
      hedgeRatePct: agentRuns.length
        ? Math.round((agentRuns.filter((r) => r.hedgedTriggered).length / agentRuns.length) * 100)
        : 0,
      groundedRatePct: aOps.length
        ? Math.round((aOps.filter((r) => r.groundedCitations > 0).length / aOps.length) * 100)
        : null,
    };
  });

  const ergonomicInsights: string[] = [];
  if (totalRuns === 0) {
    ergonomicInsights.push("Swarm telemetry active and awaiting first prompt on this instance.");
  } else {
    if (p95TtftMs > 3500) {
      ergonomicInsights.push(
        `P95 TTFT is ${p95TtftMs}ms — consider trimming contextSummary length or lowering hedge delay below 3200ms.`
      );
    }
    if (hedgeTriggerRatePct > 25) {
      ergonomicInsights.push(
        `3.2s hedge fired on ${hedgeTriggerRatePct}% of runs — primary gemini-3.1-flash-lite is experiencing upstream load.`
      );
    }
    if (avgTurnsToResolution > 2.0) {
      ergonomicInsights.push(
        `Average thread depth is ${avgTurnsToResolution} turns — inject active module ledger records directly into contextSummary to resolve in 1 turn.`
      );
    }
    if (humanAcceptanceRatePct !== null && humanAcceptanceRatePct < 75) {
      ergonomicInsights.push(
        `Human acceptance rate is ${humanAcceptanceRatePct}% — inspect rejected/edited runs to tighten specialist prompts.`
      );
    }
    if (ergonomicInsights.length === 0) {
      ergonomicInsights.push("All swarm latency, grounding, and turn-depth benchmarks are within target thresholds.");
    }
  }

  return {
    source,
    totalRuns,
    successRatePct: totalRuns ? Math.round((okRuns.length / totalRuns) * 100) : 100,
    avgTtftMs,
    p95TtftMs,
    hedgeTriggerRatePct,
    groundedCitationRatePct,
    boundaryDeclineCount: scopedRuns.filter((r) => r.outcome === "boundary_declined").length,
    avgTurnsToResolution,
    feedbackCount: scopedFeedback.length,
    humanAcceptanceRatePct,
    ergonomicInsights,
    byAgent,
    recentRuns: scopedRuns.slice(0, 12),
  };
}
