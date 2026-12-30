import type { QuadmaxCapabilityId, QuadmaxTier } from "@/lib/quadmax/entitlements";

export interface QuadmaxToolTrace {
  id: string;
  toolName: string;
  label: string;
  engine?: string;
  minTier: QuadmaxTier;
  status: "RUNNING" | "VERIFIED" | "LOCKED" | "BLOCKED_RBAC" | "ERROR";
  summary: string;
  latencyMs?: number;
}

export interface QuadmaxUiAction {
  kind: "NAVIGATE" | "FOCUS_3D_TWIN";
  href?: string;
  label?: string;
  focusIds?: string[];
}

export interface QuadmaxUpgradeNudge {
  capability: QuadmaxCapabilityId;
  label: string;
  pitch: string;
  toolName: string;
}

export type QuadmaxServerHitlDraft =
  | {
      kind: "CREATE_NCR";
      ncrNo: string;
      zoneOrElement: string;
      severity: "MINOR" | "MAJOR" | "CRITICAL";
      withholdingInr: number;
      summary: string;
      contractorRep: string;
      targetRoute: "/quality/ncr";
    }
  | {
      kind: "CREATE_PTW";
      permitNumber: string;
      title: string;
      category: "HEAVY_CRANE_LIFT" | "CONFINED_SPACE" | "HOT_WORK_WELDING";
      locationZone: string;
      contractor: string;
      supervisor: string;
      windThresholdMs: number;
      targetRoute: "/safety/ptw";
    }
  | {
      kind: "CREATE_WEIGHBRIDGE";
      ticketNo: string;
      vehicleNo: string;
      material: string;
      supplier: string;
      challanNo: string;
      targetZone: string;
      grossKg: number;
      tareKg: number;
      challanKg: number;
      targetRoute: "/site/gate-inward";
    };
