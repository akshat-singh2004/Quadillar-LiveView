import { NextRequest, NextResponse } from "next/server";
import { requestRfc3161Timestamp } from "@/lib/governance/rfc3161Timestamp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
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

    return NextResponse.json(receipt, { status: receipt.ok ? 200 : 502 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "RFC 3161 timestamping failed." },
      { status: 400 }
    );
  }
}
