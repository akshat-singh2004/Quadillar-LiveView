export type PilotRoleId =
  | "PMC_LEAD"
  | "PRINCIPAL_ARCHITECT"
  | "SITE_ENGINEER"
  | "QA_QC_ENGINEER"
  | "QS_BILLING"
  | "CLIENT_EXECUTIVE";

export interface PilotRolePolicy {
  id: PilotRoleId;
  label: string;
  shortLabel: string;
  category: string;
  canWrite: boolean;
  canManageSettings: boolean;
  canTriggerIotBurst: boolean;
  allowedRoutes: "ALL" | string[];
}

export const PILOT_ROLE_POLICIES: Record<PilotRoleId, PilotRolePolicy> = {
  PMC_LEAD: {
    id: "PMC_LEAD",
    label: "Director / PMC Lead",
    shortLabel: "Director",
    category: "GOVERNANCE",
    canWrite: true,
    canManageSettings: true,
    canTriggerIotBurst: true,
    allowedRoutes: "ALL",
  },
  PRINCIPAL_ARCHITECT: {
    id: "PRINCIPAL_ARCHITECT",
    label: "Architect of Record",
    shortLabel: "Architect",
    category: "DESIGN",
    canWrite: true,
    canManageSettings: false,
    canTriggerIotBurst: false,
    allowedRoutes: [
      "/",
      "/site/digital-twin",
      "/quality/scan-vs-bim",
      "/site/360-tour",
      "/voice",
      "/site/dpr",
      "/schedule/gantt",
      "/milestones",
      "/quality/pour-cards",
      "/engineering/bbs",
      "/engineering/geotechnical",
      "/engineering/concrete-maturity",
      "/quality/ncr",
      "/contracts/variations",
      "/compliance/rera",
      "/handover/punch-list",
      "/closeout/audit-vault",
    ],
  },
  SITE_ENGINEER: {
    id: "SITE_ENGINEER",
    label: "Contractor / Site Lead",
    shortLabel: "Contractor",
    category: "OPERATIONS",
    canWrite: true,
    canManageSettings: false,
    canTriggerIotBurst: true,
    allowedRoutes: [
      "/",
      "/site/digital-twin",
      "/site/gis",
      "/site/360-tour",
      "/voice",
      "/site/dpr",
      "/site/gate-inward",
      "/operations/plant-machinery",
      "/site/labor",
      "/safety/ptw",
      "/commercial/hindrance-eot",
      "/schedule/gantt",
      "/milestones",
      "/quality/pour-cards",
      "/engineering/bbs",
      "/engineering/concrete-maturity",
      "/quality/ncr",
      "/materials/reconciliation",
      "/finance/measurement-book",
      "/finance/ra-bills",
      "/handover/punch-list",
    ],
  },
  QA_QC_ENGINEER: {
    id: "QA_QC_ENGINEER",
    label: "Quality Assurance Lead",
    shortLabel: "QA/QC",
    category: "QUALITY",
    canWrite: true,
    canManageSettings: false,
    canTriggerIotBurst: true,
    allowedRoutes: [
      "/",
      "/site/digital-twin",
      "/quality/scan-vs-bim",
      "/voice",
      "/site/dpr",
      "/safety/ptw",
      "/milestones",
      "/quality/pour-cards",
      "/engineering/bbs",
      "/engineering/geotechnical",
      "/engineering/concrete-maturity",
      "/quality/ncr",
      "/materials/reconciliation",
      "/handover/punch-list",
      "/closeout/audit-vault",
    ],
  },
  QS_BILLING: {
    id: "QS_BILLING",
    label: "QS / Statutory Auditor",
    shortLabel: "QS / Auditor",
    category: "FINANCE",
    canWrite: false,
    canManageSettings: false,
    canTriggerIotBurst: false,
    allowedRoutes: [
      "/",
      "/executive/evm-scurve",
      "/commercial/hindrance-eot",
      "/milestones",
      "/materials/reconciliation",
      "/finance/measurement-book",
      "/finance/ra-bills",
      "/finance/payment-applications",
      "/contracts/variations",
      "/contracts/claims-disputes",
      "/compliance/rera",
      "/closeout/audit-vault",
    ],
  },
  CLIENT_EXECUTIVE: {
    id: "CLIENT_EXECUTIVE",
    label: "Client / Homeowner (Read-Only)",
    shortLabel: "Client",
    category: "CLIENT",
    canWrite: false,
    canManageSettings: false,
    canTriggerIotBurst: false,
    allowedRoutes: [
      "/",
      "/site/digital-twin",
      "/site/360-tour",
      "/milestones",
      "/compliance/rera",
      "/closeout/audit-vault",
    ],
  },
};

export function mapAuthAppRoleToPilotRole(appRole?: string | null): PilotRoleId {
  const norm = String(appRole || "").trim().toUpperCase();
  if (norm === "DIRECTOR" || norm === "PMC_LEAD") return "PMC_LEAD";
  if (norm === "PRINCIPAL_ARCHITECT" || norm === "ARCHITECT") return "PRINCIPAL_ARCHITECT";
  if (norm === "SITE_ENGINEER" || norm === "CONTRACTOR") return "SITE_ENGINEER";
  if (norm === "QA_QC_ENGINEER") return "QA_QC_ENGINEER";
  if (norm === "AUDITOR" || norm === "QS_BILLING") return "QS_BILLING";
  if (norm === "CLIENT_EXECUTIVE" || norm === "CLIENT" || norm === "HOMEOWNER") {
    return "CLIENT_EXECUTIVE";
  }
  return "CLIENT_EXECUTIVE";
}

export function getRolePolicy(roleId?: string | null): PilotRolePolicy {
  const key = String(roleId || "PMC_LEAD").toUpperCase() as PilotRoleId;
  return PILOT_ROLE_POLICIES[key] || PILOT_ROLE_POLICIES.PMC_LEAD;
}

export function canAccessRoute(roleId: string | null | undefined, href: string): boolean {
  const policy = getRolePolicy(roleId);
  if (policy.allowedRoutes === "ALL") return true;
  return policy.allowedRoutes.includes(href);
}
