import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import { runIfcIdsAudit } from "@/lib/v2/ifcIdsEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_ROLES = new Set(["SEOR", "ARCHITECT", "MEP_ENGINEER", "QS_FINANCE", "CONTRACTOR"]);
const MAX_IFC_BYTES = 4 * 1024 * 1024;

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
        code: "IFC_IDS_FORBIDDEN",
        error: `Role '${session.role}' cannot execute IFC IDS compliance audits. Restricted to technical & commercial roles.`,
      },
      { status: 403 }
    );
  }

  try {
    const contentType = (req.headers.get("content-type") || "").toLowerCase();
    let ifcText = "";
    let prevIfcText: string | undefined;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File) || file.size === 0) {
        return NextResponse.json({ ok: false, error: "Attach a valid .ifc file under 'file'." }, { status: 400 });
      }
      if (file.size > MAX_IFC_BYTES) {
        return NextResponse.json({ ok: false, error: "IFC file exceeds 4 MB direct audit cap." }, { status: 400 });
      }
      ifcText = await file.text();
      const prevFile = form.get("prevFile");
      if (prevFile instanceof File && prevFile.size > 0) {
        if (prevFile.size > MAX_IFC_BYTES) {
          return NextResponse.json({ ok: false, error: "Previous revision IFC exceeds 4 MB cap." }, { status: 400 });
        }
        prevIfcText = await prevFile.text();
      }
    } else {
      const parsed = await parseJsonObject(req);
      if (!parsed.ok) return parsed.response;
      ifcText = typeof parsed.data.ifcText === "string" ? parsed.data.ifcText : "";
      prevIfcText = typeof parsed.data.prevIfcText === "string" ? parsed.data.prevIfcText : undefined;
    }

    if (!ifcText.trim() || !ifcText.includes("ISO-10303-21")) {
      return NextResponse.json(
        { ok: false, error: "Input must be a valid ISO-10303-21 STEP .ifc file." },
        { status: 400 }
      );
    }

    const result = runIfcIdsAudit(ifcText, prevIfcText);
    return NextResponse.json({
      ok: true,
      projectId: session.projectId,
      invokedByRole: session.role,
      ...result,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "IFC IDS audit failed." },
      { status: 400 }
    );
  }
}
