import fs from "node:fs";

const PROTECTED_FILES = [
  "app/closeout/audit-vault/page.tsx",
  "app/closeout/verify-dossier/page.tsx",
  "app/contracts/claims-disputes/page.tsx",
  "app/contracts/variations/page.tsx",
  "app/milestones/page.tsx",
  "app/operations/plant-machinery/page.tsx",
  "app/site/labor/page.tsx",
  "app/compliance/rera/page.tsx",
  "app/finance/payment-applications/page.tsx",
  "app/settings/page.tsx",
  "app/system/commercial-gates/page.tsx",
  "app/voice/page.tsx",
  "app/quality/ncr/_ClientView.tsx",
  "app/quality/pour-cards/_ClientView.tsx",
  "app/safety/ptw/_ClientView.tsx",
  "app/site/gate-inward/_ClientView.tsx",
  "app/site/ndt/_ClientView.tsx",
  "app/site/digital-twin/_ClientView.tsx",
  "app/actions/cube-actions.ts",
  "app/actions/dpr-actions.ts",
  "app/actions/labor-actions.ts",
  "app/actions/ptw-actions.ts",
  "components/spatial/MobileSafeSpatialGate.tsx",
  "components/spatial/ProjectArtifactGate.tsx",
  "components/layout/UnifiedHeader.tsx",
  "components/telemetry/LiveTelemetryStreamHUD.tsx",
  "components/commercial/AdjudicateEotModal.tsx",
  "components/commercial/QualityEscrowKillSwitch.tsx",
  "components/equipment/RegisterPlantAssetModal.tsx",
  "components/field/FieldGroundingDrawer.tsx",
  "components/field/LiveWebcamSpoofScanner.tsx",
  "components/bim/AutonomousEscalationHud.tsx",
  "context/ProjectContext.tsx",
];

const BANNED_RE =
  /(VANGUARD_CORRELATED_DATASET|VANGUARD_GENOME|VANGUARD-COMMERCIAL-HUB|GOMTI-NAGAR-PH1-FITOUT|GOMTI-PH1|BIT-4-TG03|COMPLIANT_TG03_FIXTURE|L&T Construction \(Civil Package\)|vanguard-lko-01|PC-VGD-|NCR-VGD-|PTW-VGD-|WB-VGD-|SNAG-VANGUARD|Rajesh Sethi|Manohar Lal)/;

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

if (failures > 0) process.exit(1);
console.log(`Ghost-data guardrail passed (${PROTECTED_FILES.length} protected files checked, 0 violations).`);
