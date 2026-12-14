import { requireV1ApiSession } from "@/lib/server/v1ApiGuard";
import { jsonOk } from "@/lib/server/http";
import { getAiRouterDiagnostics } from "@/lib/ai/modelRouter";
import { getConfiguredExternalMcpServers } from "@/lib/mcp/outboundConnectors";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const __v1Auth = await requireV1ApiSession(req);
  if (!__v1Auth.ok) return __v1Auth.response;
  const ai = getAiRouterDiagnostics();
  const externalMcp = getConfiguredExternalMcpServers().map((s) => ({
    id: s.id,
    name: s.name,
    url: s.url,
    authConfigured: Boolean(s.authBearer),
  }));

  return jsonOk({
    ok: true,
    aiRouter: ai,
    mcpFabric: {
      inboundServerEndpoint: "/api/mcp",
      externalConnectorsCount: externalMcp.length,
      externalConnectors: externalMcp,
      builtInLiveConnectors: ["open_meteo_weather"],
    },
  });
}
