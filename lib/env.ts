const DEPRECATED_PROD_VARS = [
  "DIRECTOR_ACTION_PIN",
  "SITE_ENGINEER_PIN",
  "AUDITOR_ACCESS_PIN",
  "AUDITOR_PIN",
  "ALLOW_PUBLIC_DEMO_RESET",
  "ADMIN_SEED_TOKEN",
] as const;

export function getEnvSafetyWarnings(): string[] {
  const warnings: string[] = [];
  if (process.env.NODE_ENV !== "production") return warnings;
  if (String(process.env.PUBLIC_DEMO || "").toLowerCase() === "true") {
    warnings.push("PUBLIC_DEMO=true is ignored in production (S-05)");
  }
  for (const key of DEPRECATED_PROD_VARS) {
    if (process.env[key]) {
      warnings.push(`DEPRECATED_ENV_PRESENT:${key}`);
    }
  }
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    warnings.push("DISTRIBUTED_RATE_LIMIT_NOT_CONFIGURED");
  }
  return warnings;
}

export function assertFailClosedProductionEnv(): void {
  if (process.env.NODE_ENV !== "production") return;
  if (String(process.env.ALLOW_PUBLIC_DEMO_RESET || "").toLowerCase() === "true") {
    throw new Error("FATAL (S-05/SEC-01): ALLOW_PUBLIC_DEMO_RESET must never be enabled in production.");
  }
}
