import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import { buildBcf3Package, type BcfTopicInput } from "@/lib/v2/bcf3Engine";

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
        code: "BCF_EXPORT_FORBIDDEN",
        error: `Role '${session.role}' cannot export BIM Coordination Format (BCF 3.0) packages.`,
      },
      { status: 403 }
    );
  }

  const parsed = await parseJsonObject(req);
  if (!parsed.ok) return parsed.response;

  const rawTopics = Array.isArray(parsed.data.topics) ? (parsed.data.topics as BcfTopicInput[]) : [];
  if (rawTopics.length === 0) {
    return NextResponse.json(
      { ok: false, error: "Provide at least one BCF topic under 'topics[]'." },
      { status: 400 }
    );
  }
  if (rawTopics.length > 100) {
    return NextResponse.json(
      { ok: false, error: "Maximum 100 BCF topics per package." },
      { status: 400 }
    );
  }

  const normalized: BcfTopicInput[] = rawTopics.map((t, i) => ({
    ...t,
    title: String(t.title || `Issue #${i + 1}`).slice(0, 160),
    description: String(t.description || "Exported from Quadillar LiveView Governance OS."),
    author: t.author || `${session.role.toLowerCase()}@quadillarcontech.me`,
  }));

  const { buffer, meta } = buildBcf3Package(session.projectId, normalized);
  const wantBinary = parsed.data.format === "binary" || req.nextUrl.searchParams.get("format") === "binary";

  if (wantBinary) {
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${meta.fileName}"`,
        "X-BCF-Version": "3.0",
        "X-Quadillar-SHA256": meta.sha256,
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.json({
    ok: true,
    projectId: session.projectId,
    exportedByRole: session.role,
    ...meta,
  });
}
