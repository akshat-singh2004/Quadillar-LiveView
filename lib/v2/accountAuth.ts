import type { NextRequest, NextResponse } from "next/server";
import type { CollaboratorRole } from "@/lib/v2/authorityEngine";

export const V2_ACCOUNT_COOKIE = "qdl_account_session";
const ACCOUNT_TTL_SEC = 60 * 60 * 24 * 30; // 30 days

export interface V2AccountSession {
  userId: string;
  email: string;
  fullName: string;
  phone: string;
  designationCode: string;
  designationLabel: string;
  mappedRole: CollaboratorRole;
  consoleAccess: boolean;
  organizationName: string | null;
  credentialNumber: string | null;
  verificationStatus: "PENDING_VERIFICATION" | "VERIFIED_CONTACT" | "VERIFIED_PRO";
  iat: number;
  exp: number;
}

const enc = new TextEncoder();

function toB64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromB64Url(str: string): Uint8Array {
  const pad = str.length % 4 === 0 ? "" : "=".repeat(4 - (str.length % 4));
  const bin = atob(str.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

let devEphemeralAccountSecret: string | null = null;

function resolveServerAccountSecret(): string {
  const secret =
    process.env.V2_SESSION_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SECURITY_MISCONFIG: V2_SESSION_SECRET or SUPABASE_SERVICE_ROLE_KEY is required in production.");
  }
  if (!devEphemeralAccountSecret) {
    const rand = new Uint8Array(24);
    crypto.getRandomValues(rand);
    devEphemeralAccountSecret = `dev-ephemeral-acct-${toB64Url(rand)}`;
  }
  return devEphemeralAccountSecret;
}

async function getHmacKey(): Promise<CryptoKey> {
  const rawSecret = resolveServerAccountSecret();
  const keyBytes = await crypto.subtle.digest("SHA-256", enc.encode(`qdl-account-v1:${rawSecret}`));
  return crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function signAccountToken(input: Omit<V2AccountSession, "iat" | "exp">): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const payload: V2AccountSession = {
    ...input,
    email: input.email.trim().toLowerCase(),
    iat: now,
    exp: now + ACCOUNT_TTL_SEC,
  };
  const body = toB64Url(enc.encode(JSON.stringify(payload)));
  const key = await getHmacKey();
  const sigBuf = await crypto.subtle.sign("HMAC", key, enc.encode(body));
  return `${body}.${toB64Url(new Uint8Array(sigBuf))}`;
}

export async function verifyAccountToken(token: string | undefined | null): Promise<V2AccountSession | null> {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  try {
    const key = await getHmacKey();
    const expectedBuf = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(body)));
    const actualBuf = fromB64Url(sig);
    if (expectedBuf.length !== actualBuf.length) return null;
    let diff = 0;
    for (let i = 0; i < expectedBuf.length; i++) diff |= expectedBuf[i] ^ actualBuf[i];
    if (diff !== 0) return null;

    const decoded = new TextDecoder().decode(fromB64Url(body));
    const parsed = JSON.parse(decoded) as V2AccountSession;
    const now = Math.floor(Date.now() / 1000);
    if (!parsed?.userId || !parsed?.email || !parsed?.mappedRole || !parsed?.exp || parsed.exp < now) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function readAccountSessionFromRequest(req: NextRequest): Promise<V2AccountSession | null> {
  const raw = req.cookies.get(V2_ACCOUNT_COOKIE)?.value;
  return verifyAccountToken(raw);
}

export async function attachAccountCookie(
  res: NextResponse,
  payload: Omit<V2AccountSession, "iat" | "exp">
): Promise<void> {
  const token = await signAccountToken(payload);
  res.cookies.set(V2_ACCOUNT_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ACCOUNT_TTL_SEC,
  });
}

export function clearAccountCookie(res: NextResponse): void {
  res.cookies.set(V2_ACCOUNT_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
