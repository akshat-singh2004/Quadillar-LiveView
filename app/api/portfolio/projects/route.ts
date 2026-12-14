import { requireV1ApiSession } from "@/lib/server/v1ApiGuard";
import { jsonOk } from "@/lib/server/http";
import { listPortfolioProjects } from "@/lib/domain/portfolioRegistry";
import { EXTREME_TG03_FIXTURE } from "@/lib/engines/molecularGovernor";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const __v1Auth = await requireV1ApiSession(req);
  if (!__v1Auth.ok) return __v1Auth.response;
  const projects = listPortfolioProjects();
  return jsonOk({
    ok: true,
    defaultProjectId: EXTREME_TG03_FIXTURE.projectId,
    count: projects.length,
    projects,
  });
}
