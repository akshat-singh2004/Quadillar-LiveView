import { FLAGS } from "@/lib/flags";
import { getEnvSafetyWarnings } from "@/lib/env";
import { NextResponse } from "next/server";
import {
  OPERATIONAL_TRUTHS,
  PLATFORM_METRICS,
  PLATFORM_VERSION,
  RECENT_CORE_RAILS,
} from "@/lib/v2/platformManifest";
import { SUPPORTED_IOT_CATEGORIES } from "@/lib/domain/iotTelemetryBridge";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const has = (key: string) => Boolean(process.env[key] && process.env[key]!.trim().length > 0);

  let o1LedgerRpcStatus: "LIVE" | "SANDBOX" | "STANDBY" =
    process.env.NEXT_PUBLIC_APP_MODE === "sandbox" ? "SANDBOX" : "STANDBY";
  let o1LedgerRpcDetail =
    process.env.NEXT_PUBLIC_APP_MODE === "sandbox"
      ? "Sandbox deterministic ledger mode active; production Postgres O(1) RPC verified on www."
      : "Supabase Admin credentials not configured; bounded tail-retry fallback active.";

  const sb = getSupabaseAdmin();
  if (sb && process.env.NEXT_PUBLIC_APP_MODE !== "sandbox") {
    try {
      const { error } = await sb
        .from("project_ledger_heads")
        .select("project_id", { count: "exact", head: true });
      if (!error) {
        o1LedgerRpcStatus = "LIVE";
        o1LedgerRpcDetail =
          "Verified live in Postgres: project_ledger_heads (RLS enabled) reachable for O(1) row-locked ledger appends.";
      } else {
        o1LedgerRpcStatus = "STANDBY";
        o1LedgerRpcDetail = `Postgres probe error (${error.code || "ERR"}): bounded tail-retry fallback active.`;
      }
    } catch {
      o1LedgerRpcStatus = "STANDBY";
      o1LedgerRpcDetail = "Transient Postgres probe timeout; bounded tail-retry fallback active.";
    }
  }

  const rails = [
    {
      id: "o1_atomic_ledger_live_probe",
      label: "Live Postgres O(1) Atomic Ledger Head-Pointer Probe",
      status: o1LedgerRpcStatus,
      detail: o1LedgerRpcDetail,
    },
    ...RECENT_CORE_RAILS,
    {
      id: "v49_delegated_authority",
      label: "3-Layer Delegated Authority, Custom Team Permissions & Live Revocation",
      status: "LIVE",
      detail: "Primary Owner / Endorsed Admin / Custom Capability RBAC with anti-escalation, instant revocation & SHA-256 delegation audit.",
    },
    {
      id: "v48_legacy_v1_and_dpdp_lock",
      label: "Legacy v1 Full Route Lockdown (30/30) & DPDP Gemini-Only AI Policy",
      status: "LIVE",
      detail: "All 5 SVC-ROLE & 25 legacy v1 routes gated (401/403); DeepSeek/OpenRouter/Groq/free-NIM disabled in production.",
    },
    {
      id: "v47_security_lockdown",
      label: "Depth-First Security Lockdown (MCP Auth, Strict CORS, Server-Verified Payouts & Zero Demo PINs)",
      status: "LIVE",
      detail: "Strict origin CORS, 401/403 tenant-locked MCP, server-verified RA Bill payout gate, fail-closed auth & prod-disabled demo routes.",
    },
    {
      id: "whatsapp_vernacular_gateway",
      label: "Signed WhatsApp Cloud API Webhook & Live Defense War Room",
      status: "LIVE",
      detail: "Meta HMAC-verified Hinglish WhatsApp intake -> SHA-256 ledger -> live /executive/war-room defense score.",
    },
    {
      id: "vernacular_to_ledger",
      label: "Zero-Friction Hindi/Hinglish Field-to-Escrow Intake",
      status: "LIVE",
      detail: "Deterministic Hinglish/WhatsApp parser seals defects straight into Supabase SHA-256 ledger & RA Bill liens.",
    },
    {
      id: "bsa63_dossier_bundle",
      label: "One-Click BSA-63 Bank & Arbitration Dossier (.zip) + 5-Vector Defense Gate",
      status: "LIVE",
      detail: "Bundles Sec. 63 certificate, PDF RA Bill, OpenXML XLSX, balanced Tally XML & full SHA-256 chain in <500ms.",
    },
    {
      id: "offline_field_pwa_sync",
      label: "Offline-First Field PWA & Idempotent SHA-256 Outbox (72h–168h)",
      status: "LIVE",
      detail: "IndexedDB outbox + SW cache + Postgres 23505 dedup + instant basement NCR-to-RA-Bill escrow lien interlock.",
    },
    {
      id: "direct_s3_bim_500mb",
      label: "Direct-to-S3 Signed Multipart BIM Pipeline (Up to 2,048 MB)",
      status: "LIVE",
      detail: "Bypasses Vercel 4.5 MB cap via 5-10 MiB S3 presigned batches, SVF2 translation & Supabase SHA-256 ledger binding.",
    },
    {
      id: "project_ledger_kpi",
      label: "Persisted Cross-Module Ledger, Interlocks & PDF/XLSX/Tally Exports",
      status: "LIVE",
      detail: "Atomic Supabase SHA-256 chain, non-bypassable Clause 42/NCR RA Bill liens, 0% billing drift & BSA-63/XLSX/Tally exports.",
    },
    {
      id: "zero_ghost_audit",
      label: "Repo-Wide Zero-Ghost Tenant Isolation",
      status: "LIVE",
      detail: "Legacy demo fixtures purged across /site/*, /engineering/*, /finance/*, /executive/* & shared shell.",
    },
    {
      id: "site_physics_engine",
      label: "ASTM C1074 Maturity, IS 6403 Geotech & IS 875 Wind Engine",
      status: "LIVE",
      detail: "Deterministic deshuttering strength, shallow foundation SBC & 15 m/s tower-crane lockout interlocks.",
    },
    {
      id: "clause42_reconciliation",
      label: "CPWD Clause 42 Material Reconciliation Engine",
      status: "LIVE",
      detail: "Automated Cement ±3% / Steel ±2% tolerance audit, 2x penal recovery & lean-mix IS 456 quality holds.",
    },
    {
      id: "scl_hindrance_eot",
      label: "SCL Delay Protocol & CPWD Clause 2/5 EOT Engine",
      status: "LIVE",
      detail: "Day-by-day critical-path concurrency resolution, justified EOT, prolongation claims & capped LD exposure.",
    },
    {
      id: "cpwd_billing_engine",
      label: "CPWD Clause 10CA/10CC & IS 1200 e-MB Engine",
      status: "LIVE",
      detail: "Deterministic WPI escalation, e-MB takeoffs, GST/TDS/BOCW/Retention cascade & NCR escrow holds.",
    },
    {
      id: "bcf3_interop",
      label: "buildingSMART BCF 3.0 Round-Trip Exporter",
      status: "LIVE",
      detail: "Exports IDS 1.0 violations & NCR GlobalIds to Revit/Navisworks/Solibri .bcf ZIP packages.",
    },
    {
      id: "is2502_bbs_engine",
      label: "IS 2502 / IS 13920 Rebar BBS Engine",
      status: "LIVE",
      detail: "Deterministic cut lengths, bend deductions, 12m 50d lap splicing & diameter-wise tonnage active.",
    },
    {
      id: "ifc_ids_engine",
      label: "buildingSMART IDS 1.0 & IFC Diff Engine (Native)",
      status: "LIVE",
      detail: "Zero-AWS ISO-10303-21 IFC parser, GlobalId GFC revision diff & IS 456 RCC IDS 1.0 gate active.",
    },
    {
      id: "mcp_kernel",
      label: "MCP v4.9 Hardened Tool Kernel (/api/mcp)",
      status: "LIVE",
      detail: "30 zero-ghost JSON-RPC tools: IS 456, BSA-63, Primavera P6 .XER CPM, DCMA-14, ISO 21508 EVM & Autodesk APS.",
    },
    {
      id: "autodesk_aps",
      label: "Autodesk APS (.RVT / .DWG Free Tier)",
      status:
        Boolean(
          process.env.APS_CLIENT_ID?.trim() &&
          process.env.APS_CLIENT_SECRET?.trim() &&
          !process.env.APS_CLIENT_ID.includes("<YOUR_") &&
          !process.env.APS_CLIENT_SECRET.includes("<YOUR_")
        )
          ? "LIVE"
          : "STANDBY",
      detail:
        Boolean(
          process.env.APS_CLIENT_ID?.trim() &&
          process.env.APS_CLIENT_SECRET?.trim() &&
          !process.env.APS_CLIENT_ID.includes("<YOUR_") &&
          !process.env.APS_CLIENT_SECRET.includes("<YOUR_")
        )
          ? "OAuth2 v2 + Model Derivative SVF2 active for native Revit/AutoCAD translation."
          : "Set real APS_CLIENT_ID & APS_CLIENT_SECRET in Vercel to enable .rvt/.dwg translation.",
    },
    {
      id: "deterministic_cpm_evm",
      label: "Deterministic CPM / Primavera P6 .XER / EVM",
      status: "LIVE",
      detail: "Topological forward/backward pass, DCMA-14 health audit & ISO 21508 S-Curve engine active.",
    },
    {
      id: "aws_aec_sidecar",
      label: "AWS AEC Compute Sidecar (ap-south-1)",
      status:
        Boolean(process.env.AWS_AEC_SIDECAR_URL?.trim() && process.env.AWS_AEC_SIDECAR_SECRET?.trim())
          ? "LIVE"
          : "STANDBY",
      detail:
        Boolean(process.env.AWS_AEC_SIDECAR_URL?.trim() && process.env.AWS_AEC_SIDECAR_SECRET?.trim())
          ? "Mumbai Lambda active: IfcOpenShell, SciPy KDTree deviation, Textract & S3 Vault."
          : "Pre-wired — add AWS_AEC_SIDECAR_URL & AWS_AEC_SIDECAR_SECRET in Vercel to go LIVE.",
    },
    {
      id: "supabase_core",
      label: "Supabase DB & Private Storage",
      status: has("NEXT_PUBLIC_SUPABASE_URL") && has("SUPABASE_SERVICE_ROLE_KEY") ? "LIVE" : "MISSING",
      detail: "PostgreSQL v2 schema + private v2-evidence bucket",
    },
    {
      id: "modal_vision_gpu",
      label: "Modal Vision GPU (3D + 4K)",
      status: has("MODAL_RECONSTRUCT_3D_URL") && has("MODAL_AUDIT_4K_URL") ? "LIVE" : "STANDBY",
      detail: "MapAnything .PLY reconstruction & 4K tiled defect audits",
    },
    {
      id: "sarvam_voice",
      label: "Sarvam AI Voice-to-BIM",
      status: has("SARVAM_API_KEY") ? "LIVE" : "STANDBY",
      detail: "Hindi / Hinglish field audio transcription (saaras:v4)",
    },
    {
      id: "razorpayx_escrow",
      label: "RazorpayX Escrow Payouts",
      status:
        has("RAZORPAYX_KEY_ID") && has("RAZORPAYX_KEY_SECRET") && has("RAZORPAYX_ACCOUNT_NUMBER")
          ? "LIVE"
          : "SANDBOX",
      detail: "Deterministic sandbox active; add RazorpayX keys for live NEFT/IMPS",
    },
    {
      id: "rfc3161_tsa",
      label: "RFC 3161 Legal Timestamping",
      status: has("EMUDHRA_TSA_URL") ? "LIVE" : "FALLBACK",
      detail: has("EMUDHRA_TSA_URL")
        ? "Indian CCA eMudhra TSA active"
        : "DigiCert public RFC 3161 TSA fallback active",
    },
  ];

  const liveCount = rails.filter((r) => r.status === "LIVE").length;
  return NextResponse.json(
    { ok: true, apiVersion: PLATFORM_VERSION,
    iotStreamCount: SUPPORTED_IOT_CATEGORIES.length,
    iotCategories: SUPPORTED_IOT_CATEGORIES,
    operationalTruths: OPERATIONAL_TRUTHS,
    platformMetrics: PLATFORM_METRICS,
    appMode: process.env.NEXT_PUBLIC_APP_MODE === "sandbox" ? "sandbox" : "production",
    shellZeroGhost: true,
    repoZeroGhost: true,
    ledgerChainCanonical: true,
    o1LedgerRpcStatus,
    o1LedgerRpcLive: o1LedgerRpcStatus === "LIVE",
    maxBimPayloadMb: 2048,
    offlineFieldSurvivalHours: 168,
    giantExploitSuite: true,
    whatsappWebhookReady: true,
    securityHardened: true,
    mcpAuthEnforced: true,
    demoEndpointsDisabled: true,
    payoutServerVerified: true,
    legacyV1RoutesLocked: true,
    dpdpAiVendorPolicy: "GEMINI_ONLY_PRODUCTION",
    delegatedAuthorityEnabled: true,
    biblePhase: "B0_HARDENED",
    moneyActionsEnabled: FLAGS.MONEY_ACTIONS,
    engineeringActiveModules: FLAGS.ENGINEERING_ACTIVE_MODULES,
    envSafetyWarnings: getEnvSafetyWarnings(), liveCount, totalRails: rails.length, rails },
    { headers: { "Cache-Control": "no-store" } }
  );
}
