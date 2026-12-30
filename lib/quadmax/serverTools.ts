import { Type, type FunctionDeclaration } from "@google/genai";
import {
  canUseCapability,
  getLockedUpgradePrompt,
  QUADMAX_CAPABILITY_CATALOG,
  type QuadmaxCapabilityId,
  type QuadmaxEntitlementDecision,
} from "@/lib/quadmax/entitlements";
import {
  loadQuadmaxLiveProjectContext,
  type QuadmaxLiveProjectGroundTruth,
} from "@/lib/quadmax/liveContextLoader";
import type {
  QuadmaxServerHitlDraft,
  QuadmaxToolTrace,
  QuadmaxUiAction,
  QuadmaxUpgradeNudge,
} from "@/lib/quadmax/skydiveTypes";
import {
  computeAstmC1074Maturity,
  computeIs6403GeotechSbc,
  computeIs875WindCrane,
  type FootingShape,
} from "@/lib/v2/sitePhysicsEngine";
import {
  computeClause42Reconciliation,
  computeSclHindranceEot,
  type Clause42Category,
  type HindranceAttribution,
} from "@/lib/v2/clause42EotEngine";
import { loadLivePortfolioRipple } from "@/lib/v2/portfolioRippleEngine";

export interface QuadmaxToolExecutionContext {
  projectId: string;
  isSandbox: boolean;
  userId?: string | null;
  email?: string | null;
  entitlement: QuadmaxEntitlementDecision;
  cachedLiveContext?: QuadmaxLiveProjectGroundTruth | null;
}

export interface QuadmaxServerToolOutcome {
  trace: QuadmaxToolTrace;
  responsePayload: Record<string, unknown>;
  uiAction?: QuadmaxUiAction;
  hitlDraft?: QuadmaxServerHitlDraft;
  upgradeNudge?: QuadmaxUpgradeNudge;
}

const SERVER_ROUTE_CATALOG: Array<{ href: string; label: string; aliases: string[] }> = [
  { href: "/console", label: "Project Governance Console", aliases: ["console", "dashboard", "overview", "home", "hub"] },
  { href: "/quality/ncr", label: "NCR Quality Liens", aliases: ["ncr", "defect", "liens", "non conformance", "quality", "hold"] },
  { href: "/quality/pour-cards", label: "Pour Cards & IS 516 Cubes", aliases: ["pour", "pour card", "cube", "concrete", "slump", "is 516"] },
  { href: "/safety/ptw", label: "Permit to Work (PTW)", aliases: ["ptw", "permit", "safety", "crane", "wind", "hse"] },
  { href: "/site/gate-inward", label: "Gate Inward & Weighbridge", aliases: ["weighbridge", "gate", "inward", "challan", "shortage"] },
  { href: "/site/ndt", label: "NDT (UPV & SonReb)", aliases: ["ndt", "upv", "sonreb", "rebound", "ultrasonic"] },
  { href: "/site/digital-twin", label: "3D BIM Digital Twin", aliases: ["bim", "twin", "digital twin", "3d", "model", "ifc"] },
  { href: "/engineering/clashes", label: "BIM Clash Matrix (BCF 3.0)", aliases: ["clash", "clashes", "bcf", "coordination"] },
  { href: "/engineering/4d-simulator", label: "4D Sequence Simulator", aliases: ["4d", "simulator", "sequence"] },
  { href: "/schedule/gantt", label: "Critical Path Gantt (CPM)", aliases: ["gantt", "schedule", "cpm", "primavera", "p6", "critical path"] },
  { href: "/engineering/bbs", label: "Rebar BBS & Billet Nesting", aliases: ["bbs", "rebar", "bar bending", "reinforcement"] },
  { href: "/drawings/redlines", label: "GFC Redlines & Drawings", aliases: ["drawing", "gfc", "redline", "sheet"] },
  { href: "/finance/measurement-book", label: "IS 1200 e-MB Measurement Book", aliases: ["emb", "e-mb", "measurement", "boq"] },
  { href: "/finance/ra-bills", label: "RA Bills & Certified Billing", aliases: ["ra bill", "billing", "invoice", "tally", "payment"] },
  { href: "/materials/reconciliation", label: "Clause 42 Material Reconciliation", aliases: ["reconciliation", "clause 42", "material variance", "penal"] },
  { href: "/finance/price-escalation", label: "Clause 10CA Price Escalation", aliases: ["10ca", "escalation", "wpi"] },
  { href: "/executive/evm-scurve", label: "EVM S-Curve Cashflow", aliases: ["evm", "s-curve", "scurve", "cashflow", "cpi", "spi"] },
  { href: "/commercial/hindrance-eot", label: "Hindrance Register & EOT", aliases: ["eot", "hindrance", "delay", "extension of time", "scl"] },
  { href: "/closeout/audit-vault", label: "BSA Sec. 63 Audit Vault", aliases: ["audit", "vault", "bsa", "65b", "63", "dossier", "evidence"] },
  { href: "/voice", label: "Field Voice Intake", aliases: ["voice", "hinglish", "dictate", "dpr"] },
  { href: "/settings", label: "System Settings Console", aliases: ["settings", "config", "preferences"] },
];

interface ToolPolicyMeta {
  label: string;
  engine: string;
  capability: QuadmaxCapabilityId;
}

const TOOL_POLICY: Record<string, ToolPolicyMeta> = {
  inspect_live_project_gates: {
    label: "Live Project Gates & Ledger",
    engine: "liveInterlockBridge",
    capability: "live_diagnostics",
  },
  navigate_liveview_module: {
    label: "LiveView Module Navigation",
    engine: "skydiveRouter",
    capability: "basic_navigation",
  },
  simulate_site_physics: {
    label: "Deterministic Site Physics",
    engine: "sitePhysicsEngine",
    capability: "what_if_simulation",
  },
  simulate_clause42_material_variance: {
    label: "CPWD Clause 42 Reconciliation",
    engine: "clause42EotEngine",
    capability: "what_if_simulation",
  },
  simulate_scl_hindrance_eot: {
    label: "SCL Hindrance & EOT / LD",
    engine: "clause42EotEngine",
    capability: "what_if_simulation",
  },
  inspect_portfolio_contagion: {
    label: "Portfolio Ripple Sentinel",
    engine: "portfolioRippleEngine",
    capability: "proactive_sentinel",
  },
  skydive_focus_3d_twin: {
    label: "3D Twin Spatial Focus",
    engine: "skydiveSpatialBridge",
    capability: "skydive_ui_control",
  },
  stage_hitl_governance_draft: {
    label: "HITL Governance Draft",
    engine: "hitlApprovalGate",
    capability: "autonomous_drafts_hitl",
  },
};

export const QUADMAX_SERVER_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "inspect_live_project_gates",
    description:
      "Inspect the active project's server-verified RA Bill write gate (HTTP 200 vs 423), defense score, active blocking interlocks, and hash-chained ledger count.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        focusArea: {
          type: Type.STRING,
          description: "Optional area to highlight: billing, physics, quality, or overview.",
        },
      },
    },
  },
  {
    name: "navigate_liveview_module",
    description:
      "Navigate the user's LiveView workspace to a specific module screen (e.g., RA Bills, NCR Quality Liens, Critical Path Gantt, Clause 42 Reconciliation, Audit Vault, 3D Digital Twin) while keeping QuadMax docked open.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        moduleQuery: {
          type: Type.STRING,
          description: "Target module name or keyword such as 'ra bills', 'ncr', 'gantt', 'clause 42', 'digital twin', 'audit vault', 'ptw', or 'emb'.",
        },
      },
      required: ["moduleQuery"],
    },
  },
  {
    name: "simulate_site_physics",
    description:
      "Run a deterministic site physics calculation using the verified V2 kernel (NEVER calculate in prose). Supports mode='WIND_CRANE' (IS 875 Part 3 / IS 4573), mode='CONCRETE_MATURITY' (ASTM C1074 / IS 456 stripping), or mode='GEOTECH_SBC' (IS 6403 footing bearing capacity).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        mode: {
          type: Type.STRING,
          enum: ["WIND_CRANE", "CONCRETE_MATURITY", "GEOTECH_SBC"],
          description: "Which deterministic physics kernel to run.",
        },
        label: { type: Type.STRING, description: "Element, crane, or footing label." },
        // WIND_CRANE fields
        basicWindSpeedMs: { type: Type.NUMBER, description: "IS 875 Vb in m/s (default 47 Lucknow, 44 Mumbai, 39 Bengaluru)." },
        siteGustSpeedMs: { type: Type.NUMBER, description: "Live or counterfactual 3-second site gust speed in m/s." },
        craneExposedAreaM2: { type: Type.NUMBER, description: "Optional crane windward area in m2." },
        mastHeightM: { type: Type.NUMBER, description: "Optional tower crane mast height in meters." },
        restoringMomentKnm: { type: Type.NUMBER, description: "Optional counter-ballast restoring moment in kNm." },
        // CONCRETE_MATURITY fields
        targetGradeMpa: { type: Type.NUMBER, description: "Target concrete grade in MPa (e.g. 30, 40, 50)." },
        avgTempC: { type: Type.NUMBER, description: "Average curing temperature in Celsius for uniform interval simulation." },
        durationHours: { type: Type.NUMBER, description: "Total curing duration in hours." },
        strippingThresholdPct: { type: Type.NUMBER, description: "Required % of target grade for stripping (default 70)." },
        // GEOTECH_SBC fields
        footingShape: { type: Type.STRING, enum: ["STRIP", "RECTANGULAR", "SQUARE", "CIRCULAR"] },
        widthM: { type: Type.NUMBER, description: "Footing width B in meters." },
        lengthM: { type: Type.NUMBER, description: "Footing length L in meters (for RECTANGULAR)." },
        depthM: { type: Type.NUMBER, description: "Foundation depth Df in meters." },
        cohesionKpa: { type: Type.NUMBER, description: "Soil cohesion c in kPa." },
        frictionAngleDeg: { type: Type.NUMBER, description: "Soil friction angle phi in degrees (0-45)." },
        unitWeightKnM3: { type: Type.NUMBER, description: "Soil unit weight gamma in kN/m3." },
        waterTableDepthM: { type: Type.NUMBER, description: "Optional water table depth Dw in meters." },
        appliedColumnLoadKn: { type: Type.NUMBER, description: "Optional applied column load P in kN." },
      },
      required: ["mode"],
    },
  },
  {
    name: "simulate_clause42_material_variance",
    description:
      "Run deterministic CPWD GCC Clause 42 material reconciliation (theoretical vs actual issued quantity, permissible tolerance, double-rate penal recovery INR, and IS 456 short-consumption quality hold).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        material: { type: Type.STRING, description: "Material description, e.g., 'Fe550D TMT Steel' or 'OPC 53 Cement'." },
        category: {
          type: Type.STRING,
          enum: ["CEMENT", "REBAR_STEEL", "STRUCTURAL_STEEL", "BITUMEN", "OTHER"],
        },
        unit: { type: Type.STRING, description: "Unit of measurement, e.g., 'MT', 'kg', 'bags'." },
        theoreticalQty: { type: Type.NUMBER, description: "Theoretical BOQ/BBS consumption quantity." },
        actualIssuedQty: { type: Type.NUMBER, description: "Actual material issued or received quantity." },
        issueRateInr: { type: Type.NUMBER, description: "Contract issue rate per unit in INR." },
        permissibleVarPct: { type: Type.NUMBER, description: "Optional custom permissible variance % (defaults to CPWD norm)." },
      },
      required: ["material", "unit", "theoreticalQty", "actualIssuedQty", "issueRateInr"],
    },
  },
  {
    name: "simulate_scl_hindrance_eot",
    description:
      "Run deterministic SCL Delay & Disruption Protocol (2nd Ed.) + CPWD Clause 5 EOT and Clause 2 Liquidated Damages calculation.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        contractValueInr: { type: Type.NUMBER, description: "Total contract value in INR." },
        originalDurationDays: { type: Type.NUMBER, description: "Original contract duration in days." },
        actualOrForecastDurationDays: { type: Type.NUMBER, description: "Actual or forecast completion duration in days." },
        hindranceTitle: { type: Type.STRING, description: "Primary hindrance event title." },
        hindranceStartDay: { type: Type.NUMBER, description: "Start day of primary hindrance (1-indexed)." },
        hindranceEndDay: { type: Type.NUMBER, description: "End day of primary hindrance." },
        attribution: {
          type: Type.STRING,
          enum: ["EMPLOYER_COMPENSABLE", "FORCE_MAJEURE_EXCUSABLE", "CONTRACTOR_CULPABLE"],
        },
        onCriticalPath: { type: Type.BOOLEAN, description: "Whether the hindrance impacted the critical path." },
        prolongationCostPerDayInr: { type: Type.NUMBER, description: "Optional prolongation overhead per day in INR." },
      },
      required: [
        "contractValueInr",
        "originalDurationDays",
        "actualOrForecastDurationDays",
        "hindranceStartDay",
        "hindranceEndDay",
        "attribution",
      ],
    },
  },
  {
    name: "inspect_portfolio_contagion",
    description:
      "Inspect cross-project portfolio ripple contagion, multi-site tampering, liens, and BOQ drift for authorized executive/PMO stakeholders.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "skydive_focus_3d_twin",
    description:
      "Focus and highlight specific structural zones or elements in the 3D BIM Digital Twin (e.g., GRID-C3-GIRDER, CORE-SW-B2, WB-HQ-2026-0608, TC-01, B1-JOINT-A1, L5-INNOVATION-DECK).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        focusId: { type: Type.STRING, description: "Element or zone ID to focus in 3D Digital Twin." },
        openTwinRoute: {
          type: Type.BOOLEAN,
          description: "If true, navigate the workspace to /site/digital-twin?focus=...",
        },
      },
      required: ["focusId"],
    },
  },
  {
    name: "stage_hitl_governance_draft",
    description:
      "Stage a Human-in-the-Loop (HITL) Approval Card for creating an NCR, Permit-to-Work (PTW), or Weighbridge slip. Never writes directly to the ledger without user sign-off.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        kind: {
          type: Type.STRING,
          enum: ["CREATE_NCR", "CREATE_PTW", "CREATE_WEIGHBRIDGE"],
        },
        zoneOrElement: { type: Type.STRING, description: "Zone, grid, or structural element." },
        summary: { type: Type.STRING, description: "Concise engineering reason or permit title." },
        severity: { type: Type.STRING, enum: ["MINOR", "MAJOR", "CRITICAL"] },
        withholdingInr: { type: Type.NUMBER, description: "Withholding amount in INR for NCR." },
        contractorRep: { type: Type.STRING, description: "Contractor or responsible party." },
        ptwCategory: {
          type: Type.STRING,
          enum: ["HEAVY_CRANE_LIFT", "CONFINED_SPACE", "HOT_WORK_WELDING"],
        },
        windThresholdMs: { type: Type.NUMBER, description: "Wind cutoff m/s for PTW (default 15)." },
        material: { type: Type.STRING, description: "Material name for weighbridge slip." },
        vehicleNo: { type: Type.STRING, description: "Vehicle registration for weighbridge slip." },
        grossKg: { type: Type.NUMBER },
        tareKg: { type: Type.NUMBER },
        challanKg: { type: Type.NUMBER },
      },
      required: ["kind", "zoneOrElement", "summary"],
    },
  },
];

function num(v: unknown, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function resolveRoute(query: string) {
  const q = query.trim().toLowerCase();
  return (
    SERVER_ROUTE_CATALOG.find(
      (r) =>
        r.href.toLowerCase() === q ||
        r.label.toLowerCase().includes(q) ||
        r.aliases.some((a) => q.includes(a) || a.includes(q))
    ) || null
  );
}

export async function executeQuadmaxServerTool(
  name: string,
  rawArgs: Record<string, unknown>,
  ctx: QuadmaxToolExecutionContext
): Promise<QuadmaxServerToolOutcome> {
  const started = Date.now();
  const id = `tool_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const policy = TOOL_POLICY[name];

  if (!policy) {
    return {
      trace: {
        id,
        toolName: name,
        label: name,
        minTier: "core",
        status: "ERROR",
        summary: "Unknown QuadMax kernel tool.",
        latencyMs: Date.now() - started,
      },
      responsePayload: { ok: false, error: `Unknown tool: ${name}` },
    };
  }

  const capSpec = QUADMAX_CAPABILITY_CATALOG[policy.capability];
  const minTier = capSpec?.minTier || "core";

  // Server-side Core vs Autopilot entitlement gate (cannot be bypassed by client)
  if (!canUseCapability(ctx.entitlement.tier, policy.capability)) {
    const pitch = getLockedUpgradePrompt(policy.capability);
    return {
      trace: {
        id,
        toolName: name,
        label: policy.label,
        engine: policy.engine,
        minTier,
        status: "LOCKED",
        summary: "Requires QuadMax Autopilot add-on",
        latencyMs: Date.now() - started,
      },
      responsePayload: {
        ok: false,
        code: "AUTOPILOT_REQUIRED",
        requiredTier: "autopilot",
        capability: policy.capability,
        message: pitch,
      },
      upgradeNudge: {
        capability: policy.capability,
        label: capSpec?.label || policy.label,
        pitch,
        toolName: name,
      },
    };
  }

  try {
    if (name === "inspect_live_project_gates") {
      if (ctx.isSandbox) {
        return {
          trace: {
            id,
            toolName: name,
            label: policy.label,
            engine: policy.engine,
            minTier,
            status: "VERIFIED",
            summary: "Sandbox QCT-HQ-01: 2 open NCRs, 1 WB shortage, 1 NDT hold",
            latencyMs: Date.now() - started,
          },
          responsePayload: {
            ok: true,
            mode: "sandbox",
            projectId: "QCT-HQ-01",
            openNcrs: 2,
            openLienInr: 245000,
            weighbridgeShortageKg: -560,
            ndtHold: "Core Shear Wall Grid B-2 (3.28 km/s UPV)",
            craneWindLockoutMs: 15.0,
          },
        };
      }

      const live =
        ctx.cachedLiveContext ??
        (ctx.projectId ? await loadQuadmaxLiveProjectContext(ctx.projectId) : null);

      if (!live) {
        return {
          trace: {
            id,
            toolName: name,
            label: policy.label,
            engine: policy.engine,
            minTier,
            status: "VERIFIED",
            summary: "No live ledger snapshot available yet",
            latencyMs: Date.now() - started,
          },
          responsePayload: {
            ok: true,
            projectId: ctx.projectId || "UNSELECTED",
            status: "NO_LIVE_RECORDS",
            message: "No committed ledger or telemetry records were found for this project yet.",
          },
        };
      }

      return {
        trace: {
          id,
          toolName: name,
          label: policy.label,
          engine: policy.engine,
          minTier,
          status: "VERIFIED",
          summary: `HTTP ${live.writeGateStatus ?? "N/A"} | Defense ${live.defenseScore ?? "N/A"}/100 | ${live.ledgerEntryCount} entries`,
          latencyMs: Date.now() - started,
        },
        responsePayload: {
          ok: true,
          projectId: live.projectId,
          writeGateStatus: live.writeGateStatus,
          writeGateCode: live.writeGateCode,
          defenseScore: live.defenseScore,
          blockingInterlockCodes: live.blockingInterlockCodes,
          ledgerEntryCount: live.ledgerEntryCount,
          chainVerified: live.chainVerified,
        },
      };
    }

    if (name === "navigate_liveview_module") {
      const q = String(rawArgs.moduleQuery || "").trim();
      const match = resolveRoute(q);
      if (!match) {
        return {
          trace: {
            id,
            toolName: name,
            label: policy.label,
            engine: policy.engine,
            minTier,
            status: "ERROR",
            summary: `No LiveView module matched "${q}"`,
            latencyMs: Date.now() - started,
          },
          responsePayload: {
            ok: false,
            error: `No route matched "${q}". Available: ${SERVER_ROUTE_CATALOG.map((r) => r.label).join(", ")}`,
          },
        };
      }
      return {
        trace: {
          id,
          toolName: name,
          label: policy.label,
          engine: policy.engine,
          minTier,
          status: "VERIFIED",
          summary: `Navigated workspace -> ${match.label}`,
          latencyMs: Date.now() - started,
        },
        responsePayload: { ok: true, navigatedTo: match.href, label: match.label },
        uiAction: { kind: "NAVIGATE", href: match.href, label: match.label },
      };
    }

    if (name === "simulate_site_physics") {
      const mode = String(rawArgs.mode || "").toUpperCase();
      if (mode === "WIND_CRANE") {
        const res = computeIs875WindCrane({
          siteLabel: String(rawArgs.label || ctx.projectId || "Active Site"),
          basicWindSpeedMs: num(rawArgs.basicWindSpeedMs, 47),
          siteGustSpeedMs: num(rawArgs.siteGustSpeedMs, 15),
          craneExposedAreaM2:
            rawArgs.craneExposedAreaM2 !== undefined ? num(rawArgs.craneExposedAreaM2, 42) : undefined,
          mastHeightM: rawArgs.mastHeightM !== undefined ? num(rawArgs.mastHeightM, 45) : undefined,
          restoringMomentKnm:
            rawArgs.restoringMomentKnm !== undefined ? num(rawArgs.restoringMomentKnm, 2500) : undefined,
        });
        return {
          trace: {
            id,
            toolName: name,
            label: "IS 875 Wind & Crane Kernel",
            engine: res.engine,
            minTier,
            status: "VERIFIED",
            summary: `${res.siteGustSpeedMs} m/s -> ${res.craneGateStatus}`,
            latencyMs: Date.now() - started,
          },
          responsePayload: { ok: true, result: res },
        };
      }

      if (mode === "CONCRETE_MATURITY") {
        const res = computeAstmC1074Maturity({
          elementRef: String(rawArgs.label || "Structural Pour Element"),
          targetGradeMpa: Math.max(15, num(rawArgs.targetGradeMpa, 40)),
          strippingThresholdPct:
            rawArgs.strippingThresholdPct !== undefined
              ? num(rawArgs.strippingThresholdPct, 70)
              : undefined,
          intervals: [
            {
              tempC: num(rawArgs.avgTempC, 28),
              durationHours: Math.max(1, num(rawArgs.durationHours, 72)),
            },
          ],
        });
        return {
          trace: {
            id,
            toolName: name,
            label: "ASTM C1074 Maturity Kernel",
            engine: res.engine,
            minTier,
            status: "VERIFIED",
            summary: `${res.estimatedStrengthMpa} MPa (${res.strengthRatioPct}%) -> ${res.gateVerdict}`,
            latencyMs: Date.now() - started,
          },
          responsePayload: { ok: true, result: res },
        };
      }

      if (mode === "GEOTECH_SBC") {
        const shapeRaw = String(rawArgs.footingShape || "SQUARE").toUpperCase();
        const footingShape: FootingShape =
          shapeRaw === "STRIP" || shapeRaw === "RECTANGULAR" || shapeRaw === "CIRCULAR"
            ? shapeRaw
            : "SQUARE";
        const res = computeIs6403GeotechSbc({
          footingRef: String(rawArgs.label || "Isolated Footing F1"),
          footingShape,
          widthM: Math.max(0.5, num(rawArgs.widthM, 2.5)),
          lengthM: rawArgs.lengthM !== undefined ? num(rawArgs.lengthM, 3.0) : undefined,
          depthM: Math.max(0.3, num(rawArgs.depthM, 1.8)),
          cohesionKpa: Math.max(0, num(rawArgs.cohesionKpa, 15)),
          frictionAngleDeg: Math.max(0, Math.min(45, num(rawArgs.frictionAngleDeg, 28))),
          unitWeightKnM3: Math.max(10, num(rawArgs.unitWeightKnM3, 18)),
          waterTableDepthM:
            rawArgs.waterTableDepthM !== undefined ? num(rawArgs.waterTableDepthM, 3) : undefined,
          appliedColumnLoadKn:
            rawArgs.appliedColumnLoadKn !== undefined
              ? num(rawArgs.appliedColumnLoadKn, 1200)
              : undefined,
        });
        return {
          trace: {
            id,
            toolName: name,
            label: "IS 6403 Geotech SBC Kernel",
            engine: res.engine,
            minTier,
            status: "VERIFIED",
            summary: `Net Safe ${res.netSafeKpa} kPa -> ${res.gateVerdict}`,
            latencyMs: Date.now() - started,
          },
          responsePayload: { ok: true, result: res },
        };
      }

      return {
        trace: {
          id,
          toolName: name,
          label: policy.label,
          engine: policy.engine,
          minTier,
          status: "ERROR",
          summary: `Unsupported physics mode "${mode}"`,
          latencyMs: Date.now() - started,
        },
        responsePayload: { ok: false, error: `Unsupported mode: ${mode}` },
      };
    }

    if (name === "simulate_clause42_material_variance") {
      const catRaw = String(rawArgs.category || "REBAR_STEEL").toUpperCase();
      const category: Clause42Category =
        catRaw === "CEMENT" ||
        catRaw === "REBAR_STEEL" ||
        catRaw === "STRUCTURAL_STEEL" ||
        catRaw === "BITUMEN"
          ? catRaw
          : "OTHER";

      const res = computeClause42Reconciliation([
        {
          material: String(rawArgs.material || "Fe550D TMT Steel"),
          category,
          unit: String(rawArgs.unit || "MT"),
          theoreticalQty: Math.max(0.001, num(rawArgs.theoreticalQty, 100)),
          actualIssuedQty: Math.max(0, num(rawArgs.actualIssuedQty, 100)),
          issueRateInr: Math.max(0, num(rawArgs.issueRateInr, 62000)),
          permissibleVarPct:
            rawArgs.permissibleVarPct !== undefined
              ? num(rawArgs.permissibleVarPct, 3)
              : undefined,
        },
      ]);
      const item = res.items[0];
      return {
        trace: {
          id,
          toolName: name,
          label: policy.label,
          engine: res.engine,
          minTier,
          status: "VERIFIED",
          summary: `Var ${item?.variancePct ?? 0}% | Recovery Rs.${res.totals.totalCommercialRecoveryInr.toLocaleString("en-IN")} (${res.totals.overallVerdict})`,
          latencyMs: Date.now() - started,
        },
        responsePayload: { ok: true, result: res },
      };
    }

    if (name === "simulate_scl_hindrance_eot") {
      const attrRaw = String(rawArgs.attribution || "EMPLOYER_COMPENSABLE").toUpperCase();
      const attribution: HindranceAttribution =
        attrRaw === "FORCE_MAJEURE_EXCUSABLE" || attrRaw === "CONTRACTOR_CULPABLE"
          ? attrRaw
          : "EMPLOYER_COMPENSABLE";

      const res = computeSclHindranceEot({
        contractValueInr: Math.max(100000, num(rawArgs.contractValueInr, 100000000)),
        originalDurationDays: Math.max(1, Math.round(num(rawArgs.originalDurationDays, 365))),
        actualOrForecastDurationDays: Math.max(
          1,
          Math.round(num(rawArgs.actualOrForecastDurationDays, 400))
        ),
        prolongationCostPerDayInr:
          rawArgs.prolongationCostPerDayInr !== undefined
            ? num(rawArgs.prolongationCostPerDayInr, 0)
            : undefined,
        hindrances: [
          {
            id: "HND-SIM-01",
            title: String(rawArgs.hindranceTitle || "Simulated Site Hindrance"),
            startDay: Math.max(1, Math.round(num(rawArgs.hindranceStartDay, 100))),
            endDay: Math.max(1, Math.round(num(rawArgs.hindranceEndDay, 120))),
            attribution,
            onCriticalPath: rawArgs.onCriticalPath !== false,
          },
        ],
      });

      return {
        trace: {
          id,
          toolName: name,
          label: policy.label,
          engine: res.engine,
          minTier,
          status: "VERIFIED",
          summary: `Justified EOT ${res.justifiedEotDays}d | Slippage ${res.totalSlippageDays}d`,
          latencyMs: Date.now() - started,
        },
        responsePayload: { ok: true, result: res },
      };
    }

    if (name === "inspect_portfolio_contagion") {
      // Strict RBAC guard: contractors must never access owner portfolio rollups
      if (ctx.entitlement.persona.id === "contractor") {
        return {
          trace: {
            id,
            toolName: name,
            label: policy.label,
            engine: policy.engine,
            minTier,
            status: "BLOCKED_RBAC",
            summary: "Blocked by Contractor RBAC isolation",
            latencyMs: Date.now() - started,
          },
          responsePayload: {
            ok: false,
            code: "RBAC_FORBIDDEN",
            error: "Multi-project portfolio contagion rollups are restricted to authorized owner/executive roles.",
          },
        };
      }

      if (ctx.isSandbox) {
        return {
          trace: {
            id,
            toolName: name,
            label: policy.label,
            engine: policy.engine,
            minTier,
            status: "VERIFIED",
            summary: "Sandbox portfolio active (QCT-HQ-01 primary reference)",
            latencyMs: Date.now() - started,
          },
          responsePayload: {
            ok: true,
            mode: "sandbox",
            activeProjects: 1,
            primaryProject: "QCT-HQ-01",
            crossProjectContagionCount: 0,
          },
        };
      }

      const rollup = await loadLivePortfolioRipple({
        userId: ctx.userId || null,
        email: ctx.email || null,
        fallbackProjectId: ctx.projectId || null,
      });

      const r = rollup as unknown as {
        projects?: Array<Record<string, unknown>>;
        ripples?: Array<Record<string, unknown>>;
        dbQueryLatencyMs?: number;
      };
      const projCount = Array.isArray(r.projects) ? r.projects.length : 0;
      const rippleCount = Array.isArray(r.ripples) ? r.ripples.length : 0;

      return {
        trace: {
          id,
          toolName: name,
          label: policy.label,
          engine: policy.engine,
          minTier,
          status: "VERIFIED",
          summary: `${projCount} projects | ${rippleCount} cross-site ripples`,
          latencyMs: Date.now() - started,
        },
        responsePayload: {
          ok: true,
          projectCount: projCount,
          rippleCount,
          ripples: (r.ripples || []).slice(0, 5),
        },
      };
    }

    if (name === "skydive_focus_3d_twin") {
      const focusId = String(rawArgs.focusId || "").trim().slice(0, 64);
      const openTwinRoute = Boolean(rawArgs.openTwinRoute);
      if (!focusId) {
        return {
          trace: {
            id,
            toolName: name,
            label: policy.label,
            engine: policy.engine,
            minTier,
            status: "ERROR",
            summary: "Missing focusId",
            latencyMs: Date.now() - started,
          },
          responsePayload: { ok: false, error: "focusId is required." },
        };
      }
      return {
        trace: {
          id,
          toolName: name,
          label: policy.label,
          engine: policy.engine,
          minTier,
          status: "VERIFIED",
          summary: `Focused 3D element ${focusId}`,
          latencyMs: Date.now() - started,
        },
        responsePayload: { ok: true, focusId, navigated: openTwinRoute },
        uiAction: {
          kind: "FOCUS_3D_TWIN",
          focusIds: [focusId],
          href: openTwinRoute
            ? `/site/digital-twin?focus=${encodeURIComponent(focusId)}`
            : undefined,
          label: `Inspect ${focusId} in 3D Twin`,
        },
      };
    }

    if (name === "stage_hitl_governance_draft") {
      const kind = String(rawArgs.kind || "CREATE_NCR").toUpperCase();
      const zoneOrElement = String(rawArgs.zoneOrElement || "Active Site Zone").slice(0, 120);
      const summary = String(rawArgs.summary || "Field governance action staged by QuadMax").slice(0, 240);
      const stamp = String(Date.now()).slice(-4);
      let hitlDraft: QuadmaxServerHitlDraft;

      if (kind === "CREATE_PTW") {
        const catRaw = String(rawArgs.ptwCategory || "HEAVY_CRANE_LIFT").toUpperCase();
        const category =
          catRaw === "CONFINED_SPACE" || catRaw === "HOT_WORK_WELDING"
            ? catRaw
            : "HEAVY_CRANE_LIFT";
        hitlDraft = {
          kind: "CREATE_PTW",
          permitNumber: `PTW-QM-${stamp}`,
          title: summary,
          category,
          locationZone: zoneOrElement,
          contractor: String(rawArgs.contractorRep || "Site Contractor"),
          supervisor: "HSE Engineer",
          windThresholdMs: Math.max(5, Math.min(30, num(rawArgs.windThresholdMs, 15))),
          targetRoute: "/safety/ptw",
        };
      } else if (kind === "CREATE_WEIGHBRIDGE") {
        hitlDraft = {
          kind: "CREATE_WEIGHBRIDGE",
          ticketNo: `WB-QM-${stamp}`,
          vehicleNo: String(rawArgs.vehicleNo || "UP-32-PENDING"),
          material: String(rawArgs.material || "Fe550D TMT Steel"),
          supplier: String(rawArgs.contractorRep || "Approved Supplier"),
          challanNo: `CH-QM-${stamp}`,
          targetZone: zoneOrElement,
          grossKg: Math.max(0, num(rawArgs.grossKg, 28000)),
          tareKg: Math.max(0, num(rawArgs.tareKg, 9000)),
          challanKg: Math.max(0, num(rawArgs.challanKg, 19500)),
          targetRoute: "/site/gate-inward",
        };
      } else {
        const sevRaw = String(rawArgs.severity || "MAJOR").toUpperCase();
        const severity =
          sevRaw === "MINOR" || sevRaw === "CRITICAL" ? sevRaw : "MAJOR";
        hitlDraft = {
          kind: "CREATE_NCR",
          ncrNo: `NCR-QM-${stamp}`,
          zoneOrElement,
          severity,
          withholdingInr: Math.max(0, Math.round(num(rawArgs.withholdingInr, 50000))),
          summary,
          contractorRep: String(rawArgs.contractorRep || "Site Contractor"),
          targetRoute: "/quality/ncr",
        };
      }

      return {
        trace: {
          id,
          toolName: name,
          label: policy.label,
          engine: policy.engine,
          minTier,
          status: "VERIFIED",
          summary: `Staged ${hitlDraft.kind} for SHA-256 sign-off`,
          latencyMs: Date.now() - started,
        },
        responsePayload: {
          ok: true,
          stagedForHumanApproval: true,
          draft: hitlDraft,
        },
        hitlDraft,
      };
    }

    return {
      trace: {
        id,
        toolName: name,
        label: policy.label,
        engine: policy.engine,
        minTier,
        status: "ERROR",
        summary: "Unhandled tool execution path.",
        latencyMs: Date.now() - started,
      },
      responsePayload: { ok: false, error: "Unhandled tool path." },
    };
  } catch (err) {
    return {
      trace: {
        id,
        toolName: name,
        label: policy.label,
        engine: policy.engine,
        minTier,
        status: "ERROR",
        summary: err instanceof Error ? err.message.slice(0, 100) : "Kernel execution error",
        latencyMs: Date.now() - started,
      },
      responsePayload: {
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : "Tool execution failed.",
      },
    };
  }
}
