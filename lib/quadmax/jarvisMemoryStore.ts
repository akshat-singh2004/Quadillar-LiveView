import crypto from "node:crypto";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";

export type JarvisMemoryKind = "DIRECTIVE" | "THREAD_TURN" | "PINNED_HOLD";

export interface JarvisMemoryItem {
  id: string;
  projectId: string;
  actorId: string;
  personaId: string;
  kind: JarvisMemoryKind;
  title: string;
  content: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface QuadmaxSentinelAlert {
  id: string;
  severity: "critical" | "warn" | "info";
  source: "WRITE_GATE" | "SYNAPSE_COUNCIL" | "SENSOR_CLUSTER" | "SANDBOX_TELEMETRY";
  code: string;
  title: string;
  detail: string;
  investigatePrompt: string;
  href?: string;
  createdAt: string;
}

export interface JarvisMemoryScope {
  projectId: string;
  actorId: string;
  personaId: string;
}

const MAX_DIRECTIVES = 8;
const MAX_RECENT_TURNS = 12;

export async function loadJarvisMemoryForScope(
  scope: JarvisMemoryScope
): Promise<{ directives: JarvisMemoryItem[]; recentTurns: JarvisMemoryItem[] }> {
  const sb = getSupabaseAdmin();
  if (!sb || !scope.projectId || !scope.actorId) {
    return { directives: [], recentTurns: [] };
  }

  try {
    const [dirRes, turnRes] = await Promise.all([
      sb
        .from("v2_quadmax_memory")
        .select("id, project_id, actor_id, persona_id, kind, title, content, metadata, created_at")
        .eq("project_id", scope.projectId.toLowerCase())
        .eq("actor_id", scope.actorId)
        .eq("kind", "DIRECTIVE")
        .order("created_at", { ascending: false })
        .limit(MAX_DIRECTIVES),
      sb
        .from("v2_quadmax_memory")
        .select("id, project_id, actor_id, persona_id, kind, title, content, metadata, created_at")
        .eq("project_id", scope.projectId.toLowerCase())
        .eq("actor_id", scope.actorId)
        .eq("kind", "THREAD_TURN")
        .order("created_at", { ascending: false })
        .limit(MAX_RECENT_TURNS),
    ]);

    const mapRow = (row: Record<string, unknown>): JarvisMemoryItem => ({
      id: String(row.id || ""),
      projectId: String(row.project_id || scope.projectId),
      actorId: String(row.actor_id || scope.actorId),
      personaId: String(row.persona_id || scope.personaId),
      kind: String(row.kind || "DIRECTIVE") as JarvisMemoryKind,
      title: String(row.title || ""),
      content: String(row.content || ""),
      metadata:
        row.metadata && typeof row.metadata === "object"
          ? (row.metadata as Record<string, unknown>)
          : undefined,
      createdAt: String(row.created_at || new Date().toISOString()),
    });

    const directives = Array.isArray(dirRes.data)
      ? dirRes.data.map((r) => mapRow(r as Record<string, unknown>))
      : [];
    const recentTurns = Array.isArray(turnRes.data)
      ? turnRes.data.map((r) => mapRow(r as Record<string, unknown>))
      : [];

    return { directives, recentTurns };
  } catch {
    // Graceful degradation if migration has not yet been applied
    return { directives: [], recentTurns: [] };
  }
}

export async function saveJarvisMemoryItem(
  scope: JarvisMemoryScope,
  input: {
    kind: JarvisMemoryKind;
    title: string;
    content: string;
    metadata?: Record<string, unknown>;
  }
): Promise<JarvisMemoryItem | null> {
  const sb = getSupabaseAdmin();
  if (!sb || !scope.projectId || !scope.actorId) return null;

  const id = `jm_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  const createdAt = new Date().toISOString();
  const cleanTitle = input.title.trim().slice(0, 180);
  const cleanContent = input.content.trim().slice(0, 1600);
  if (!cleanTitle || !cleanContent) return null;

  try {
    const { error } = await sb.from("v2_quadmax_memory").insert({
      id,
      project_id: scope.projectId.toLowerCase(),
      actor_id: scope.actorId,
      persona_id: scope.personaId,
      kind: input.kind,
      title: cleanTitle,
      content: cleanContent,
      metadata: input.metadata || {},
      created_at: createdAt,
    });
    if (error) return null;

    return {
      id,
      projectId: scope.projectId.toLowerCase(),
      actorId: scope.actorId,
      personaId: scope.personaId,
      kind: input.kind,
      title: cleanTitle,
      content: cleanContent,
      metadata: input.metadata || {},
      createdAt,
    };
  } catch {
    return null;
  }
}

export async function deleteJarvisMemoryItem(
  scope: Pick<JarvisMemoryScope, "projectId" | "actorId">,
  id: string
): Promise<boolean> {
  const sb = getSupabaseAdmin();
  if (!sb || !scope.projectId || !scope.actorId || !id.trim()) return false;
  try {
    const { error } = await sb
      .from("v2_quadmax_memory")
      .delete()
      .eq("id", id.trim())
      .eq("project_id", scope.projectId.toLowerCase())
      .eq("actor_id", scope.actorId);
    return !error;
  } catch {
    return false;
  }
}

export function formatDirectivesForPrompt(directives: JarvisMemoryItem[]): string {
  if (!Array.isArray(directives) || directives.length === 0) return "";
  return directives
    .slice(0, 6)
    .map((d, idx) => `${idx + 1}. ${d.content}`)
    .join(" | ");
}

export function filterSentinelAlertsForPersona(
  alerts: QuadmaxSentinelAlert[],
  personaId: string
): QuadmaxSentinelAlert[] {
  if (personaId !== "contractor") return alerts;
  // Strict contractor isolation: strip internal owner margin, escrow-policy, or cross-site alerts
  const restricted = /(PORTFOLIO|MARGIN|CONTAGION|BUDGET|OWNER_INTERNAL|GHOST_WORKERS)/i;
  return alerts.filter((a) => !restricted.test(`${a.code} ${a.title}`));
}
