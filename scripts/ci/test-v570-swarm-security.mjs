import fs from "node:fs";

const migPath = "supabase/migrations/20261217_v570_agent_swarm_telemetry.sql";
const sql = fs.readFileSync(migPath, "utf8");

const requiredSqlChecks = [
  ["ENABLE RLS", /ENABLE ROW LEVEL SECURITY/i],
  ["FORCE RLS", /FORCE ROW LEVEL SECURITY/i],
  ["REVOKE ANON", /REVOKE ALL ON public\.agent_telemetry_runs FROM anon/i],
  ["PINNED SEARCH_PATH", /SET search_path = pg_catalog, public/i],
  ["APPEND-ONLY TRIGGER", /BEFORE UPDATE OR DELETE ON public\.agent_telemetry_runs/i],
  ["ROLLBACK NOTE", /-- Rollback note:/i],
];

for (const [label, rx] of requiredSqlChecks) {
  if (!rx.test(sql)) {
    console.error(`[FAIL] Migration security check failed: ${label}`);
    process.exit(1);
  }
}

const routeSrc = fs.readFileSync("app/api/v2/swarm-telemetry/route.ts", "utf8");
if (!/readV2SessionFromRequest/.test(routeSrc) || !/status:\s*401/.test(routeSrc)) {
  console.error("[FAIL] /api/v2/swarm-telemetry missing fail-closed 401 session check");
  process.exit(1);
}

console.log("[PASS] v5.7.0 B0 migration RLS/immutability & fail-closed route static checks passed.");
