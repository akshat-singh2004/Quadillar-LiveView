import crypto from "node:crypto";

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Guards scheduled or privileged server endpoints (/api/cron/*, internal admin tools).
 * - In production, ALWAYS FAILS CLOSED unless Authorization: Bearer <SECRET> or x-admin-secret
 *   matches the configured server secret using constant-time comparison.
 * - Public demo reset headers are permanently disabled.
 */
export function verifyServerSecret(
  req: Request,
  envVarName: "ADMIN_API_SECRET" | "CRON_SECRET" = "ADMIN_API_SECRET",
  _opts?: { allowPublicDemoResetHeader?: boolean }
): { allowed: boolean; reason?: string } {
  const secret =
    envVarName === "CRON_SECRET"
      ? process.env.CRON_SECRET || process.env.ADMIN_API_SECRET || process.env.ADMIN_SEED_TOKEN
      : process.env.ADMIN_SEED_TOKEN || process.env.ADMIN_API_SECRET || process.env.CRON_SECRET;

  if (process.env.NODE_ENV !== "production" && !secret) {
    return { allowed: true };
  }

  if (!secret) {
    return {
      allowed: false,
      reason: `${envVarName} is not configured in production; endpoint is locked fail-closed.`,
    };
  }

  const authHeader = req.headers.get("authorization") || "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const headerSecret = req.headers.get("x-admin-secret")?.trim() || "";

  if ((bearer && timingSafeEqualStr(bearer, secret)) || (headerSecret && timingSafeEqualStr(headerSecret, secret))) {
    return { allowed: true };
  }

  return { allowed: false, reason: "Unauthorized: invalid or missing server secret." };
}
