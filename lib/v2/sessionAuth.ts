import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import type { CollaboratorRole } from "@/lib/v2/authorityEngine";

export const V2_SESSION_COOKIE = "qdl_v2_session";
const SESSION_TTL_SEC = 60 * 60 * 24 * 14; // 14 days

export interface V2SessionPayload {
  projectId: string;
  actorId: string;
  role: CollaboratorRole;
  displayName: string;
  authorityTier?: "PRIMARY_OWNER" | "ENDORSED_ADMIN" | "MEMBER";
  consoleAccess?: boolean;
  iat: number;
  exp: number;
}

let devEphemeralSessionSecret: string | null = null;

function getSigningSecret(): string {
  let s =
    process.env.V2_SESSION_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!s) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SECURITY_MISCONFIG: V2_SESSION_SECRET or SUPABASE_SERVICE_ROLE_KEY is required in production.");
    }
    if (!devEphemeralSessionSecret) {
      devEphemeralSessionSecret = crypto.randomBytes(32).toString("hex");
    }
    s = devEphemeralSessionSecret;
  }
  return crypto.createHash("sha256").update(`qdl-v2-session-v1:${s}`).digest("hex");
}

function b64urlEncode(buf: Buffer | string): string {
  return Buffer.from(buf)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function b64urlDecode(str: string): Buffer {
  const pad = str.length % 4 === 0 ? "" : "=".repeat(4 - (str.length % 4));
  return Buffer.from(str.replace(/-/g, "+").replace(/_/g, "/") + pad, "base64");
}

export function signV2Session(input: Omit<V2SessionPayload, "iat" | "exp">): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: V2SessionPayload = {
    ...input,
    projectId: input.projectId.trim().toLowerCase(),
    iat: now,
    exp: now + SESSION_TTL_SEC,
  };
  const body = b64urlEncode(JSON.stringify(payload));
  const sig = b64urlEncode(
    crypto.createHmac("sha256", getSigningSecret()).update(body).digest()
  );
  return `${body}.${sig}`;
}

export function verifyV2SessionToken(token: string | undefined | null): V2SessionPayload | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = b64urlEncode(
    crypto.createHmac("sha256", getSigningSecret()).update(body).digest()
  );
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(b64urlDecode(body).toString("utf-8")) as V2SessionPayload;
    const now = Math.floor(Date.now() / 1000);
    if (!parsed?.projectId || !parsed?.actorId || !parsed?.role || !parsed?.exp || parsed.exp < now) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function readV2SessionFromRequest(req: NextRequest): V2SessionPayload | null {
  const raw = req.cookies.get(V2_SESSION_COOKIE)?.value;
  return verifyV2SessionToken(raw);
}

export function attachV2SessionCookie(res: NextResponse, payload: Omit<V2SessionPayload, "iat" | "exp">): void {
  const token = signV2Session(payload);
  res.cookies.set(V2_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SEC,
  });
}

export function clearV2SessionCookie(res: NextResponse): void {
  res.cookies.set(V2_SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export function generateInviteToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(24).toString("base64url");
  const tokenHash = hashInviteToken(rawToken);
  return { rawToken, tokenHash };
}

export function hashInviteToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken.trim()).digest("hex");
}
