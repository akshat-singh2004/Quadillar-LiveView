import { requireV1ApiSession } from "@/lib/server/v1ApiGuard";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import { NextRequest, NextResponse } from "next/server";
import { requestRfc3161Timestamp } from "@/lib/governance/rfc3161Timestamp";
import { persistGovernanceEvent } from "@/lib/governance/supabaseGovernanceSink";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const __v1Auth = await requireV1ApiSession(req);
  if (!__v1Auth.ok) return __v1Auth.response;
  try {
    const __parsed = await parseJsonObject(req);
    if (!__parsed.ok) return __parsed.response;
    const body = __parsed.data as {
      projectId?: string;
      sha256Hex?: string;
      rawPayload?: string;
      tsaUrl?: string;
    };

    if (!body?.sha256Hex && !body?.rawPayload) {
      return NextResponse.json(
        { ok: false, error: "Provide either 'sha256Hex' (64-char hex) or 'rawPayload' (string)." },
        { status: 400 }
      );
    }

    const receipt = await requestRfc3161Timestamp({
      sha256Hex: body.sha256Hex,
      rawPayload: body.rawPayload,
      tsaUrl: body.tsaUrl,
    });

    const persistence = receipt.ok
      ? await persistGovernanceEvent({
          projectId: String(body.projectId || "vanguard-tower-a"),
          governor: "RFC3161-TSA-NOTARY",
          summary: `[${receipt.pkiStatusLabel}] BSA Sec. 63 Timestamp Sealed via ${receipt.tsaProvider} (${receipt.tsrTokenBytes} bytes) • Artifact=${receipt.artifactSha256Hex.slice(0, 16)}...`,
          evidenceSha256: receipt.tsrTokenSha256,
          lockEscrow: false,
        })
      : null;

    return NextResponse.json({ ...receipt, persistence }, { status: receipt.ok ? 200 : 502 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "RFC 3161 timestamping failed." },
      { status: 400 }
    );
  }
}
