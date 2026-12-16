import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { isServerSandboxMode } from "@/lib/sandbox/serverEngines";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import {
  computeClause42Reconciliation,
  computeSclHindranceEot,
  type Clause42ItemInput,
  type EotCalculationInput,
} from "@/lib/v2/clause42EotEngine";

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
        code: "CLAUSE42_EOT_FORBIDDEN",
        error: `Role '${session.role}' cannot execute CPWD Clause 42 Reconciliation or SCL EOT Delay audits.`,
      },
      { status: 403 }
    );
  }

  const parsed = await parseJsonObject(req);
  if (!parsed.ok) return parsed.response;

  const action = String(parsed.data.action || "").trim().toUpperCase();
  try {
    if (action === "CLAUSE42") {
      const items = Array.isArray(parsed.data.items) ? (parsed.data.items as Clause42ItemInput[]) : [];
      const result = computeClause42Reconciliation(items);
      return NextResponse.json({
        ok: true,
        projectId: session.projectId,
        auditedByRole: session.role,
        ...result,
      });
    }

    if (action === "HINDRANCE_EOT") {
      const result = computeSclHindranceEot(parsed.data as unknown as EotCalculationInput);
      return NextResponse.json({
        ok: true,
        projectId: session.projectId,
        auditedByRole: session.role,
        ...result,
      });
    }

    return NextResponse.json(
      { ok: false, error: "Unsupported action. Use 'CLAUSE42' or 'HINDRANCE_EOT'." },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Clause 42 / EOT audit failed." },
      { status: 400 }
    );
  }
}
