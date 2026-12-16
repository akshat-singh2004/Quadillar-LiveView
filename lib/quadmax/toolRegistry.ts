"use client";

import { isSandboxMode, SANDBOX_STORAGE_PREFIX } from "@/lib/sandbox/mode";
import {
  SANDBOX_NCR_RECORDS,
  SANDBOX_PTW_RECORDS,
  SANDBOX_WEIGHBRIDGE_ENTRIES,
} from "@/lib/sandbox/referenceProject";

export type ToolGovernanceClass =
  | "CLASS_A_AUTO"
  | "CLASS_B_HITL"
  | "CLASS_C_BLOCKED";

export interface RouteCatalogEntry {
  href: string;
  label: string;
  aliases: string[];
  standard: string;
}

export const QUADMAX_ROUTE_CATALOG: RouteCatalogEntry[] = [
  { href: "/sandbox", label: "Sandbox Command Hub", aliases: ["sandbox", "hub", "home", "hq", "headquarters", "overview"], standard: "QCT-HQ-01" },
  { href: "/quality/ncr", label: "NCR Quality Liens", aliases: ["ncr", "defect", "liens", "non conformance", "honeycombing", "hold"], standard: "IS 456 / ISO 9001" },
  { href: "/quality/pour-cards", label: "Pour Cards & IS 516 Cubes", aliases: ["pour", "pour card", "cube", "concrete", "slump", "m40", "m50", "is 516"], standard: "IS 516 / IS 456" },
  { href: "/safety/ptw", label: "Permit to Work (PTW)", aliases: ["ptw", "permit", "safety", "crane", "wind", "hse", "confined space", "hot work"], standard: "IS 875 / OSHA" },
  { href: "/site/gate-inward", label: "Gate Inward & Weighbridge", aliases: ["weighbridge", "gate", "inward", "challan", "steel", "tmt", "cement", "shortage"], standard: "CPWD Clause 42" },
  { href: "/site/ndt", label: "NDT (UPV & SonReb)", aliases: ["ndt", "upv", "sonreb", "rebound", "ultrasonic", "core"], standard: "IS 13311" },
  { href: "/site/digital-twin", label: "3D BIM Digital Twin", aliases: ["bim", "twin", "digital twin", "3d", "model", "ifc"], standard: "ISO 19650" },
  { href: "/engineering/clashes", label: "BIM Clash Matrix (BCF 3.0)", aliases: ["clash", "clashes", "bcf", "coordination"], standard: "buildingSMART BCF 3.0" },
  { href: "/engineering/4d-simulator", label: "4D Sequence Simulator", aliases: ["4d", "simulator", "sequence", "playback"], standard: "ISO 19650 / WBS" },
  { href: "/schedule/gantt", label: "Critical Path Gantt (CPM)", aliases: ["gantt", "schedule", "cpm", "primavera", "p6", "critical path"], standard: "DCMA-14 / CPM" },
  { href: "/engineering/bbs", label: "Rebar BBS & Billet Nesting", aliases: ["bbs", "rebar", "bar bending", "reinforcement", "lap"], standard: "IS 2502 / IS 13920" },
  { href: "/drawings/redlines", label: "GFC Redlines & Drawings", aliases: ["drawing", "gfc", "redline", "sheet", "revision"], standard: "ISO 19650 CDE" },
  { href: "/finance/measurement-book", label: "IS 1200 e-MB Measurement Book", aliases: ["emb", "e-mb", "measurement", "boq", "measurement book"], standard: "IS 1200" },
  { href: "/finance/ra-bills", label: "RA Bills & Certified Billing", aliases: ["ra bill", "billing", "invoice", "tally", "payment"], standard: "CPWD Billing" },
  { href: "/materials/reconciliation", label: "Clause 42 Material Reconciliation", aliases: ["reconciliation", "clause 42", "material variance", "penal"], standard: "CPWD Clause 42" },
  { href: "/finance/price-escalation", label: "Clause 10CA Price Escalation", aliases: ["10ca", "escalation", "wpi", "price index"], standard: "CPWD Clause 10CA" },
  { href: "/executive/evm-scurve", label: "EVM S-Curve Cashflow", aliases: ["evm", "s-curve", "scurve", "cashflow", "cpi", "spi"], standard: "ISO 21508" },
  { href: "/commercial/hindrance-eot", label: "Hindrance Register & EOT", aliases: ["eot", "hindrance", "delay", "extension of time", "scl"], standard: "SCL Protocol" },
  { href: "/closeout/audit-vault", label: "BSA Sec. 63 Audit Vault", aliases: ["audit", "vault", "bsa", "65b", "63", "dossier", "evidence"], standard: "BSA Sec. 63" },
  { href: "/voice", label: "Field Voice Intake", aliases: ["voice", "hinglish", "dictate", "dpr"], standard: "Multimodal Intake" },
  { href: "/settings", label: "System Settings Console", aliases: ["settings", "config", "preferences", "hse thresholds"], standard: "System Admin" },
  { href: "/manual", label: "Standard Operating Manual", aliases: ["manual", "guide", "help", "procedures", "gates"], standard: "SOP Reference" },
  { href: "/deck", label: "Interactive Product Deck", aliases: ["deck", "pitch", "presentation", "slides"], standard: "Overview" },
  { href: "/changelog", label: "Patch Notes & Roadmap", aliases: ["changelog", "roadmap", "releases", "version"], standard: "Release Notes" },
];

export type HitlDraftPayload =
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

export async function computeSha256Hex(payload: unknown): Promise<string> {
  const text = typeof payload === "string" ? payload : JSON.stringify(payload);
  if (typeof window !== "undefined" && window.crypto?.subtle) {
    const buf = await window.crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(text)
    );
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return "0000000000000000000000000000000000000000000000000000000000000000";
}

export async function commitHitlDraftAction(
  draft: HitlDraftPayload,
  activeProjectId: string
): Promise<{ ok: boolean; sha256: string; route: string; message: string }> {
  const createdAt = new Date().toISOString();
  const sha256 = await computeSha256Hex({ ...draft, createdAt });
  const sandbox = isSandboxMode();

  if (draft.kind === "CREATE_NCR") {
    const key = sandbox
      ? `${SANDBOX_STORAGE_PREFIX}ncr`
      : activeProjectId
      ? `ql_v496_ncr_${activeProjectId}`
      : "";
    if (key && typeof window !== "undefined") {
      const existingRaw = localStorage.getItem(key);
      const existing =
        existingRaw !== null
          ? JSON.parse(existingRaw)
          : sandbox
          ? [...SANDBOX_NCR_RECORDS]
          : [];
      const next = [
        {
          id: `qm_ncr_${Date.now()}`,
          ncrNo: draft.ncrNo,
          zoneOrElement: draft.zoneOrElement,
          severity: draft.severity,
          status: "OPEN",
          summary: draft.summary,
          contractorRep: draft.contractorRep,
          withholdingInr: draft.withholdingInr,
          upvKmPerSec: null,
          createdAt,
          sha256,
        },
        ...existing,
      ];
      localStorage.setItem(key, JSON.stringify(next));
    }
    if (!sandbox && activeProjectId) {
      await fetch("/api/v2/field-logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPSERT",
          domain: "NCR",
          record: {
            id: `qm_ncr_${Date.now()}`,
            ncrNo: draft.ncrNo,
            zoneOrElement: draft.zoneOrElement,
            severity: draft.severity,
            status: "OPEN",
            summary: draft.summary,
            contractorRep: draft.contractorRep,
            withholdingInr: draft.withholdingInr,
            upvKmPerSec: null,
            createdAt,
            sha256,
          },
        }),
      }).catch(() => null);
    }
    return {
      ok: true,
      sha256,
      route: draft.targetRoute,
      message: `Sealed ${draft.ncrNo} (₹${draft.withholdingInr.toLocaleString("en-IN")} withholding) into the NCR register${!sandbox ? " & Escrow Gate" : ""}.`,
    };
  }

  if (draft.kind === "CREATE_PTW") {
    const key = sandbox
      ? `${SANDBOX_STORAGE_PREFIX}ptw`
      : activeProjectId
      ? `ql_v496_ptw_${activeProjectId}`
      : "";
    if (key && typeof window !== "undefined") {
      const existingRaw = localStorage.getItem(key);
      const existing =
        existingRaw !== null
          ? JSON.parse(existingRaw)
          : sandbox
          ? [...SANDBOX_PTW_RECORDS]
          : [];
      const next = [
        {
          id: `qm_ptw_${Date.now()}`,
          permitNumber: draft.permitNumber,
          title: draft.title,
          category: draft.category,
          locationZone: draft.locationZone,
          contractor: draft.contractor,
          supervisor: draft.supervisor,
          windThresholdMs: draft.windThresholdMs,
          status: "ACTIVE",
          createdAt,
          sha256,
        },
        ...existing,
      ];
      localStorage.setItem(key, JSON.stringify(next));
    }
    if (!sandbox && activeProjectId) {
      await fetch("/api/v2/field-logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPSERT",
          domain: "PTW",
          record: {
            id: `qm_ptw_${Date.now()}`,
            permitNumber: draft.permitNumber,
            title: draft.title,
            category: draft.category,
            locationZone: draft.locationZone,
            contractor: draft.contractor,
            supervisor: draft.supervisor,
            windThresholdMs: draft.windThresholdMs,
            status: "ACTIVE",
            createdAt,
            sha256,
          },
        }),
      }).catch(() => null);
    }
    return {
      ok: true,
      sha256,
      route: draft.targetRoute,
      message: `Issued ${draft.permitNumber} with ${draft.windThresholdMs} m/s wind threshold.`,
    };
  }

  const key = sandbox
    ? `${SANDBOX_STORAGE_PREFIX}gate`
    : activeProjectId
    ? `ql_v496_gate_${activeProjectId}`
    : "";
  if (key && typeof window !== "undefined") {
    const existingRaw = localStorage.getItem(key);
    const existing =
      existingRaw !== null
        ? JSON.parse(existingRaw)
        : sandbox
        ? [...SANDBOX_WEIGHBRIDGE_ENTRIES]
        : [];
    const next = [
      {
        id: `qm_wb_${Date.now()}`,
        ticketNo: draft.ticketNo,
        vehicleNo: draft.vehicleNo,
        material: draft.material,
        supplier: draft.supplier,
        challanNo: draft.challanNo,
        targetZone: draft.targetZone,
        grossKg: draft.grossKg,
        tareKg: draft.tareKg,
        challanKg: draft.challanKg,
        createdAt,
        sha256,
      },
      ...existing,
    ];
    localStorage.setItem(key, JSON.stringify(next));
  }
  if (!sandbox && activeProjectId) {
    await fetch("/api/v2/field-logs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "UPSERT",
        domain: "WEIGHBRIDGE",
        record: {
          id: `qm_wb_${Date.now()}`,
          ticketNo: draft.ticketNo,
          vehicleNo: draft.vehicleNo,
          material: draft.material,
          supplier: draft.supplier,
          challanNo: draft.challanNo,
          targetZone: draft.targetZone,
          grossKg: draft.grossKg,
          tareKg: draft.tareKg,
          challanKg: draft.challanKg,
          createdAt,
          sha256,
        },
      }),
    }).catch(() => null);
  }
  const netKg = Math.max(0, draft.grossKg - draft.tareKg);
  const deltaKg = netKg - draft.challanKg;
  return {
    ok: true,
    sha256,
    route: draft.targetRoute,
    message: `Logged weigh slip ${draft.ticketNo} (Net ${netKg.toLocaleString("en-IN")} kg, Variance ${deltaKg >= 0 ? "+" : ""}${deltaKg} kg).`,
  };
}

// Progressive W3C WebMCP Tool Registration (no-op on browsers without navigator.modelContext)
interface NavigatorWithModelContext extends Navigator {
  modelContext?: {
    registerTool?: (tool: {
      name: string;
      description: string;
      inputSchema: Record<string, unknown>;
      execute: (input: Record<string, unknown>) => Promise<unknown>;
    }) => void;
  };
}

let webMcpRegistered = false;

export function registerQuadmaxWebMcpTools(callbacks: {
  navigate: (href: string) => void;
  setTheme: (next: "light" | "dark") => void;
  toggleFullscreen: () => Promise<void>;
}): boolean {
  if (webMcpRegistered || typeof navigator === "undefined") return webMcpRegistered;
  const nav = navigator as NavigatorWithModelContext;
  if (!nav.modelContext || typeof nav.modelContext.registerTool !== "function") {
    return false;
  }

  try {
    nav.modelContext.registerTool({
      name: "quadillar_navigate_module",
      description:
        "Navigate Quadillar LiveView to a verified AEC module route (NCR, Pour Cards, PTW, Weighbridge, NDT, Digital Twin, Gantt, RA Bills, Settings).",
      inputSchema: {
        type: "object",
        properties: {
          route: {
            type: "string",
            enum: QUADMAX_ROUTE_CATALOG.map((r) => r.href),
          },
        },
        required: ["route"],
      },
      execute: async (input) => {
        const route = String(input.route || "/sandbox");
        callbacks.navigate(route);
        return { ok: true, navigatedTo: route };
      },
    });

    nav.modelContext.registerTool({
      name: "quadillar_set_surface_mode",
      description: "Switch Quadillar LiveView between daylight light mode, matte dark mode, or fullscreen operation mode.",
      inputSchema: {
        type: "object",
        properties: {
          theme: { type: "string", enum: ["light", "dark"] },
          toggleFullscreen: { type: "boolean" },
        },
      },
      execute: async (input) => {
        if (input.theme === "light" || input.theme === "dark") {
          callbacks.setTheme(input.theme);
        }
        if (input.toggleFullscreen === true) {
          await callbacks.toggleFullscreen();
        }
        return { ok: true };
      },
    });

    webMcpRegistered = true;
    return true;
  } catch {
    return false;
  }
}
