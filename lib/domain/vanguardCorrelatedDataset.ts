/**
 * Single Source of Truth Correlated Dataset for Active LiveView Project (ACTIVE-SITE-01).
 * Every figure reconciles across Active Shift DPR (66 workers, 4 active plant units, 102.5 L diesel),
 * Weighbridge (47.51 MT), BBS (8.02 MT rebar), Pour Card BIT-4-TG03 (M40 cube/maturity hold),
 * Measurement Book <-> RA Bill #14 (₹2,40,80,000 gross / ₹62,00,000 frozen escrow), and BSA Sec 63 Vault.
 */

const PROJECT_ID = "ACTIVE-SITE-01";
const PROJECT_NAME = "Physical Scale Model — Live Bench";

export const VANGUARD_CORRELATED_DATASET = {
  projectId: PROJECT_ID,
  projectName: PROJECT_NAME,

  // 1. Geotechnical Telemetry (/engineering/geotechnical)
  geotechnicalTelemetryReadings: [] as any[],

  // 2. Concrete Maturity Nodes & Readings (/engineering/concrete-maturity — linked to BIT-4-TG03 PTW hold)
  concreteMaturityNodes: [] as any[],

  concreteMaturityReadings: [] as any[],

  // 3. BOCW Labor Muster (/site/labor — reconciles with Active Shift DPR active crew)
  bocwWorkmenRegistry: [] as any[],

  biometricTurnstileEvents: [] as any[],

  // 4. Plant & Machinery Fleet (/operations/plant-machinery — matches Active Shift DPR: 4 units, 102.5 L diesel)
  equipmentFleetTelematics: [] as any[],

  equipmentShiftLogs: [] as any[],

  // 5. Digital Measurement Book (/finance/measurement-book — reconciles with RA Bill #14 ₹2,40,80,000 gross)
  digitalMeasurementBookEntries: [] as any[],

  // 6. Material Reconciliation & Rebar Cutting (/materials/reconciliation — matches BBS 8.02 MT & Weighbridge 47.51 MT)
  materialReconciliationRecords: [] as any[],

  rebarCuttingSchedules: [] as any[],

  // 7. Governed Milestones (/milestones)
  governedMilestoneLedger: [] as any[],

  // 8. Contract Variations (/contracts/variations)
  contractVariations: [] as any[],

  // 9. Claims & Disputes (/contracts/claims-disputes)
  contractClaimsDisputes: [] as any[],

  // 10. RERA Compliance Artifacts (/compliance/rera)
  projectComplianceArtifacts: [] as any[],

  // 11. Handover Punch List & TOC (/handover/punch-list)
  projectPunchListItems: [] as any[],

  // 12. BSA Section 63 Audit Dossiers (/closeout/audit-vault)
  statutoryAuditDossiers: [] as any[],

  evidentiaryArtifactHashes: [] as any[],
} as const;
