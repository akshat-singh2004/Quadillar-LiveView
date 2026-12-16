import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { isServerSandboxMode } from "@/lib/sandbox/serverEngines";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import { computeIs2502Bbs, parseBbsCsv, type RawBbsItem } from "@/lib/v2/is2502BbsEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_ROLES = new Set(["SEOR", "ARCHITECT", "MEP_ENGINEER", "QS_FINANCE", "CONTRACTOR"]);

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
      {
        ok: false,
        code: "REBAR_BBS_FORBIDDEN",
        error: `Role '${session.role}' cannot invoke IS 2502 Rebar BBS computations.`,
      },
      { status: 403 }
    );
  }

  try {
    const contentType = (req.headers.get("content-type") || "").toLowerCase();
    let items: RawBbsItem[] = [];
    let wastagePct = 3;
    let ratePerMtInr: number | undefined;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File) || file.size === 0) {
        return NextResponse.json({ ok: false, error: "Attach a valid BBS .csv file." }, { status: 400 });
      }
      if (file.size > 2 * 1024 * 1024) {
        return NextResponse.json({ ok: false, error: "CSV exceeds 2 MB limit." }, { status: 400 });
      }
      items = parseBbsCsv(await file.text());
      const w = Number(form.get("wastagePct") ?? "3");
      if (Number.isFinite(w) && w >= 0) wastagePct = w;
      const rate = Number(form.get("ratePerMtInr") ?? "");
      if (Number.isFinite(rate) && rate > 0) ratePerMtInr = rate;
    } else {
      const parsed = await parseJsonObject(req);
      if (!parsed.ok) return parsed.response;
      const body = parsed.data;
      if (typeof body.csvText === "string" && body.csvText.trim()) {
        items = parseBbsCsv(body.csvText);
      } else if (Array.isArray(body.items)) {
        items = body.items as RawBbsItem[];
      }
      if (typeof body.wastagePct === "number" && Number.isFinite(body.wastagePct)) {
        wastagePct = body.wastagePct;
      }
      if (typeof body.ratePerMtInr === "number" && Number.isFinite(body.ratePerMtInr) && body.ratePerMtInr > 0) {
        ratePerMtInr = body.ratePerMtInr;
      }
    }

    if (items.length === 0) {
      return NextResponse.json(
        { ok: false, error: "Provide at least one rebar row in 'items[]' or a valid CSV." },
        { status: 400 }
      );
    }

    const result = computeIs2502Bbs(items, { wastagePct, ratePerMtInr });
    return NextResponse.json({
      ok: true,
      projectId: session.projectId,
      invokedByRole: session.role,
      ...result,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "IS 2502 BBS calculation failed." },
      { status: 400 }
    );
  }
}
