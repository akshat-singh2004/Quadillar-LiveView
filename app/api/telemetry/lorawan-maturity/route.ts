import { NextRequest, NextResponse } from "next/server";
import {
  evaluateConcreteMaturity,
  parseChirpStackPayload,
} from "@/lib/governance/concreteMaturityGate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const raw = (await req.json()) as Record<string, unknown>;
    if (!raw || typeof raw !== "object") {
      return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
    }
    const parsed = parseChirpStackPayload(raw);
    const verdict = evaluateConcreteMaturity(parsed);
    const httpStatus = verdict.deshutteringDecision === "APPROVE_DESHUTTERING" ? 200 : 409;
    return NextResponse.json({ ok: true, verdict }, { status: httpStatus });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "LoRaWAN concrete maturity audit failed." },
      { status: 500 }
    );
  }
}
