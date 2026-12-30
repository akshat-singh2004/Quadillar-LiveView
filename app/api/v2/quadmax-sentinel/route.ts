import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import {
  canUseCapability,
  getLockedUpgradePrompt,
  resolveQuadmaxEntitlement,
} from "@/lib/quadmax/entitlements";
import { loadQuadmaxLiveProjectContext } from "@/lib/quadmax/liveContextLoader";
import {
  filterSentinelAlertsForPersona,
  type QuadmaxSentinelAlert,
} from "@/lib/quadmax/jarvisMemoryStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function resolveRouteForSignal(codeOrCategory: string): string {
  const k = codeOrCategory.toUpperCase();
  if (/(WIND|WEATHER|CRANE|ANEMOMETER)/.test(k)) return "/site/wind-stability";
  if (/(MATURITY|THERMAL|HYDRATION|LORAWAN)/.test(k)) return "/engineering/concrete-maturity";
  if (/(WEIGHBRIDGE|STEEL|CEMENT|MATERIAL|CLAUSE42|GATE)/.test(k)) return "/materials/reconciliation";
  if (/(NDT|UPV|SONREB|CUBE|POUR)/.test(k)) return "/site/ndt";
  if (/(NCR|DEFECT|QUALITY|SNAG)/.test(k)) return "/quality/ncr";
  if (/(PTW|GAS|SAFETY|CONFINED|HOT_WORK)/.test(k)) return "/safety/ptw";
  if (/(GEO|INCLINOMETER|PIEZOMETER|SBC|SOIL)/.test(k)) return "/engineering/geotechnical";
  if (/(LABOR|TURNSTILE|BIOMETRIC|BOCW)/.test(k)) return "/site/labor";
  if (/(FLEET|FUEL|PLANT|MACHINERY|GROUNDED)/.test(k)) return "/operations/plant-machinery";
  if (/(BILL|RA_|ESCROW|PAYMENT|MB_)/.test(k)) return "/finance/ra-bills";
  return "/console";
}

export async function GET(req: NextRequest) {
  const isSandbox = process.env.NEXT_PUBLIC_APP_MODE === "sandbox";
  const session = isSandbox ? null : readV2SessionFromRequest(req);

  if (!isSandbox && !session) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project session required." },
      { status: 401 }
    );
  }

  const nowIso = new Date().toISOString();

  if (isSandbox) {
    const sandboxAlerts: QuadmaxSentinelAlert[] = [
      {
        id: "sb-sentinel-ncr-b2",
        severity: "critical",
        source: "SANDBOX_TELEMETRY",
        code: "IS13311_NDT_HOLD",
        title: "Core Shear Wall Grid B-2 NDT Hold (3.28 km/s)",
        detail: "M40 cube break 37.56 MPa + SonReb 29.40 MPa holding ₹1,00,000 on RA Bill #06.",
        investigatePrompt: "Investigate Core Shear Wall Grid B-2 NDT hold and explain what clears it",
        href: "/site/ndt",
        createdAt: nowIso,
      },
      {
        id: "sb-sentinel-wb-0608",
        severity: "warn",
        source: "SANDBOX_TELEMETRY",
        code: "CLAUSE42_STEEL_VARIANCE",
        title: "WB-HQ-2026-0608 TMT Steel Shortage (-560 kg)",
        detail: "-2.84% shortfall exceeds CPWD Clause 42 ±2% tolerance band.",
        investigatePrompt: "Simulate CPWD Clause 42 recovery on WB-HQ-2026-0608 TMT steel shortage",
        href: "/materials/reconciliation",
        createdAt: nowIso,
      },
      {
        id: "sb-sentinel-crane-wind",
        severity: "info",
        source: "SENSOR_CLUSTER",
        code: "IS875_CRANE_TELEMETRY",
        title: "TC-01 Anemometer Cluster Online (11.4 m/s · Lockout @ 15 m/s)",
        detail: "Tower Crane TC-01 wind & load-cell edge gateway streaming HMAC-signed frames with zero packet drift.",
        investigatePrompt: "Check 16.5 m/s tower crane wind lockout physics under IS 875 and current TC-01 sensor health",
        href: "/site/wind-stability",
        createdAt: nowIso,
      },
    ];
    return NextResponse.json(
      {
        ok: true,
        tier: "autopilot",
        locked: false,
        alertCount: sandboxAlerts.length,
        alerts: sandboxAlerts,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const projectId = session!.projectId;
  const liveCtx = await loadQuadmaxLiveProjectContext(projectId, 1800);
  const entitlement = resolveQuadmaxEntitlement({
    projectId,
    role: session!.role,
    isSandbox: false,
    planOverride: liveCtx?.planOverride || null,
  });

  const rawAlerts: QuadmaxSentinelAlert[] = [];

  if (liveCtx?.writeGateStatus === 423) {
    rawAlerts.push({
      id: `wg-423-${projectId}`,
      severity: "critical",
      source: "WRITE_GATE",
      code: liveCtx.writeGateCode || "HTTP_423_WRITE_LOCK",
      title: `RA Bill Write Gate Locked (HTTP 423 — ${liveCtx.blockingInterlockCodes.length} blocker${liveCtx.blockingInterlockCodes.length === 1 ? "" : "s"})`,
      detail:
        liveCtx.blockingInterlockCodes.length > 0
          ? `Active interlocks: ${liveCtx.blockingInterlockCodes.join(", ")}. Defense score ${liveCtx.defenseScore ?? "N/A"}/100.`
          : `Defense score ${liveCtx.defenseScore ?? "N/A"}/100.`,
      investigatePrompt: "Inspect live project gates and explain every active HTTP 423 blocker and how to clear them",
      href: "/finance/ra-bills",
      createdAt: nowIso,
    });
  } else if (liveCtx && liveCtx.defenseScore !== null && liveCtx.defenseScore < 85) {
    rawAlerts.push({
      id: `wg-def-${projectId}`,
      severity: "warn",
      source: "WRITE_GATE",
      code: "DEFENSE_SCORE_DRIFT",
      title: `Commercial Defense Score at ${liveCtx.defenseScore}/100`,
      detail: "Review open quality holds, BOQ drift, or missing audit seals before billing certification.",
      investigatePrompt: "Inspect live project gates and explain why our defense score dropped below 85",
      href: "/console",
      createdAt: nowIso,
    });
  }

  // Pull recent unacknowledged Council Synapse inter-agent alerts for this project
  const sb = getSupabaseAdmin();
  if (sb) {
    try {
      const { data } = await sb
        .from("council_interagent_events")
        .select("id, event_type, source_agent, action_taken, created_at")
        .ilike("project_id", projectId)
        .eq("acknowledged", false)
        .order("created_at", { ascending: false })
        .limit(5);

      if (Array.isArray(data)) {
        for (const row of data as Array<Record<string, unknown>>) {
          const evType = String(row.event_type || "COUNCIL_SIGNAL");
          const src = String(row.source_agent || "Synapse");
          const action = String(row.action_taken || "Reactive governance signal logged.");
          const isCrit = /(NCR|WEATHER|SAFETY|GROUNDED)/i.test(evType);
          rawAlerts.push({
            id: `syn-${String(row.id || evType)}`,
            severity: isCrit ? "critical" : "warn",
            source: "SYNAPSE_COUNCIL",
            code: evType,
            title: `${src}: ${evType.replace(/_/g, " ")}`,
            detail: action.slice(0, 180),
            investigatePrompt: `Explain the ${evType.replace(/_/g, " ")} alert from ${src} and recommend next remediation steps`,
            href: resolveRouteForSignal(evType),
            createdAt: String(row.created_at || nowIso),
          });
        }
      }
    } catch {
      // Non-fatal if table does not exist in dev environment
    }
  }

  // Pull recent tripped interlocks or quarantined faults from the site sensor cluster
  if (sb) {
    try {
      const { data: sensorRows } = await sb
        .from("iot_raw_telemetry_stream")
        .select("id, device_id, telemetry_category, interlock_tripped, processed_success, created_at")
        .ilike("project_id", projectId)
        .or("interlock_tripped.eq.true,processed_success.eq.false")
        .order("created_at", { ascending: false })
        .limit(8);

      if (Array.isArray(sensorRows)) {
        const seenKey = new Set<string>();
        for (const row of sensorRows as Array<Record<string, unknown>>) {
          const deviceId = String(row.device_id || "EDGE-NODE");
          const cat = String(row.telemetry_category || "TELEMETRY");
          const dedupe = `${deviceId}::${cat}`;
          if (seenKey.has(dedupe)) continue;
          seenKey.add(dedupe);
          const tripped = row.interlock_tripped === true;
          rawAlerts.push({
            id: `iot-${String(row.id || dedupe)}`,
            severity: tripped ? "critical" : "warn",
            source: "SENSOR_CLUSTER",
            code: `IOT_${cat.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`,
            title: tripped
              ? `Sensor Interlock Tripped: ${deviceId} (${cat})`
              : `Sensor Frame Quarantined: ${deviceId} (${cat})`,
            detail: tripped
              ? `Live edge hardware on ${deviceId} crossed a deterministic safety/quality threshold and sealed an audit frame.`
              : `Malformed or out-of-range telemetry from ${deviceId} was isolated by the edge validator before ledger write.`,
            investigatePrompt: `Inspect live telemetry from ${deviceId} (${cat}), explain why it triggered, and give remediation steps`,
            href: resolveRouteForSignal(cat),
            createdAt: String(row.created_at || nowIso),
          });
        }
      }
    } catch {
      // Non-fatal if telemetry table is not yet seeded
    }
  }

  const scopedAlerts = filterSentinelAlertsForPersona(rawAlerts, entitlement.persona.id).slice(0, 8);

  if (!canUseCapability(entitlement.tier, "proactive_sentinel")) {
    return NextResponse.json(
      {
        ok: true,
        tier: entitlement.tier,
        locked: true,
        alertCount: scopedAlerts.length,
        alerts: [],
        upgradePitch: getLockedUpgradePrompt("proactive_sentinel"),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      tier: entitlement.tier,
      locked: false,
      alertCount: scopedAlerts.length,
      alerts: scopedAlerts,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
