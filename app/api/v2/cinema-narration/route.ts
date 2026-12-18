import { NextResponse } from "next/server";

export type IngressLanguage = "en" | "hi" | "hinglish";

interface IngressParseRequest {
  transcript?: string;
  language?: IngressLanguage;
  beatId?: string;
}

export async function POST(req: Request) {
  const started = performance.now();
  try {
    const body = (await req.json().catch(() => ({}))) as IngressParseRequest;
    const transcript = String(body.transcript || "").trim().slice(0, 500);
    const language: IngressLanguage =
      body.language === "hi" || body.language === "hinglish" ? body.language : "en";
    const beatId = String(body.beatId || "");
    const hay = `${beatId} ${transcript}`.toLowerCase();

    const isGateSteel =
      beatId === "beat-09-steel-audit" ||
      /wb-?0608|560|steel|सरिया|ट्रक|truck|weighbridge|clause\s*42|कटौती|kam/i.test(hay);

    const isBasementLeak =
      beatId === "beat-03-b1-halt" ||
      /b1|waterstop|seal|शील|सील|18\s*mm|18\s*मिली|leak|खिसक|बेसमेंट|pour\s*hold/i.test(hay);

    if (isGateSteel) {
      return NextResponse.json({
        ok: true,
        language,
        transcript,
        actionKind: "FLAG_GATE",
        extracted: {
          location: "North Gate Weighbridge (WB-0608)",
          issue: "-560 kg (-2.84%) TMT Steel Shortage",
          rule: "CPWD Clause 42 (±2.0% Limit Exceeded)",
          impact: "₹72,800 Auto-Deducted & Entry Held",
          tone: "warn",
        },
        latencyMs: Math.max(1, Math.round(performance.now() - started)),
      });
    }

    if (isBasementLeak) {
      return NextResponse.json({
        ok: true,
        language,
        transcript,
        actionKind: "TRIGGER_B1_HOLD",
        extracted: {
          location: "Basement B1 • Grid A-1 (-3.60m RL)",
          issue: "18mm Waterproof Seal Displacement",
          rule: "IS 12200 Waterstop Alignment Gate",
          impact: "Concrete Pour Paused • Future Leak Prevented",
          tone: "warn",
        },
        latencyMs: Math.max(1, Math.round(performance.now() - started)),
      });
    }

    return NextResponse.json({
      ok: true,
      language,
      transcript,
      actionKind: "DISPATCH_DRONE",
      extracted: {
        location: "Active Construction Zone",
        issue: "Field Voice Note Logged",
        rule: "SHA-256 Field Log",
        impact: "Synced to Project Console & 3D Twin",
        tone: "ok",
      },
      latencyMs: Math.max(1, Math.round(performance.now() - started)),
    });
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid audio ingress payload" }, { status: 400 });
  }
}
