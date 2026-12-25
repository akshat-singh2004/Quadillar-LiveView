import fs from "node:fs";
import path from "node:path";

const manifestSrc = fs.readFileSync("lib/v2/platformManifest.ts", "utf8");
const iotSrc = fs.readFileSync("lib/domain/iotTelemetryBridge.ts", "utf8");
const runnerSrc = fs.readFileSync("scripts/ci/run-all-gates.mjs", "utf8");

const verMatch = manifestSrc.match(/export const PLATFORM_VERSION = "([^"]+)"/);
if (!verMatch) {
  console.error("MANIFEST SYNC FAILED: PLATFORM_VERSION not found in lib/v2/platformManifest.ts");
  process.exit(1);
}
const platformVersion = verMatch[1];

const firstRelMatch = manifestSrc.match(/RECENT_SHIPPED_RELEASES[\s\S]*?version:\s*"v([^"]+)"/);
if (!firstRelMatch || firstRelMatch[1] !== platformVersion) {
  console.error(
    `MANIFEST SYNC FAILED: PLATFORM_VERSION (${platformVersion}) !== RECENT_SHIPPED_RELEASES[0] (${firstRelMatch?.[1] || "missing"})`
  );
  process.exit(1);
}

const iotArrMatch = iotSrc.match(/SUPPORTED_IOT_CATEGORIES = \[([\s\S]*?)\] as const;/);
const actualIotCount = (iotArrMatch?.[1].match(/"[A-Z0-9_]+"/g) || []).length;
const manifestIotMatch = manifestSrc.match(/iotStreamCount:\s*(\d+)/);
if (!manifestIotMatch || Number(manifestIotMatch[1]) !== actualIotCount) {
  console.error(
    `MANIFEST SYNC FAILED: PLATFORM_METRICS.iotStreamCount (${manifestIotMatch?.[1]}) !== SUPPORTED_IOT_CATEGORIES.length (${actualIotCount})`
  );
  process.exit(1);
}

// Verify ciGateCount in platformManifest.ts matches actual GATES.length + 1 in run-all-gates.mjs
const actualGateCount = (runnerSrc.match(/\{\s*id:\s*"G\d+"/g) || []).length + 1;
const manifestGateMatch = manifestSrc.match(/ciGateCount:\s*(\d+)/);
if (!manifestGateMatch || Number(manifestGateMatch[1]) !== actualGateCount) {
  console.error(
    `MANIFEST SYNC FAILED: PLATFORM_METRICS.ciGateCount (${manifestGateMatch?.[1]}) !== run-all-gates.mjs (${actualGateCount})`
  );
  process.exit(1);
}

// Verify every scripts/ci/test-phase*.cjs file is registered in run-all-gates.mjs
const phaseFiles = fs
  .readdirSync("scripts/ci")
  .filter((name) => /^test-phase.*\.cjs$/.test(name))
  .sort();
for (const pf of phaseFiles) {
  if (!runnerSrc.includes(`scripts/ci/${pf}`)) {
    console.error(`MANIFEST SYNC FAILED: scripts/ci/${pf} is not wired into scripts/ci/run-all-gates.mjs`);
    process.exit(1);
  }
}

const boundFiles = [
  "app/api/v2/readiness/route.ts",
  "components/layout/Sidebar.tsx",
  "components/v2/UniversalOsWorkspace.tsx",
  "app/deck/page.tsx",
  "app/changelog/page.tsx",
  "app/manual/page.tsx",
  "app/sandbox/page.tsx",
  "lib/v2/dossierBundleEngine.ts",
];

const errors = [];
for (const f of boundFiles) {
  const txt = fs.readFileSync(f, "utf8");
  if (!txt.includes("@/lib/v2/platformManifest")) {
    errors.push(`${f} does not import @/lib/v2/platformManifest`);
  }
  if (f !== "app/changelog/page.tsx") {
    if (/\b(v5\.\d+\.\d+|v6\.\d+\.\d+|26-Rail)\b/.test(txt)) {
      errors.push(`${f} contains stale hardcoded v5/v6 version or rail count`);
    }
    const vMatches = txt.match(/\bv[78]\.\d+\.\d+\b/g) || [];
    for (const m of vMatches) {
      if (m !== `v${platformVersion}`) {
        errors.push(`${f} contains stale hardcoded version ${m} (expected dynamic PLATFORM_VERSION v${platformVersion})`);
      }
    }
  }
}

if (errors.length > 0) {
  console.error("MANIFEST SYNC FAILED:\n  " + errors.join("\n  "));
  process.exit(1);
}

console.log(
  `Manifest-sync gate passed (v${platformVersion} | ${actualIotCount} IoT streams | ${actualGateCount} CI gates | ${phaseFiles.length} phase suites | ${boundFiles.length}/${boundFiles.length} public surfaces dynamically bound).`
);
