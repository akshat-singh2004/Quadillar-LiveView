import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export type ArtifactGateKey =
  | "G1_bim"
  | "G1_lidar"
  | "G1_tour360"
  | "G2_gfc"
  | "G3_boq"
  | "G4_schedule"
  | "G5_field"
  | "G6_billing"
  | "G7_telemetry";

export interface ArtifactGateStatus {
  ready: boolean;
  count: number;
  label: string;
  requiredArtifact: string;
}

export interface ProjectReadinessManifest {
  ok: true;
  projectId: string;
  isStateZero: boolean;
  completedGates: number;
  totalGates: number;
  computedAt: string;
  gates: Record<ArtifactGateKey, ArtifactGateStatus>;
}

const BIM_FILE_RE = /\.(ifc|rvt|nwd|nwc|glb|gltf)$/i;
const LIDAR_FILE_RE = /\.(las|laz|e57|ply|pts|xyz)$/i;
const TOUR360_RE = /(360|equirect|pano|spherical)/i;
const BOQ_FILE_RE = /\.(csv|xlsx|xls)$/i;
const SCHEDULE_FILE_RE = /\.(xer|mpp|xml)$/i;

export async function GET(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project session required." },
      { status: 401 }
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, error: "Database unavailable." }, { status: 503 });
  }

  const pid = session.projectId;

  const [mediaRes, drawingsRes, claimsRes, ncrRes, eventsRes, govRes] = await Promise.all([
    supabase
      .from("v2_media_assets")
      .select("asset_kind, file_name, mime_type")
      .eq("project_id", pid)
      .limit(500),
    supabase
      .from("v2_drawing_revisions")
      .select("discipline, status, file_name")
      .eq("project_id", pid)
      .limit(500),
    supabase
      .from("v2_document_claims")
      .select("claim_key")
      .ilike("claim_key", `${pid}:%`)
      .limit(500),
    supabase
      .from("ncr_escrow_gates")
      .select("id", { count: "exact", head: true })
      .eq("project_id", pid),
    supabase
      .from("v2_gate_events")
      .select("id", { count: "exact", head: true })
      .eq("project_id", pid),
    supabase
      .from("governor_events")
      .select("id", { count: "exact", head: true })
      .eq("project_id", pid),
  ]);

  const media = Array.isArray(mediaRes.data) ? mediaRes.data : [];
  const drawings = Array.isArray(drawingsRes.data) ? drawingsRes.data : [];
  const claims = Array.isArray(claimsRes.data) ? claimsRes.data : [];
  const ncrCount = Number(ncrRes.count || 0);
  const gateEventCount = Number(eventsRes.count || 0);
  const govEventCount = Number(govRes.count || 0);

  const bimCount =
    media.filter(
      (m: { asset_kind?: string; file_name?: string }) =>
        String(m.asset_kind || "").toUpperCase() === "BIM_MODEL" ||
        BIM_FILE_RE.test(String(m.file_name || ""))
    ).length +
    drawings.filter(
      (d: { discipline?: string; file_name?: string }) =>
        String(d.discipline || "").toUpperCase() === "BIM" ||
        BIM_FILE_RE.test(String(d.file_name || ""))
    ).length;

  const lidarCount = media.filter(
    (m: { asset_kind?: string; file_name?: string }) =>
      String(m.asset_kind || "").toUpperCase() === "LIDAR_SCAN" ||
      LIDAR_FILE_RE.test(String(m.file_name || ""))
  ).length;

  const tour360Count = media.filter(
    (m: { asset_kind?: string; file_name?: string }) =>
      String(m.asset_kind || "").toUpperCase() === "TOUR_360" ||
      TOUR360_RE.test(String(m.file_name || ""))
  ).length;

  const gfcCount =
    drawings.length +
    media.filter(
      (m: { asset_kind?: string }) =>
        String(m.asset_kind || "").toUpperCase() === "GFC_BLUEPRINT"
    ).length;

  const boqCount =
    media.filter(
      (m: { asset_kind?: string; file_name?: string }) =>
        String(m.asset_kind || "").toUpperCase() === "BOQ_BASELINE" ||
        BOQ_FILE_RE.test(String(m.file_name || ""))
    ).length +
    claims.filter((c: { claim_key?: string }) => /:boq:/i.test(String(c.claim_key || ""))).length;

  const scheduleCount =
    media.filter(
      (m: { asset_kind?: string; file_name?: string }) =>
        String(m.asset_kind || "").toUpperCase() === "SCHEDULE_BASELINE" ||
        SCHEDULE_FILE_RE.test(String(m.file_name || ""))
    ).length +
    claims.filter((c: { claim_key?: string }) => /:schedule:/i.test(String(c.claim_key || ""))).length;

  const fieldMediaCount = media.filter((m: { asset_kind?: string }) =>
    ["SITE_PHOTO", "REMEDIATION_PHOTO", "XRAY_CONCEALED_MEP"].includes(
      String(m.asset_kind || "").toUpperCase()
    )
  ).length;
  const fieldCount = fieldMediaCount + ncrCount + Math.max(0, gateEventCount - 1);

  const billingCount = claims.filter((c: { claim_key?: string }) =>
    /:(emb|rabill|ra_bill|payout|bill):/i.test(String(c.claim_key || ""))
  ).length;

  const telemetryCount =
    govEventCount +
    media.filter(
      (m: { asset_kind?: string }) =>
        String(m.asset_kind || "").toUpperCase() === "NABL_REPORT"
    ).length;

  const gates: Record<ArtifactGateKey, ArtifactGateStatus> = {
    G1_bim: {
      ready: bimCount > 0,
      count: bimCount,
      label: "3D BIM Model",
      requiredArtifact: "IFC2x3 / IFC4, Revit (.rvt), Navisworks (.nwd), or GLB/GLTF model",
    },
    G1_lidar: {
      ready: lidarCount > 0,
      count: lidarCount,
      label: "LiDAR / Point Cloud Scan",
      requiredArtifact: "Georeferenced site point cloud (.las, .laz, .e57, .ply)",
    },
    G1_tour360: {
      ready: tour360Count > 0,
      count: tour360Count,
      label: "360° Equirectangular Capture",
      requiredArtifact: "Timestamped 360° site panorama capture",
    },
    G2_gfc: {
      ready: gfcCount > 0,
      count: gfcCount,
      label: "Frozen GFC Drawings",
      requiredArtifact: "Signed 2D Good-for-Construction PDF/DWG sheets",
    },
    G3_boq: {
      ready: boqCount > 0,
      count: boqCount,
      label: "Itemized BOQ Baseline",
      requiredArtifact: "IS 1200 Bill of Quantities (.csv / .xlsx)",
    },
    G4_schedule: {
      ready: scheduleCount > 0,
      count: scheduleCount,
      label: "Baseline WBS Schedule",
      requiredArtifact: "Primavera P6 (.xer), MS Project (.mpp / .xml), or WBS baseline",
    },
    G5_field: {
      ready: fieldCount > 0,
      count: fieldCount,
      label: "Field Reality Capture",
      requiredArtifact: "Site DPR, geotagged site photos, NCR, or inward challans",
    },
    G6_billing: {
      ready: billingCount > 0,
      count: billingCount,
      label: "Certified e-MB & RA Bills",
      requiredArtifact: "Engineer-certified measurement entries & running account bills",
    },
    G7_telemetry: {
      ready: telemetryCount > 0,
      count: telemetryCount,
      label: "Sensors & Lab Reports",
      requiredArtifact: "Bound LoRaWAN/MQTT sensor telemetry or NABL test reports",
    },
  };

  const gateList = Object.values(gates);
  const completedGates = gateList.filter((g) => g.ready).length;

  const payload: ProjectReadinessManifest = {
    ok: true,
    projectId: pid,
    isStateZero: completedGates === 0,
    completedGates,
    totalGates: gateList.length,
    computedAt: new Date().toISOString(),
    gates,
  };

  return NextResponse.json(payload, {
    headers: { "Cache-Control": "no-store" },
  });
}
