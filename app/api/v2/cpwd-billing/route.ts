import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { isServerSandboxMode } from "@/lib/sandbox/serverEngines";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import {
  computeCpwdEscalation,
  computeIs1200MbAndRaBill,
  type Clause10CaItemInput,
  type Clause10CcInput,
  type RaBillCascadeInput,
} from "@/lib/v2/cpwdBillingEngine";
import { parseTier1RaBillXlsx } from "@/lib/v2/xlsxRaBillParser";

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
        code: "CPWD_BILLING_FORBIDDEN",
        error: `Role '${session.role}' cannot certify CPWD Escalation or IS 1200 RA Bills.`,
      },
      { status: 403 }
    );
  }

  const contentType = req.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    try {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json({ ok: false, error: "Upload a valid .xlsx file under form field 'file'." }, { status: 400 });
      }
      if (file.size > 15 * 1024 * 1024) {
        return NextResponse.json({ ok: false, error: "Excel workbook exceeds 15 MB limit." }, { status: 413 });
      }
      const buf = Buffer.from(await file.arrayBuffer());
      const parsedBundle = parseTier1RaBillXlsx(buf);
      const bill = computeIs1200MbAndRaBill(parsedBundle.cascadeInput);
      return NextResponse.json({
        ok: true,
        projectId: session.projectId,
        certifiedByRole: session.role,
        fileName: file.name,
        metadata: parsedBundle.metadata,
        cascadeInput: parsedBundle.cascadeInput,
        bill,
      });
    } catch (err) {
      return NextResponse.json(
        { ok: false, error: err instanceof Error ? err.message : "Failed to parse Excel RA Bill." },
        { status: 400 }
      );
    }
  }

  const parsed = await parseJsonObject(req);
  if (!parsed.ok) return parsed.response;

  const action = String(parsed.data.action || "").trim().toUpperCase();
  try {
    if (action === "ESCALATION") {
      const items = Array.isArray(parsed.data.clause10CaItems)
        ? (parsed.data.clause10CaItems as Clause10CaItemInput[])
        : [];
      const cc =
        parsed.data.clause10Cc && typeof parsed.data.clause10Cc === "object"
          ? (parsed.data.clause10Cc as Clause10CcInput)
          : null;
      if (items.length === 0 && !cc) {
        return NextResponse.json(
          { ok: false, error: "Provide clause10CaItems[] or clause10Cc object." },
          { status: 400 }
        );
      }
      const result = computeCpwdEscalation(items, cc);
      return NextResponse.json({
        ok: true,
        projectId: session.projectId,
        certifiedByRole: session.role,
        ...result,
      });
    }

    if (action === "RA_BILL") {
      const result = computeIs1200MbAndRaBill(parsed.data as unknown as RaBillCascadeInput);
      return NextResponse.json({
        ok: true,
        projectId: session.projectId,
        certifiedByRole: session.role,
        ...result,
      });
    }

    return NextResponse.json(
      { ok: false, error: "Unsupported action. Use 'ESCALATION', 'RA_BILL', or upload multipart .xlsx." },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "CPWD billing computation failed." },
      { status: 400 }
    );
  }
}
