import fs from "node:fs";

const manifestSrc = fs.readFileSync("lib/v2/platformManifest.ts", "utf8");
const iotSrc = fs.readFileSync("lib/domain/iotTelemetryBridge.ts", "utf8");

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

const boundFiles = [
  "app/api/v2/readiness/route.ts",
  "components/layout/Sidebar.tsx",
  "app/deck/page.tsx",
  "app/changelog/page.tsx",
  "app/manual/page.tsx",
  "app/sandbox/page.tsx",
];

const errors = [];
for (const f of boundFiles) {
  const txt = fs.readFileSync(f, "utf8");
  if (!txt.includes("@/lib/v2/platformManifest")) {
    errors.push(`${f} does not import @/lib/v2/platformManifest`);
  }
  if (f !== "app/changelog/page.tsx" && /\b(v5\.\d+\.\d+|v6\.\d+\.\d+|26-Rail)\b/.test(txt)) {
    errors.push(`${f} contains stale hardcoded version or rail count`);
  }
}

if (errors.length > 0) {
  console.error("MANIFEST SYNC FAILED:\n  " + errors.join("\n  "));
  process.exit(1);
}

console.log(
  `Manifest-sync gate passed (v${platformVersion} | ${actualIotCount} IoT streams | ${boundFiles.length}/${boundFiles.length} public surfaces dynamically bound).`
);
