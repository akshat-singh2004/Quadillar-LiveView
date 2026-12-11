import { NextRequest, NextResponse } from "next/server";

export async function parseJsonObject(
  req: NextRequest
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; response: NextResponse }> {
  let parsed: unknown;
  try {
    parsed = await req.json();
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: "Malformed or truncated JSON request body." },
        { status: 400 }
      ),
    };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: "Request body must be a valid JSON object." },
        { status: 400 }
      ),
    };
  }
  return { ok: true, data: parsed as Record<string, unknown> };
}
