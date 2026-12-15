import fs from "node:fs";

const PROTECTED_FILES = [
  "app/closeout/audit-vault/page.tsx",
  "app/contracts/claims-disputes/page.tsx",
  "app/contracts/variations/page.tsx",
  "app/milestones/page.tsx",
  "app/operations/plant-machinery/page.tsx",
  "app/site/labor/page.tsx",
  "app/compliance/rera/page.tsx",
  "app/finance/payment-applications/page.tsx",
  "app/settings/page.tsx",
  "app/system/commercial-gates/page.tsx",
  "components/spatial/MobileSafeSpatialGate.tsx",
  "components/spatial/ProjectArtifactGate.tsx",
  "components/layout/UnifiedHeader.tsx",
  "components/telemetry/LiveTelemetryStreamHUD.tsx",
];

const BANNED_RE = /(VANGUARD_CORRELATED_DATASET|GOMTI-NAGAR-PH1-FITOUT|BIT-4-TG03|COMPLIANT_TG03_FIXTURE)/;

let failures = 0;
for (const file of PROTECTED_FILES) {
  if (!fs.existsSync(file)) continue;
  const src = fs.readFileSync(file, "utf8");
  const m = src.match(BANNED_RE);
  if (m) {
    console.error(`[GHOST-DATA VIOLATION] ${file} contains forbidden fallback token: ${m[0]}`);
    failures++;
  }
}

if (failures > 0) {
  process.exit(1);
}
console.log(`Ghost-data guardrail passed (${PROTECTED_FILES.length} protected files checked, 0 violations).`);
