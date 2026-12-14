import { requireV1ApiSession } from "@/lib/server/v1ApiGuard";
import { NextRequest } from "next/server";
import { jsonOk } from "@/lib/server/http";
import { getAndVerifyProjectChain } from "@/lib/repositories/eventLedgerRepo";
import { EXTREME_TG03_FIXTURE } from "@/lib/engines/molecularGovernor";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const __v1Auth = await requireV1ApiSession(req);
  if (!__v1Auth.ok) return __v1Auth.response;
  const projectId = req.nextUrl.searchParams.get("projectId") || EXTREME_TG03_FIXTURE.projectId;
  const simulateTamper = req.nextUrl.searchParams.get("simulateTamper") === "1";

  const result = await getAndVerifyProjectChain(projectId, simulateTamper);
  return jsonOk({
    ok: true,
    ...result,
  });
}
