import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { parseVernacularFieldUpdate } from "@/lib/v2/vernacularFieldParser";
import {
  computeOfflineCaptureCanonicalHash,
  ingestOfflineFieldBatch,
} from "@/lib/v2/projectLedger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WRITE_ROLES = new Set(["SEOR", "ARCHITECT", "MEP_ENGINEER", "QS_FINANCE", "CONTRACTOR"]);

function verifyMetaSignature(rawBody: string, headerSig: string | null, appSecret: string): boolean {
  if (!headerSig || !headerSig.startsWith("sha256=")) return false;
  const expected = "sha256=" + crypto.createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");
  const a = Buffer.from(headerSig, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Meta WhatsApp Cloud API webhook verification handshake
export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get("hub.mode");
  const token = req.nextUrl.searchParams.get("hub.verify_token");
  const challenge = req.nextUrl.searchParams.get("hub.challenge");
  const expectedToken = (process.env.WHATSAPP_VERIFY_TOKEN || "").trim();

  if (mode === "subscribe" && expectedToken && token === expectedToken && challenge) {
    return new NextResponse(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return NextResponse.json(
    { ok: false, code: "WHATSAPP_VERIFY_FAILED", error: "Invalid hub.verify_token or WHATSAPP_VERIFY_TOKEN not configured." },
    { status: 403 }
  );
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  let body: Record<string, any> = {};
  try {
    body = rawBody ? (JSON.parse(rawBody) as Record<string, any>) : {};
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON webhook payload." }, { status: 400 });
  }

  const appSecret = (process.env.WHATSAPP_APP_SECRET || "").trim();
  const sigHeader = req.headers.get("x-hub-signature-256");
  const hmacVerified = Boolean(appSecret && verifyMetaSignature(rawBody, sigHeader, appSecret));
  const session = readV2SessionFromRequest(req);

  if (!hmacVerified) {
    if (!session) {
      return NextResponse.json(
        { ok: false, code: "WHATSAPP_AUTH_REQUIRED", error: "Valid Meta HMAC signature or active project session required." },
        { status: 401 }
      );
    }
    if (!WRITE_ROLES.has(session.role)) {
      return NextResponse.json(
        { ok: false, code: "WHATSAPP_WRITE_FORBIDDEN", error: `Role '${session.role}' cannot commit WhatsApp field updates.` },
        { status: 403 }
      );
    }
  }

  // Extract message from Meta WhatsApp Cloud API envelope OR direct shorthand payload
  const waMsg = body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
  const rawText = String(waMsg?.text?.body || body?.text || "").trim();
  const senderPhone = String(waMsg?.from || body?.from || "whatsapp-field-user").trim();
  const wamid = String(waMsg?.id || body?.messageId || "").trim();

  if (!rawText) {
    return NextResponse.json({ ok: false, error: "No text message body found in WhatsApp payload." }, { status: 400 });
  }

  // Resolve target projectId from [PRJ:<id>] tag, header, body, or active session
  const tagMatch = rawText.match(/\[PRJ:([a-zA-Z0-9._-]+)\]/i);
  const projectId = String(
    session?.projectId ||
      req.headers.get("x-quadillar-project-id") ||
      body?.projectId ||
      tagMatch?.[1] ||
      ""
  ).trim();

  if (!projectId) {
    return NextResponse.json(
      { ok: false, code: "PROJECT_ID_REQUIRED", error: "Include [PRJ:<projectId>] in message, x-quadillar-project-id header, or active session." },
      { status: 400 }
    );
  }

  const cleanText = rawText.replace(/\[PRJ:[a-zA-Z0-9._-]+\]/gi, "").trim();
  const clientEventId = wamid
    ? `WA-${wamid.replace(/[^a-zA-Z0-9._:-]/g, "_").slice(0, 72)}`
    : `WA-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  try {
    const parsedUpdate = parseVernacularFieldUpdate({ text: cleanText });
    const capturedAtIso = waMsg?.timestamp
      ? new Date(Number(waMsg.timestamp) * 1000).toISOString()
      : new Date().toISOString();

    const clientPayloadSha256 = computeOfflineCaptureCanonicalHash({
      clientEventId,
      captureType: parsedUpdate.captureType,
      capturedAtIso,
      zoneRef: parsedUpdate.zoneRef,
      summary: parsedUpdate.normalizedSummary,
      withholdingLienInr: parsedUpdate.withholdingLienInr,
    });

    const sync = await ingestOfflineFieldBatch({
      projectId,
      actorId: session?.actorId || `wa_${senderPhone.replace(/[^0-9]/g, "").slice(-10) || "field"}`,
      actorRole: session?.role || "CONTRACTOR",
      events: [
        {
          clientEventId,
          captureType: parsedUpdate.captureType,
          capturedAtIso,
          zoneRef: parsedUpdate.zoneRef,
          summary: parsedUpdate.normalizedSummary,
          metrics: {
            channel: "WHATSAPP_CLOUD_API",
            senderPhone: senderPhone.slice(-10),
            detectedLanguage: parsedUpdate.detectedLanguage,
            severity: parsedUpdate.severity,
            indianCodeRef: parsedUpdate.indianCodeRef,
          },
          withholdingLienInr: parsedUpdate.withholdingLienInr,
          deviceId: "WHATSAPP-CLOUD-WEBHOOK",
          clientPayloadSha256,
        },
      ],
    });

    return NextResponse.json({
      ok: true,
      channel: "WHATSAPP_CLOUD_API",
      authMode: hmacVerified ? "META_HMAC_SHA256" : "SESSION_RBAC",
      projectId,
      clientEventId,
      parsed: parsedUpdate,
      sync,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "WhatsApp webhook processing failed." },
      { status: 400 }
    );
  }
}
