import { checkRateLimit, extractClientIp, rateLimitExceededResponse } from "@/lib/server/securityGuard";
import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import { getGovernorState } from "@/lib/repositories/governorRepo";
import { buildSiteOntologyGraph, simulateScenarioFork, traceBlastRadius } from "@/lib/domain/ontologyEngine";
import { fetchLiveSiteWeather } from "@/lib/mcp/outboundConnectors";
import { getAndVerifyProjectChain } from "@/lib/repositories/eventLedgerRepo";
import { evaluateFiveWayTriangulation, type TriangulationInput } from "@/lib/domain/triangulationEngine";
import type { MolecularInput } from "@/lib/engines/molecularGovernor";
import {
  parseConcreteGradeMpa,
  validateIs456CoreTest,
} from "@/lib/grounding/is456Validator";
import { CubeStatisticalAcceptanceEngine } from "@/lib/agents/sub-agents/aegis/cube-statistics";
import { findBimZone } from "@/lib/grounding/bimZoneRegistry";
import {
  computeDeterministicCpmAndEvm,
  parsePrimaveraXer,
  parseScheduleCsv,
  type RawScheduleTask,
} from "@/lib/v2/deterministicCpmEngine";
import { runIfcIdsAudit } from "@/lib/v2/ifcIdsEngine";
import { buildBcf3Package, type BcfTopicInput } from "@/lib/v2/bcf3Engine";
import { computeIs2502Bbs, parseBbsCsv, type RawBbsItem } from "@/lib/v2/is2502BbsEngine";
import { computeCpwdEscalation, computeIs1200MbAndRaBill, type Clause10CaItemInput, type Clause10CcInput, type RaBillCascadeInput } from "@/lib/v2/cpwdBillingEngine";
import { computeClause42Reconciliation, computeSclHindranceEot, type Clause42ItemInput, type EotCalculationInput } from "@/lib/v2/clause42EotEngine";
import { loadProjectLedgerSnapshot, MAX_OFFLINE_SURVIVAL_HOURS, type FieldOfflineCapturePayload } from "@/lib/v2/projectLedger";
import { computeDirectS3MultipartPlan } from "@/lib/v2/autodeskAps";
import { parseVernacularFieldUpdate } from "@/lib/v2/vernacularFieldParser";
import { evaluateCommercialDefenseGate } from "@/lib/v2/dossierBundleEngine";
import { computeAstmC1074Maturity, computeIs6403GeotechSbc, computeIs875WindCrane, type ConcreteMaturityInput, type GeotechSbcInput, type WindCraneInput } from "@/lib/v2/sitePhysicsEngine";
import {
  getApsAccessToken,
  getApsConfig,
  getApsManifest,
  getApsMetadataAndProperties,
} from "@/lib/v2/autodeskAps";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MCP_PROTOCOL_VERSION = "2025-03-26";
const SERVER_INFO = {
  name: "quadillar-liveview-mcp",
  version: "4.7.0",
  title: "Quadillar LiveView Construction Operating Kernel MCP",
};

const ALLOWED_MCP_ORIGINS = new Set(
  [
    "https://quadillar-live-view.vercel.app",
    "https://liveview.quadillarcontech.me",
    "https://quadillarcontech.me",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, ""),
  ].filter(Boolean) as string[]
);

const TENANT_SCOPED_MCP_TOOLS = new Set([
  "get_project_escrow_status",
  "get_live_governor_state",
  "trace_causal_blast_radius",
  "simulate_governor_shock",
  "verify_audit_hash_chain",
  "run_triangulation_audit",
  "verify_section_65b_hash",
  "audit_project_ledger_kpis",
  "audit_offline_sync_resilience",
  "evaluate_commercial_defense_gate",
]);

function buildMcpCorsHeaders(req?: NextRequest | Request): Record<string, string> {
  const origin = req?.headers.get("origin")?.trim() || "";
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, Mcp-Session-Id",
    Vary: "Origin",
  };
  if (origin && ALLOWED_MCP_ORIGINS.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Credentials"] = "true";
  }
  return headers;
}

function verifyMcpBearerToken(req: NextRequest): boolean {
  const secret = (process.env.MCP_API_SECRET || process.env.ADMIN_API_SECRET || process.env.ADMIN_SEED_TOKEN || "").trim();
  if (!secret) return false;
  const auth = req.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return false;
  const a = Buffer.from(token, "utf8");
  const b = Buffer.from(secret, "utf8");
  if (a.length !== b.length) {
    crypto.timingSafeEqual(a, a);
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

const MCP_TOOLS = [
  {
    name: "get_project_escrow_status",
    description:
      "Query live Supabase commercial escrow gate status, active NCR holds, withholding lien (INR), and concrete grade rules for a tenant project.",
    inputSchema: {
      type: "object",
      properties: {
        project_id: {
          type: "string",
          description: "Registered LiveView project identifier.",
        },
      },
      required: ["project_id"],
    },
  },
  {
    name: "validate_is456_core_test",
    description:
      "Validate extracted concrete core readings against IS 456:2000 Clause 17.4.3 and IS 516 (Part 4) equivalent cube strength conversion (mean >= 0.85 fck, min >= 0.75 fck).",
    inputSchema: {
      type: "object",
      properties: {
        concrete_grade: {
          type: "string",
          description: "Characteristic concrete grade (e.g., M25, M30, M40, M50).",
        },
        core_readings_mpa: {
          type: "array",
          items: { type: "number" },
          description: "Minimum 3 extracted concrete core strength readings in MPa.",
        },
        input_mode: {
          type: "string",
          enum: ["EQUIVALENT_CUBE", "RAW_CORE"],
          description: "Whether readings are already equivalent cube strengths or raw core crushing strengths.",
        },
        ld_ratio: {
          type: "number",
          description: "Core length-to-diameter ratio L/D (1.0 to 2.0) when input_mode is RAW_CORE.",
        },
        core_diameter_mm: {
          type: "number",
          description: "Core diameter in mm (e.g., 75 or 100) when input_mode is RAW_CORE.",
        },
      },
      required: ["concrete_grade", "core_readings_mpa"],
    },
  },
  {
    name: "evaluate_is456_cube_batch",
    description:
      "Evaluate 150x150mm concrete cube test specimens against IS 456:2000 Clause 15.4 (+/-15% individual spread validity) and Amendment 4 Table 11 statistical acceptance criteria.",
    inputSchema: {
      type: "object",
      properties: {
        concrete_grade: {
          type: "string",
          description: "Target concrete grade (e.g., M25, M40, M50).",
        },
        failure_loads_kn: {
          type: "array",
          items: { type: "number" },
          description: "Minimum 3 cube failure loads in kN (150x150mm = 22,500 mm2 cross-section).",
        },
      },
      required: ["concrete_grade", "failure_loads_kn"],
    },
  },
  {
    name: "verify_section_65b_hash",
    description:
      "Verify a SHA-256 Merkle/record hash against Quadillar LiveView's trigger-locked Postgres BSA Section 63 statutory audit ledger.",
    inputSchema: {
      type: "object",
      properties: {
        hash_prefix: {
          type: "string",
          description: "Full 64-character SHA-256 hash or prefix (minimum 8 hex characters).",
        },
      },
      required: ["hash_prefix"],
    },
  },
  {
    name: "get_bim_zone_spec",
    description:
      "Look up LOD-400 BIM spatial zone coordinates, structural member metadata, concrete grade, and linked NCR reference.",
    inputSchema: {
      type: "object",
      properties: {
        bim_zone_id: {
          type: "string",
          description: "Registered BIM spatial zone identifier.",
        },
      },
      required: ["bim_zone_id"],
    },
  },
  {
    name: "get_live_governor_state",
    description:
      "Read the authoritative live Molecular Governor state from Supabase, including HTTP 200/422 gate status, active IS 456/IS 875/CPWD Clause 42 violations, frozen INR, net certified RTGS, and BSA Section 63 SHA-256 hash.",
    inputSchema: {
      type: "object",
      properties: {
        project_id: {
          type: "string",
          description: "Registered LiveView project identifier.",
        },
      },
      required: ["project_id"],
    },
  },
  {
    name: "trace_causal_blast_radius",
    description:
      "Build the live Site Ontology Graph (Project -> Zone -> Sensor -> Rules -> Permits -> Escrow -> BSA Ledger) and trace downstream blocked permits, rupee exposure, and structured Kinetic Action Proposals.",
    inputSchema: {
      type: "object",
      properties: {
        project_id: {
          type: "string",
          description: "Registered LiveView project identifier.",
        },
        focus_node_id: {
          type: "string",
          description: "Optional node ID to trace from (defaults to active ASSET:<zoneId>).",
        },
      },
      required: ["project_id"],
    },
  },
  {
    name: "simulate_governor_shock",
    description:
      "Fork live Molecular Governor state in memory (zero DB mutation) to simulate compound site shocks (e.g., wind gust, concrete core failure, LiDAR deviation) and return exact rupee, permit, and violation deltas.",
    inputSchema: {
      type: "object",
      properties: {
        project_id: { type: "string", description: "Registered LiveView project identifier." },
        scenario_name: { type: "string", description: "Label for this what-if fork." },
        wind_speed_ms: { type: "number", description: "Simulated wind speed in m/s (IS 875 crane lockout >= 15 m/s)." },
        overrides: {
          type: "object",
          description: "Optional partial MolecularInput field overrides.",
        },
      },
      required: ["project_id"],
    },
  },
  {
    name: "get_live_site_weather",
    description:
      "Fetch live hyperlocal GPS weather telemetry (wind speed, gusts, temperature, rain) via Open-Meteo and evaluate live IS 875 crane lockout and hot-weather curing interlocks.",
    inputSchema: {
      type: "object",
      properties: {
        latitude: { type: "number", description: "Site latitude in decimal degrees." },
        longitude: { type: "number", description: "Site longitude in decimal degrees." },
        location_label: { type: "string", description: "Site name or city label." },
        project_id: { type: "string", description: "Optional project ID for live governor shock preview." },
      },
      required: ["latitude", "longitude"],
    },
  },
  {
    name: "verify_audit_hash_chain",
    description:
      "Cryptographically re-hash and verify the append-only BSA Section 63 governor_events chain from genesis to head, detecting any byte-level tampering or deleted sequence numbers.",
    inputSchema: {
      type: "object",
      properties: {
        project_id: { type: "string", description: "Registered LiveView project identifier." },
        simulate_tamper: { type: "boolean", description: "If true, runs a read-only ₹1 tamper simulation in memory to demonstrate detection." },
      },
      required: ["project_id"],
    },
  },
  {
    name: "run_triangulation_audit",
    description:
      "Run the 5-way Cross-Signal Triangulation Lie Detector (Paper Challan vs. Gate Weighbridge ANPR vs. Batching PLC vs. Revit BIM Quantity vs. In-Situ Curing Maturity) against explicit live site telemetry.",
    inputSchema: {
      type: "object",
      properties: {
        input: {
          type: "object",
          description: "Explicit TriangulationInput object with challan, weighbridge, batching PLC, BIM quantity, and curing maturity readings.",
        },
      },
      required: ["input"],
    },
  },
  {
    name: "analyze_primavera_xer_cpm",
    description:
      "Run deterministic IS 15883 / Primavera P6 forward & backward pass CPM (ES, EF, LS, LF, Total Float, Free Float, Critical Path), DCMA-14 schedule health audit, and ISO 21508 EVM S-Curve from raw .xer text, CSV, or structured JSON tasks.",
    inputSchema: {
      type: "object",
      properties: {
        xer_text: { type: "string", description: "Raw Primavera P6 .xer file content." },
        csv_text: { type: "string", description: "CSV schedule with columns id, name, duration_days, predecessors, budget_inr, actual_cost_inr, percent_complete." },
        tasks: { type: "array", description: "Structured RawScheduleTask[] array." },
        data_date_day: { type: "number", description: "Optional status/data date in working days for PV calculation." },
      },
    },
  },
  {
    name: "compute_iso21508_evm",
    description:
      "Compute deterministic ISO 21508 Earned Value Management KPIs (BAC, PV, EV, AC, CV, SV, CPI, SPI, EAC, ETC, VAC, TCPI) and cumulative S-Curve series from a Primavera P6 .xer, CSV, or task array.",
    inputSchema: {
      type: "object",
      properties: {
        xer_text: { type: "string", description: "Raw Primavera P6 .xer file content." },
        csv_text: { type: "string", description: "CSV cost-loaded schedule text." },
        tasks: { type: "array", description: "Structured RawScheduleTask[] array." },
        data_date_day: { type: "number", description: "Optional status/data date in working days." },
      },
    },
  },
  {
    name: "audit_dcma14_schedule",
    description:
      "Run deterministic DCMA-14 schedule integrity diagnostics (missing predecessors/successors %, >44d tasks, negative float, high float, circular logic detection, and A-D health grade) on a Primavera P6 .xer, CSV, or JSON task network.",
    inputSchema: {
      type: "object",
      properties: {
        xer_text: { type: "string", description: "Raw Primavera P6 .xer file content." },
        csv_text: { type: "string", description: "CSV schedule text." },
        tasks: { type: "array", description: "Structured RawScheduleTask[] array." },
      },
    },
  },
  {
    name: "query_autodesk_aps_model",
    description:
      "Check live Autodesk Platform Services (APS) OAuth2 connectivity, inspect Model Derivative SVF2 translation manifest status, or extract deterministic BIM object properties for an uploaded .rvt/.dwg/.ifc URN.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["STATUS", "MANIFEST", "PROPERTIES"],
          description: "STATUS verifies live APS OAuth2; MANIFEST checks SVF2 job progress; PROPERTIES returns BIM object metadata.",
        },
        urn: {
          type: "string",
          description: "Base64-URL encoded Autodesk APS Model URN (required for MANIFEST and PROPERTIES).",
        },
        verify_oauth: {
          type: "boolean",
          description: "When action is STATUS, performs a live OAuth2 v2 token handshake with developer.api.autodesk.com.",
        },
      },
      required: ["action"],
    },
  },
  {
    name: "audit_ifc_ids_compliance",
    description:
      "Run deterministic ISO-10303-21 IFC parsing, GFC revision GlobalId diffing, and buildingSMART IDS 1.0 compliance checks (GlobalId uniqueness, ISO 19650 naming, IS 456 RCC concrete grade, Pset_WallCommon fire/load-bearing) returning GFC_READY or IDS_HOLD with a BSA-63 SHA-256 audit hash.",
    inputSchema: {
      type: "object",
      properties: {
        ifc_text: { type: "string", description: "Raw ISO-10303-21 .ifc file content." },
        prev_ifc_text: { type: "string", description: "Optional previous revision .ifc text for GlobalId diffing." },
      },
      required: ["ifc_text"],
    },
  },
  {
    name: "generate_bcf3_issue_package",
    description:
      "Generate a buildingSMART BCF 3.0 (.bcf ZIP archive) with markup.bcf, viewpoint.bcfv, IFC GlobalId component selections, red NCR highlight coloring, and BSA-63 SHA-256 digest for direct import into Revit, Navisworks, Solibri, or BIMcollab.",
    inputSchema: {
      type: "object",
      properties: {
        project_id: { type: "string", description: "Registered project identifier." },
        topics: {
          type: "array",
          description: "Array of BCF topics with title, description, priority, and ifcGlobalIds[].",
        },
      },
      required: ["project_id", "topics"],
    },
  },
  {
    name: "compute_is2502_rebar_bbs",
    description:
      "Compute a deterministic IS 2502:1963 / IS 456 / IS 13920 Bar Bending Schedule (exact cut lengths, bend deductions, 135-deg seismic stirrup hooks, 12m stock 50d lap splices, d^2/162.2 unit weight, diameter-wise tonnage, and BSA-63 SHA-256 hash).",
    inputSchema: {
      type: "object",
      properties: {
        items: { type: "array", description: "Array of RawBbsItem objects (barMark, memberRef, shapeCode, diaMm, count, dimAMm, dimBMm, dimCMm, coverMm)." },
        csv_text: { type: "string", description: "Optional CSV text with BBS bar rows." },
        wastage_pct: { type: "number", description: "Rolling/cutting wastage percentage (default 3%)." },
        rate_per_mt_inr: { type: "number", description: "Optional steel procurement rate in INR per Metric Tonne." },
      },
    },
  },
  {
    name: "compute_cpwd_escalation_10ca_10cc",
    description:
      "Compute deterministic CPWD GCC Clause 10CA (WPI-indexed Cement/Steel/Bitumen escalation) and Clause 10CC (0.85-weighted Material, Labour & POL escalation) with a BSA-63 SHA-256 certificate digest.",
    inputSchema: {
      type: "object",
      properties: {
        clause10CaItems: {
          type: "array",
          description: "Array of Clause 10CA material items (material, unit, quantity, baseRateInr, baseIndex, currentIndex).",
        },
        clause10Cc: {
          type: "object",
          description: "Optional Clause 10CC input (workValueInr, effectiveFactor, materialPct/BaseIndex/CurrentIndex, labourPct/BaseIndex/CurrentIndex, polPct/BaseIndex/CurrentIndex).",
        },
      },
    },
  },
  {
    name: "compute_is1200_mb_ra_bill",
    description:
      "Compute deterministic IS 1200 Measurement Book (e-MB) quantities and Indian EPC Running Account (RA) Bill commercial cascade (GST, 5% security retention, Sec 194C TDS, GST TDS, 1% BOCW labour cess, mobilization advance recovery, and NCR escrow withholding liens).",
    inputSchema: {
      type: "object",
      properties: {
        raBillNumber: { type: "string", description: "RA Bill identifier (e.g., RA-BILL-04)." },
        mbEntries: { type: "array", description: "Array of IS 1200 MB entries (boqCode, description, unit, nos, lengthM, breadthM, depthM, deductionQty, previousBilledQty, rateInr)." },
        escalationAddedInr: { type: "number", description: "Optional CPWD 10CA/10CC escalation amount to add." },
        gstPct: { type: "number", description: "GST percentage (default 18)." },
        retentionPct: { type: "number", description: "Security retention percentage (default 5)." },
        tdsPct: { type: "number", description: "Income Tax TDS Sec 194C percentage (default 2)." },
        gstTdsPct: { type: "number", description: "GST TDS Sec 51 percentage (default 0)." },
        labourCessPct: { type: "number", description: "BOCW Labour Cess percentage (default 1)." },
        mobilizationRecoveryInr: { type: "number", description: "Mobilization advance recovery in INR." },
        ncrHoldInr: { type: "number", description: "Active NCR escrow withholding lien in INR." },
      },
      required: ["mbEntries"],
    },
  },
  {
    name: "audit_cpwd_clause42_reconciliation",
    description:
      "Run deterministic CPWD GCC Clause 42 material reconciliation (theoretical vs. actual issued Cement ±3%, Rebar/Structural Steel ±2%, Bitumen ±2.5%) calculating 2x excess penal recovery, short-consumption IS 456 quality holds, and BSA-63 SHA-256 certificate digest.",
    inputSchema: {
      type: "object",
      properties: {
        items: {
          type: "array",
          description: "Array of Clause42ItemInput objects (material, category, unit, theoreticalQty, actualIssuedQty, issueRateInr, permissibleVarPct, penalMultiplier).",
        },
      },
      required: ["items"],
    },
  },
  {
    name: "compute_scl_hindrance_eot",
    description:
      "Run deterministic Society of Construction Law (SCL 2nd Ed.) & CPWD Clause 2/5 Hindrance Register analysis with day-by-day critical-path concurrency resolution, justified Extension of Time (EOT), prolongation cost claim, and capped Liquidated Damages exposure.",
    inputSchema: {
      type: "object",
      properties: {
        contractValueInr: { type: "number", description: "Total contract value in INR." },
        originalDurationDays: { type: "number", description: "Original contract duration in calendar days." },
        actualOrForecastDurationDays: { type: "number", description: "Actual or forecast completion duration in days." },
        ldRatePerDayPct: { type: "number", description: "Liquidated damages rate per day (% of contract value, default 0.05)." },
        maxLdPct: { type: "number", description: "Maximum LD cap (% of contract value, default 10)." },
        prolongationCostPerDayInr: { type: "number", description: "Daily prolongation overhead rate for pure employer-compensable days." },
        hindrances: { type: "array", description: "Array of HindranceEventInput objects (id, title, startDay, endDay, attribution, onCriticalPath, weightageFactor)." },
      },
      required: ["contractValueInr", "originalDurationDays", "actualOrForecastDurationDays", "hindrances"],
    },
  },
  {
    name: "compute_astm_c1074_maturity",
    description:
      "Compute ASTM C1074 Nurse-Saul concrete maturity index (C*hr), Carino-Tank early-age compressive strength, peak core thermal crack risk (>=70 C), and IS 456 Cl. 11.3 formwork deshuttering verdict.",
    inputSchema: {
      type: "object",
      properties: {
        elementRef: { type: "string", description: "Structural pour element reference." },
        targetGradeMpa: { type: "number", description: "Characteristic 28-day grade fck in MPa (e.g., 30, 40, 50)." },
        datumTempC: { type: "number", description: "Nurse-Saul datum temperature in C (default 0)." },
        strippingThresholdPct: { type: "number", description: "Required % of fck for safe deshuttering (default 70)." },
        intervals: { type: "array", description: "Array of { tempC, durationHours } temperature logger readings." },
      },
      required: ["targetGradeMpa", "intervals"],
    },
  },
  {
    name: "compute_is6403_geotech_sbc",
    description:
      "Compute IS 6403:1981 shallow foundation Net Ultimate, Net Safe, and Gross Safe Bearing Capacity (SBC) with Nc/Nq/Ngamma, shape, depth, and water-table corrections plus applied column load safety check.",
    inputSchema: {
      type: "object",
      properties: {
        footingRef: { type: "string", description: "Footing ID." },
        footingShape: { type: "string", enum: ["STRIP", "RECTANGULAR", "SQUARE", "CIRCULAR"] },
        widthM: { type: "number", description: "Footing width B or circular diameter in meters." },
        lengthM: { type: "number", description: "Footing length L in meters (for RECTANGULAR)." },
        depthM: { type: "number", description: "Foundation embedment depth Df in meters." },
        cohesionKpa: { type: "number", description: "Soil cohesion c in kPa." },
        frictionAngleDeg: { type: "number", description: "Internal friction angle phi in degrees (0-45)." },
        unitWeightKnM3: { type: "number", description: "Soil unit weight gamma in kN/m3." },
        waterTableDepthM: { type: "number", description: "Groundwater table depth Dw from ground level in meters." },
        factorOfSafety: { type: "number", description: "Bearing capacity Factor of Safety (default 2.5)." },
        appliedColumnLoadKn: { type: "number", description: "Optional column service load P in kN." },
      },
      required: ["footingShape", "widthM", "depthM", "cohesionKpa", "frictionAngleDeg", "unitWeightKnM3"],
    },
  },
  {
    name: "compute_is875_wind_crane",
    description:
      "Compute IS 875 (Part 3):2015 design wind speed Vz, design pressure pz/pd, tower-crane overturning safety factor, and automated 15 m/s IS 875 crane lockout gate verdict.",
    inputSchema: {
      type: "object",
      properties: {
        siteLabel: { type: "string", description: "Site name." },
        basicWindSpeedMs: { type: "number", description: "IS 875 zone basic wind speed Vb in m/s." },
        k1: { type: "number" },
        k2: { type: "number" },
        k3: { type: "number" },
        k4: { type: "number" },
        kd: { type: "number" },
        ka: { type: "number" },
        kc: { type: "number" },
        siteGustSpeedMs: { type: "number", description: "Live/forecast 3-second site gust speed in m/s." },
        craneExposedAreaM2: { type: "number" },
        forceCoefficientCf: { type: "number" },
        mastHeightM: { type: "number" },
        restoringMomentKnm: { type: "number" },
      },
      required: ["basicWindSpeedMs", "siteGustSpeedMs"],
    },
  },
  {
    name: "audit_project_ledger_kpis",
    description:
      "Audit a project's persisted Supabase commercial ledger: verifies the full SHA-256 parent-child hash chain, lists active Clause 42 & NCR escrow withholding liens, reports locked cumulative BOQ quantities (0.00% billing drift), and returns Comparative KPI telemetry.",
    inputSchema: {
      type: "object",
      properties: {
        project_id: { type: "string", description: "Registered project identifier (required)." },
      },
      required: ["project_id"],
    },
  },
  {
    name: "plan_direct_s3_bim_upload",
    description:
      "Compute an Autodesk APS Direct-to-S3 signed multipart upload plan for large Revit (.rvt), AutoCAD (.dwg), IFC, or Navisworks models up to 2,048 MB — returning optimal chunk size (5-10 MiB), total S3 parts, and 25-URL signing batch count that bypasses Vercel serverless payload caps.",
    inputSchema: {
      type: "object",
      properties: {
        file_name: { type: "string", description: "BIM file name including extension (e.g., Tower-A-Master.rvt)." },
        file_size_bytes: { type: "number", description: "Exact file size in bytes (up to 2,147,483,648 bytes / 2 GB)." },
      },
      required: ["file_name", "file_size_bytes"],
    },
  },
  {
    name: "audit_offline_sync_resilience",
    description:
      "Audit KPI-5 offline field PWA sync resilience for a project: reports synced offline captures, maximum verified offline outage survival duration (hours), active offline-logged NCR escrow liens, and canonical SHA-256 ledger integrity.",
    inputSchema: {
      type: "object",
      properties: {
        project_id: { type: "string", description: "Registered project identifier (required)." },
      },
      required: ["project_id"],
    },
  },
  {
    name: "parse_vernacular_field_update",
    description:
      "Deterministically parse a Hindi, Hinglish, or English WhatsApp/voice field update into a structured NCR defect, IS 1200 measurement, HSE observation, or shift DPR — extracting zone, Indian Standard code ref, crew count, measured quantity, and automatic RA Bill withholding lien in under 5ms.",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "Raw Hindi, Hinglish, or English site message (required)." },
        default_zone: { type: "string", description: "Optional fallback zone/grid if not stated in message." },
      },
      required: ["text"],
    },
  },
  {
    name: "evaluate_commercial_defense_gate",
    description:
      "Run Quadillar LiveView's 5-vector Commercial Defense Gate on a project's persisted Supabase ledger (Chain Integrity, Active Lien Exposure, Billing Drift Guard, Offline Resilience, Statutory Export Readiness) and return defenseScore (0-100) plus RTGS releaseDecision.",
    inputSchema: {
      type: "object",
      properties: {
        project_id: { type: "string", description: "Registered project identifier (required)." },
      },
      required: ["project_id"],
    },
  },
];

const getServerSupabase = getSupabaseAdmin;

function parseScheduleFromArgs(args: Record<string, any>): {
  tasks: RawScheduleTask[];
  sourceFormat: "XER" | "CSV" | "JSON";
  dataDateDay?: number;
} {
  let tasks: RawScheduleTask[] = [];
  let sourceFormat: "XER" | "CSV" | "JSON" = "JSON";

  if (typeof args.xer_text === "string" && args.xer_text.trim()) {
    sourceFormat = "XER";
    tasks = parsePrimaveraXer(args.xer_text);
  } else if (typeof args.csv_text === "string" && args.csv_text.trim()) {
    sourceFormat = "CSV";
    tasks = parseScheduleCsv(args.csv_text);
  } else if (Array.isArray(args.tasks)) {
    sourceFormat = "JSON";
    tasks = args.tasks as RawScheduleTask[];
  }

  const dataDateDay =
    typeof args.data_date_day === "number" && Number.isFinite(args.data_date_day)
      ? args.data_date_day
      : undefined;

  return { tasks, sourceFormat, dataDateDay };
}

async function executeTool(name: string, args: Record<string, any>) {
  switch (name) {
    case "get_project_escrow_status": {
      const projectId = String(args.project_id || "").trim();
      if (!projectId) {
        return { error: "project_id is required (zero hardcoded fallback projects)." };
      }
      const supabase = getServerSupabase();
      if (!supabase) {
        return { error: "Supabase client unavailable in environment." };
      }
      const { data, error } = await supabase
        .from("ncr_escrow_gates")
        .select("*")
        .eq("project_id", projectId)
        .order("updated_at", { ascending: false })
        .limit(5);

      if (error) {
        return { project_id: projectId, error: error.message };
      }
      return {
        project_id: projectId,
        active_gates_count: (data || []).length,
        total_withholding_lien_inr: (data || []).reduce(
          (sum, g) => sum + (g.gate_status === "LOCKED" ? Number(g.withholding_lien_inr || 0) : 0),
          0
        ),
        gates: data || [],
      };
    }

    case "validate_is456_core_test": {
      const gradeMpa = parseConcreteGradeMpa(args.concrete_grade ?? 50);
      const readings = Array.isArray(args.core_readings_mpa)
        ? args.core_readings_mpa.map((n: unknown) => Number(n))
        : [];
      return validateIs456CoreTest(readings, gradeMpa, {
        inputMode: args.input_mode === "RAW_CORE" ? "RAW_CORE" : "EQUIVALENT_CUBE",
        lengthToDiameterRatio: Number(args.ld_ratio ?? 2.0),
        coreDiameterMm: Number(args.core_diameter_mm ?? 75),
      });
    }

    case "evaluate_is456_cube_batch": {
      const gradeMpa = parseConcreteGradeMpa(args.concrete_grade ?? 50);
      const loads = Array.isArray(args.failure_loads_kn)
        ? args.failure_loads_kn.map((n: unknown) => Number(n)).filter((n: number) => Number.isFinite(n) && n > 0)
        : [];
      if (loads.length < 3) {
        return {
          isBatchAccepted: false,
          error: "Minimum 3 cube failure loads in kN are required under IS 456:2000 Cl. 15.2.2.",
        };
      }
      const specimens = loads.map((kn: number, idx: number) => ({
        sampleId: `CUBE-${idx + 1}`,
        ageDays: 28,
        failureLoadKn: kn,
        crossSectionAreaMm2: 22500,
      }));
      return CubeStatisticalAcceptanceEngine.evaluateBatch(gradeMpa, specimens);
    }

    case "verify_section_65b_hash": {
      const prefix = String(args.hash_prefix || "").trim().toLowerCase();
      if (prefix.length < 8 || !/^[a-f0-9]+$/.test(prefix)) {
        return {
          verified: false,
          error: "Provide at least 8 hexadecimal characters of the SHA-256 hash.",
        };
      }
      const supabase = getServerSupabase();
      if (!supabase) {
        return { verified: false, error: "Supabase client unavailable." };
      }

      const { data: ledgerRows } = await supabase
        .from("section_65b_audit_ledger")
        .select("id, project_id, primary_governor, synthesis_report, merkle_root_hash, timestamp, notarized_by")
        .ilike("merkle_root_hash", `${prefix}%`)
        .order("timestamp", { ascending: false })
        .limit(5);

      const { data: fieldRows } = await supabase
        .from("field_grounding_logs")
        .select("id, project_id, bim_zone_id, structural_element, linked_ncr_id, canonical_65b_sha256, created_at")
        .ilike("canonical_65b_sha256", `${prefix}%`)
        .order("created_at", { ascending: false })
        .limit(5);

      const { data: govRows } = await supabase
        .from("governor_snapshots")
        .select("project_id, mode, row_hash, http_status, frozen_inr, updated_at")
        .ilike("row_hash", `${prefix}%`)
        .limit(5);

      const { data: packetRows } = await supabase
        .from("field_evidence_packets")
        .select("id, project_id, zone_id, bim_global_id, sha256, recorded_at_utc")
        .ilike("sha256", `${prefix}%`)
        .limit(5);

      const totalMatches =
        (ledgerRows?.length || 0) +
        (fieldRows?.length || 0) +
        (govRows?.length || 0) +
        (packetRows?.length || 0);
      return {
        verified: totalMatches > 0,
        statutory_basis: "Bharatiya Sakshya Adhiniyam 2023 Sec. 63",
        postgres_immutability_enforced: true,
        match_count: totalMatches,
        ledger_matches: ledgerRows || [],
        field_record_matches: fieldRows || [],
        governor_snapshot_matches: govRows || [],
        field_evidence_packet_matches: packetRows || [],
      };
    }

    case "get_bim_zone_spec": {
      const zoneId = String(args.bim_zone_id || "").trim();
      if (!zoneId) {
        return { error: "bim_zone_id is required." };
      }
      const meta = findBimZone(zoneId);
      return { requested_zone: zoneId, zone: meta };
    }

    case "get_live_governor_state": {
      const projectId = String(args.project_id || "").trim();
      if (!projectId) {
        return { error: "project_id is required." };
      }
      const state = await getGovernorState(projectId);
      return {
        storage_mode: state.storageMode,
        project_id: state.projectId,
        mode: state.mode,
        revision: state.revision,
        updated_at_utc: state.updatedAtUtc,
        http_status: state.snapshot.escrow.httpStatus,
        decision: state.snapshot.escrow.decision,
        frozen_inr: state.snapshot.escrow.frozenInr,
        clause42_penalty_inr: state.snapshot.escrow.clause42PenaltyInr,
        net_certified_release_inr: state.snapshot.escrow.netCertifiedReleaseInr,
        violations: state.snapshot.violations,
        bsa_sec63_hash: state.snapshot.bsaSec63Ledger.rowHash,
      };
    }

    case "trace_causal_blast_radius": {
      const projectId = String(args.project_id || "").trim();
      if (!projectId) {
        return { error: "project_id is required." };
      }
      const state = await getGovernorState(projectId);
      const graph = buildSiteOntologyGraph(state.input, state.snapshot);
      const focusNodeId = args.focus_node_id ? String(args.focus_node_id).trim() : `ASSET:${state.input.zoneId}`;
      const blast = traceBlastRadius(graph, focusNodeId);
      return {
        project_id: state.projectId,
        summary: graph.summary,
        blast_radius: blast,
        proposed_actions: graph.proposedActions,
      };
    }

    case "simulate_governor_shock": {
      const projectId = String(args.project_id || "").trim();
      if (!projectId) {
        return { error: "project_id is required." };
      }
      const state = await getGovernorState(projectId);
      const overrides: Partial<MolecularInput> = {
        ...(args.overrides && typeof args.overrides === "object" ? (args.overrides as Partial<MolecularInput>) : {}),
      };
      if (typeof args.wind_speed_ms === "number" && Number.isFinite(args.wind_speed_ms)) {
        overrides.windSpeedMs = args.wind_speed_ms;
      }
      const scenarioName = args.scenario_name ? String(args.scenario_name) : "MCP Agent What-If Fork";
      return simulateScenarioFork(state.input, overrides, scenarioName);
    }

    case "get_live_site_weather": {
      if (typeof args.latitude !== "number" || typeof args.longitude !== "number") {
        return { error: "Numeric latitude and longitude are required." };
      }
      const label = args.location_label ? String(args.location_label) : "Active Site Coordinates";
      const weather = await fetchLiveSiteWeather(args.latitude, args.longitude, label);
      const projectId = args.project_id ? String(args.project_id).trim() : "";
      if (!projectId) {
        return { weather };
      }
      const liveState = await getGovernorState(projectId);
      const preview = simulateScenarioFork(
        liveState.input,
        { windSpeedMs: weather.interlocks.effectiveWindForGovernorMs },
        "Live GPS Weather Interlock Check"
      );
      return {
        weather,
        governor_impact_preview: {
          project_id: projectId,
          simulated_http_status: preview.simulated.httpStatus,
          newly_triggered_codes: preview.deltas.newlyTriggeredCodes,
          resolved_codes: preview.deltas.resolvedCodes,
        },
      };
    }

    case "verify_audit_hash_chain": {
      const projectId = String(args.project_id || "").trim();
      if (!projectId) {
        return { error: "project_id is required." };
      }
      const simulateTamper = Boolean(args.simulate_tamper);
      return await getAndVerifyProjectChain(projectId, simulateTamper);
    }

    case "run_triangulation_audit": {
      const inputObj = args.input && typeof args.input === "object" ? args.input : null;
      if (!inputObj || Object.keys(inputObj).length === 0) {
        return {
          error:
            "Explicit live telemetry object required under 'input' (hardcoded sample fixtures have been purged).",
        };
      }
      return evaluateFiveWayTriangulation(inputObj as TriangulationInput);
    }

    case "analyze_primavera_xer_cpm": {
      const { tasks, sourceFormat, dataDateDay } = parseScheduleFromArgs(args);
      if (tasks.length === 0) {
        return { error: "Provide non-empty xer_text, csv_text, or tasks[] array." };
      }
      return computeDeterministicCpmAndEvm(tasks, sourceFormat, dataDateDay);
    }

    case "compute_iso21508_evm": {
      const { tasks, sourceFormat, dataDateDay } = parseScheduleFromArgs(args);
      if (tasks.length === 0) {
        return { error: "Provide non-empty xer_text, csv_text, or tasks[] array." };
      }
      const computed = computeDeterministicCpmAndEvm(tasks, sourceFormat, dataDateDay);
      return {
        engine: computed.engine,
        sourceFormat: computed.sourceFormat,
        projectDurationDays: computed.dcma.projectDurationDays,
        totalTasks: computed.dcma.totalTasks,
        criticalPathIds: computed.criticalPathIds,
        evm: computed.evm,
        scurve: computed.scurve,
      };
    }

    case "audit_dcma14_schedule": {
      const { tasks, sourceFormat } = parseScheduleFromArgs(args);
      if (tasks.length === 0) {
        return { error: "Provide non-empty xer_text, csv_text, or tasks[] array." };
      }
      const computed = computeDeterministicCpmAndEvm(tasks, sourceFormat);
      return {
        engine: computed.engine,
        sourceFormat: computed.sourceFormat,
        dcma: computed.dcma,
        criticalPathIds: computed.criticalPathIds,
      };
    }

    case "query_autodesk_aps_model": {
      const action = String(args.action || "STATUS").trim().toUpperCase();
      const cfg = getApsConfig();
      if (!cfg.configured) {
        return { ok: false, status: "STANDBY", configured: false, error: "Autodesk APS credentials not configured." };
      }

      if (action === "STATUS") {
        if (args.verify_oauth) {
          const tok = await getApsAccessToken("data:read bucket:read viewables:read");
          return {
            ok: true,
            status: "LIVE",
            configured: true,
            bucketKey: cfg.bucketKey,
            tokenType: tok.tokenType,
            expiresIn: tok.expiresIn,
            engine: "AUTODESK_APS_OAUTH2_V2",
          };
        }
        return { ok: true, status: "LIVE", configured: true, bucketKey: cfg.bucketKey };
      }

      const urn = String(args.urn || "").trim();
      if (!urn) {
        return { ok: false, error: "urn is required for MANIFEST and PROPERTIES actions." };
      }
      if (action === "MANIFEST") {
        const m = await getApsManifest(urn);
        return { ok: m.ok, status: m.status, urn, manifest: m.data };
      }
      if (action === "PROPERTIES") {
        const p = await getApsMetadataAndProperties(urn);
        return { urn, ...p };
      }
      return { ok: false, error: `Unsupported action '${action}'.` };
    }

    case "audit_ifc_ids_compliance": {
      const ifcText = typeof args.ifc_text === "string" ? args.ifc_text : "";
      const prevIfcText = typeof args.prev_ifc_text === "string" ? args.prev_ifc_text : undefined;
      if (!ifcText.trim() || !ifcText.includes("ISO-10303-21")) {
        return { error: "Valid ISO-10303-21 STEP .ifc text is required under 'ifc_text'." };
      }
      return runIfcIdsAudit(ifcText, prevIfcText);
    }

    case "generate_bcf3_issue_package": {
      const projectId = String(args.project_id || "").trim();
      const topics = Array.isArray(args.topics) ? (args.topics as BcfTopicInput[]) : [];
      if (!projectId || topics.length === 0) {
        return { error: "project_id and non-empty topics[] array are required." };
      }
      const { meta } = buildBcf3Package(projectId, topics);
      return meta;
    }

    case "compute_is2502_rebar_bbs": {
      let items: RawBbsItem[] = [];
      if (typeof args.csv_text === "string" && args.csv_text.trim()) {
        items = parseBbsCsv(args.csv_text);
      } else if (Array.isArray(args.items)) {
        items = args.items as RawBbsItem[];
      }
      if (items.length === 0) {
        return { error: "Provide non-empty items[] or csv_text for IS 2502 BBS calculation." };
      }
      return computeIs2502Bbs(items, {
        wastagePct: typeof args.wastage_pct === "number" ? args.wastage_pct : 3,
        ratePerMtInr: typeof args.rate_per_mt_inr === "number" ? args.rate_per_mt_inr : undefined,
      });
    }

    case "compute_cpwd_escalation_10ca_10cc": {
      const items = Array.isArray(args.clause10CaItems) ? (args.clause10CaItems as Clause10CaItemInput[]) : [];
      const cc = args.clause10Cc && typeof args.clause10Cc === "object" ? (args.clause10Cc as Clause10CcInput) : null;
      if (items.length === 0 && !cc) {
        return { error: "Provide clause10CaItems[] or clause10Cc object." };
      }
      return computeCpwdEscalation(items, cc);
    }

    case "compute_is1200_mb_ra_bill": {
      if (!Array.isArray(args.mbEntries) || args.mbEntries.length === 0) {
        return { error: "Provide non-empty mbEntries[] array." };
      }
      return computeIs1200MbAndRaBill(args as unknown as RaBillCascadeInput);
    }

    case "audit_cpwd_clause42_reconciliation": {
      const items = Array.isArray(args.items) ? (args.items as Clause42ItemInput[]) : [];
      if (items.length === 0) {
        return { error: "Provide non-empty items[] array for CPWD Clause 42 reconciliation." };
      }
      return computeClause42Reconciliation(items);
    }

    case "compute_scl_hindrance_eot": {
      if (!Array.isArray(args.hindrances)) {
        return { error: "Provide hindrances[] array along with contractValueInr, originalDurationDays, and actualOrForecastDurationDays." };
      }
      return computeSclHindranceEot(args as unknown as EotCalculationInput);
    }

    case "compute_astm_c1074_maturity": {
      if (!Array.isArray(args.intervals) || args.intervals.length === 0) {
        return { error: "Provide targetGradeMpa and non-empty intervals[] array." };
      }
      return computeAstmC1074Maturity(args as unknown as ConcreteMaturityInput);
    }

    case "compute_is6403_geotech_sbc": {
      return computeIs6403GeotechSbc(args as unknown as GeotechSbcInput);
    }

    case "compute_is875_wind_crane": {
      return computeIs875WindCrane(args as unknown as WindCraneInput);
    }

    case "audit_project_ledger_kpis": {
      const projectId = String(args.project_id || "").trim();
      if (!projectId) {
        return { error: "project_id is required to audit the persisted project ledger." };
      }
      const { snapshot, dbQueryLatencyMs } = await loadProjectLedgerSnapshot(projectId);
      return {
        dbQueryLatencyMs,
        projectId: snapshot.projectId,
        entryCount: snapshot.entryCount,
        totalActiveLienInr: snapshot.totalActiveLienInr,
        activeLiens: snapshot.activeLiens,
        cumulativeBoqQty: snapshot.cumulativeBoqQty,
        latestRaBillNumber: snapshot.latestRaBillNumber,
        chainVerification: snapshot.chainVerification,
        kpiSnapshot: snapshot.kpiSnapshot,
      };
    }

    case "plan_direct_s3_bim_upload": {
      const fileName = String(args.file_name || "").trim();
      const fileSizeBytes = Number(args.file_size_bytes || 0);
      if (!fileName || fileSizeBytes <= 0) {
        return { error: "file_name and positive file_size_bytes are required." };
      }
      return computeDirectS3MultipartPlan(fileName, fileSizeBytes);
    }

    case "audit_offline_sync_resilience": {
      const projectId = String(args.project_id || "").trim();
      if (!projectId) {
        return { error: "project_id is required to audit offline field sync resilience." };
      }
      const { snapshot, dbQueryLatencyMs } = await loadProjectLedgerSnapshot(projectId);
      const offlineEntries = snapshot.entries.filter((e) => e.entryType === "FIELD_OFFLINE_CAPTURE");
      const maxVerifiedOfflineAgeHours = offlineEntries.reduce((mx, e) => {
        const p = e.payload as FieldOfflineCapturePayload;
        return Math.max(mx, Number(p?.offlineAgeHours) || 0);
      }, 0);
      const offlineNcrLiens = snapshot.activeLiens.filter((l) => l.source === "OFFLINE_FIELD_NCR");
      return {
        dbQueryLatencyMs,
        projectId: snapshot.projectId,
        maxSupportedOfflineHours: MAX_OFFLINE_SURVIVAL_HOURS,
        syncedOfflineCount: offlineEntries.length,
        maxVerifiedOfflineAgeHours,
        kpi5Target72hMet: maxVerifiedOfflineAgeHours >= 72,
        activeOfflineNcrLiens: offlineNcrLiens,
        totalActiveLienInr: snapshot.totalActiveLienInr,
        chainValid: snapshot.chainVerification.valid,
      };
    }

    case "parse_vernacular_field_update": {
      const text = String(args.text || "").trim();
      if (!text) return { error: "text is required to parse a vernacular field update." };
      return parseVernacularFieldUpdate({
        text,
        defaultZone: typeof args.default_zone === "string" ? args.default_zone : undefined,
      });
    }

    case "evaluate_commercial_defense_gate": {
      const projectId = String(args.project_id || "").trim();
      if (!projectId) return { error: "project_id is required to evaluate the commercial defense gate." };
      const { snapshot, dbQueryLatencyMs } = await loadProjectLedgerSnapshot(projectId);
      return {
        dbQueryLatencyMs,
        ...evaluateCommercialDefenseGate(snapshot),
      };
    }

    default:
      throw new Error(`Unknown MCP tool: ${name}`);
  }
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildMcpCorsHeaders(req) });
}

export async function GET(req: NextRequest) {
  const cors = buildMcpCorsHeaders(req);
  return NextResponse.json(
    {
      protocol: "Model Context Protocol (JSON-RPC 2.0)",
      protocolVersion: MCP_PROTOCOL_VERSION,
      serverInfo: SERVER_INFO,
      endpoint: "/api/mcp",
      toolCount: MCP_TOOLS.length,
      tools: MCP_TOOLS,
      exampleRequest: {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "validate_is456_core_test",
          arguments: {
            concrete_grade: "M50",
            core_readings_mpa: [44.2, 43.8, 44.21],
          },
        },
      },
    },
    { status: 200, headers: cors }
  );
}

export async function POST(req: NextRequest) {
  const cors = buildMcpCorsHeaders(req);
  const __rl = await checkRateLimit(extractClientIp(req), { bucket: "mcp_rpc", limit: 60, windowSec: 60 });
  if (!__rl.allowed) return rateLimitExceededResponse(__rl);

  let body: any = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Parse error: invalid JSON payload" },
      },
      { status: 400, headers: cors }
    );
  }

  const id = body?.id ?? null;
  const method = String(body?.method || "");
  const params = (body?.params && typeof body.params === "object" ? body.params : {}) as Record<string, any>;

  try {
    if (method === "initialize") {
      return NextResponse.json(
        {
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: MCP_PROTOCOL_VERSION,
            capabilities: { tools: { listChanged: false } },
            serverInfo: SERVER_INFO,
          },
        },
        { status: 200, headers: cors }
      );
    }

    if (method === "notifications/initialized" || method === "ping") {
      return NextResponse.json(
        { jsonrpc: "2.0", id, result: {} },
        { status: 200, headers: cors }
      );
    }

    if (method === "tools/list") {
      return NextResponse.json(
        {
          jsonrpc: "2.0",
          id,
          result: { tools: MCP_TOOLS },
        },
        { status: 200, headers: cors }
      );
    }

    if (method === "tools/call") {
      const toolName = String(params.name || "");
      const toolArgs =
        params.arguments && typeof params.arguments === "object" ? params.arguments : {};

      const requiresTenantAuth =
        TENANT_SCOPED_MCP_TOOLS.has(toolName) ||
        (toolName === "query_autodesk_aps_model" && String(toolArgs.action || "STATUS").toUpperCase() !== "STATUS");

      if (requiresTenantAuth) {
        const session = readV2SessionFromRequest(req);
        const bearerAdmin = verifyMcpBearerToken(req);

        if (!session && !bearerAdmin) {
          return NextResponse.json(
            {
              jsonrpc: "2.0",
              id,
              error: {
                code: -32001,
                message: `MCP_AUTH_REQUIRED: Tool '${toolName}' accesses tenant project records and requires an authenticated session or Bearer secret.`,
              },
            },
            { status: 401, headers: cors }
          );
        }

        if (session && !bearerAdmin) {
          const requestedPid = String(toolArgs.project_id || "").trim();
          if (requestedPid && requestedPid.toLowerCase() !== session.projectId.toLowerCase()) {
            return NextResponse.json(
              {
                jsonrpc: "2.0",
                id,
                error: {
                  code: -32003,
                  message: `MCP_CROSS_TENANT_FORBIDDEN: Authenticated session for '${session.projectId}' cannot query tenant '${requestedPid}'.`,
                },
              },
              { status: 403, headers: cors }
            );
          }
        }
      }

      const output = await executeTool(toolName, toolArgs);

      return NextResponse.json(
        {
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify(output, null, 2) }],
            structuredContent: output,
            isError: false,
          },
        },
        { status: 200, headers: cors }
      );
    }

    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      },
      { status: 404, headers: cors }
    );
  } catch (err: any) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id,
        error: { code: -32603, message: err?.message || "Internal MCP server error" },
      },
      { status: 500, headers: cors }
    );
  }
}
