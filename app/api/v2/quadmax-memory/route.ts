import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { resolveQuadmaxEntitlement } from "@/lib/quadmax/entitlements";
import { loadQuadmaxLiveProjectContext } from "@/lib/quadmax/liveContextLoader";
import {
  deleteJarvisMemoryItem,
  loadJarvisMemoryForScope,
  saveJarvisMemoryItem,
  type JarvisMemoryKind,
} from "@/lib/quadmax/jarvisMemoryStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const isSandbox = process.env.NEXT_PUBLIC_APP_MODE === "sandbox";
  const session = isSandbox ? null : readV2SessionFromRequest(req);

  if (!isSandbox && !session) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project session required." },
      { status: 401 }
    );
  }

  if (isSandbox) {
    return NextResponse.json(
      {
        ok: true,
        tier: "autopilot",
        persistentEnabled: true,
        storageMode: "sandbox_local",
        directives: [],
        recentTurns: [],
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const projectId = session!.projectId;
  const liveCtx = await loadQuadmaxLiveProjectContext(projectId, 1400);
  const entitlement = resolveQuadmaxEntitlement({
    projectId,
    role: session!.role,
    isSandbox: false,
    planOverride: liveCtx?.planOverride || null,
  });

  if (entitlement.tier !== "autopilot") {
    return NextResponse.json(
      {
        ok: true,
        tier: entitlement.tier,
        persistentEnabled: false,
        storageMode: "session_only",
        directives: [],
        recentTurns: [],
        upgradePitch:
          "Upgrade to QuadMax Autopilot to persist personal QuadMax directives and forensic threads across sessions.",
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const memory = await loadJarvisMemoryForScope({
    projectId,
    actorId: session!.actorId,
    personaId: entitlement.persona.id,
  });

  return NextResponse.json(
    {
      ok: true,
      tier: entitlement.tier,
      persistentEnabled: true,
      storageMode: "supabase_rls",
      personaId: entitlement.persona.id,
      ...memory,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const isSandbox = process.env.NEXT_PUBLIC_APP_MODE === "sandbox";
  const session = isSandbox ? null : readV2SessionFromRequest(req);

  if (!isSandbox && !session) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project session required." },
      { status: 401 }
    );
  }

  let body: { kind?: unknown; title?: unknown; content?: unknown; metadata?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON payload." }, { status: 400 });
  }

  const rawKind = String(body.kind || "DIRECTIVE").toUpperCase();
  const kind: JarvisMemoryKind =
    rawKind === "THREAD_TURN" || rawKind === "PINNED_HOLD" ? rawKind : "DIRECTIVE";
  const content = String(body.content || "").trim().slice(0, 1600);
  const title = String(body.title || content.slice(0, 80)).trim().slice(0, 180);

  if (!content) {
    return NextResponse.json({ ok: false, error: "Memory content is required." }, { status: 400 });
  }

  if (isSandbox) {
    return NextResponse.json({
      ok: true,
      storageMode: "sandbox_local",
      item: {
        id: `jm_sb_${Date.now()}`,
        projectId: "QCT-HQ-01",
        actorId: "sandbox-director",
        personaId: "director",
        kind,
        title,
        content,
        createdAt: new Date().toISOString(),
      },
    });
  }

  const projectId = session!.projectId;
  const liveCtx = await loadQuadmaxLiveProjectContext(projectId, 1400);
  const entitlement = resolveQuadmaxEntitlement({
    projectId,
    role: session!.role,
    isSandbox: false,
    planOverride: liveCtx?.planOverride || null,
  });

  if (entitlement.tier !== "autopilot") {
    return NextResponse.json(
      {
        ok: false,
        code: "AUTOPILOT_REQUIRED",
        error: "Persistent stakeholder QuadMax memory requires QuadMax Autopilot.",
      },
      { status: 403 }
    );
  }

  const saved = await saveJarvisMemoryItem(
    {
      projectId,
      actorId: session!.actorId,
      personaId: entitlement.persona.id,
    },
    {
      kind,
      title,
      content,
      metadata:
        body.metadata && typeof body.metadata === "object"
          ? (body.metadata as Record<string, unknown>)
          : undefined,
    }
  );

  if (!saved) {
    return NextResponse.json(
      { ok: false, error: "Could not persist QuadMax memory record." },
      { status: 503 }
    );
  }

  return NextResponse.json({ ok: true, item: saved }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const isSandbox = process.env.NEXT_PUBLIC_APP_MODE === "sandbox";
  const session = isSandbox ? null : readV2SessionFromRequest(req);

  if (!isSandbox && !session) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project session required." },
      { status: 401 }
    );
  }

  const id = String(req.nextUrl.searchParams.get("id") || "").trim();
  if (!id) {
    return NextResponse.json({ ok: false, error: "Memory item id is required." }, { status: 400 });
  }

  if (isSandbox) {
    return NextResponse.json({ ok: true, deletedId: id });
  }

  const deleted = await deleteJarvisMemoryItem(
    { projectId: session!.projectId, actorId: session!.actorId },
    id
  );
  return NextResponse.json({ ok: deleted, deletedId: id });
}
