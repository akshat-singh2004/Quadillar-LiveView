import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  checkRateLimit,
  extractClientIp,
  rateLimitExceededResponse,
  buildRateLimitHeaders,
} from "@/lib/server/securityGuard";

export const runtime = "nodejs";

// Explicit public QR-verification allowlists (never select("*") on an unauthenticated route)
const GATE_PUBLIC_COLS =
  "ncr_id, project_id, bim_zone_id, structural_element, concrete_grade, is_code_clause, gate_status, withholding_lien_inr, blocking_reason, verified_mean_mpa, lab_certificate_ref, remediation_65b_hash, updated_at";
const LEDGER_PUBLIC_COLS =
  "id, project_id, primary_governor, synthesis_report, merkle_root_hash, timestamp, notarized_by";
const FIELD_PUBLIC_COLS =
  "id, project_id, bim_zone_id, structural_element, engineering_summary, canonical_65b_sha256, created_at";

function getServerSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function GET(req: NextRequest) {
  // Anti-scraping / competitor enumeration rate limit (30 req/min per IP)
  const ip = extractClientIp(req);
  const rl = await checkRateLimit(ip, {
    bucket: "public_verify_artifact",
    limit: 30,
    windowSec: 60,
  });
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl);
  }
  const rlHeaders = { ...buildRateLimitHeaders(rl), "Cache-Control": "no-store" };

  const rawId = (req.nextUrl.searchParams.get("id") || "").trim();
  if (!rawId || rawId.length < 4 || rawId.length > 128) {
    return NextResponse.json(
      { ok: false, error: "Valid artifact id or SHA-256 hash (?id=...) is required." },
      { status: 400, headers: rlHeaders }
    );
  }
  const projectId = (req.nextUrl.searchParams.get("project_id") || "").trim();
  const supabase = getServerSupabase();

  if (!supabase) {
    return NextResponse.json(
      { ok: false, error: "Supabase verification node unavailable" },
      { status: 503, headers: rlHeaders }
    );
  }

  // Require >= 12 hex chars for hash prefix lookup to prevent short-prefix scraping
  const isHexHash = /^[a-f0-9]{12,64}$/i.test(rawId);

  try {
    let ledgerMatch: Record<string, unknown> | null = null;
    let fieldMatch: Record<string, unknown> | null = null;
    let gateMatch: Record<string, unknown> | null = null;

    if (isHexHash) {
      const prefix = rawId.toLowerCase();
      const [ledgerRes, fieldRes, gateHashRes] = await Promise.all([
        supabase
          .from("section_65b_audit_ledger")
          .select(LEDGER_PUBLIC_COLS)
          .ilike("merkle_root_hash", `${prefix}%`)
          .order("timestamp", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("field_grounding_logs")
          .select(FIELD_PUBLIC_COLS)
          .ilike("canonical_65b_sha256", `${prefix}%`)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("ncr_escrow_gates")
          .select(GATE_PUBLIC_COLS)
          .ilike("remediation_65b_hash", `${prefix}%`)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      ledgerMatch = (ledgerRes.data as Record<string, unknown> | null) || null;
      fieldMatch = (fieldRes.data as Record<string, unknown> | null) || null;
      gateMatch = (gateHashRes.data as Record<string, unknown> | null) || null;
    } else if (/^[A-Z0-9][A-Z0-9._-]{3,63}$/i.test(rawId)) {
      let gateQuery = supabase
        .from("ncr_escrow_gates")
        .select(GATE_PUBLIC_COLS)
        .eq("ncr_id", rawId)
        .order("updated_at", { ascending: false })
        .limit(1);

      if (projectId) {
        gateQuery = gateQuery.eq("project_id", projectId);
      }

      const { data: gData } = await gateQuery.maybeSingle();
      gateMatch = (gData as Record<string, unknown> | null) || null;
    }

    // Strict zero-fallback policy: if no exact artifact or hash matched, NEVER dump latest project rows
    const directVerified = Boolean(gateMatch || ledgerMatch || fieldMatch);
    const resolvedProjectId = directVerified
      ? ((gateMatch?.project_id ||
          ledgerMatch?.project_id ||
          fieldMatch?.project_id ||
          null) as string | null)
      : null;

    // Attach latest ledger block ONLY when a direct artifact verified cleanly
    if (directVerified && !ledgerMatch && resolvedProjectId) {
      const { data: recentLedger } = await supabase
        .from("section_65b_audit_ledger")
        .select(LEDGER_PUBLIC_COLS)
        .eq("project_id", resolvedProjectId)
        .order("timestamp", { ascending: false })
        .limit(1)
        .maybeSingle();
      ledgerMatch = (recentLedger as Record<string, unknown> | null) || null;
    }

    return NextResponse.json(
      {
        ok: true,
        verified: directVerified,
        queriedArtifactId: rawId,
        projectId: resolvedProjectId,
        immutabilityEnforced: true,
        statutoryBasis: "Bharatiya Sakshya Adhiniyam 2023 Sec. 63 / Indian Evidence Act BSA Sec 63",
        gate: gateMatch,
        ledgerBlock: ledgerMatch,
        fieldRecord: fieldMatch,
        verifiedAtIso: new Date().toISOString(),
      },
      { headers: rlHeaders }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Verification query failed";
    console.error("[verify-artifact] Error:", msg);
    return NextResponse.json(
      { ok: false, error: msg },
      { status: 500, headers: rlHeaders }
    );
  }
}
