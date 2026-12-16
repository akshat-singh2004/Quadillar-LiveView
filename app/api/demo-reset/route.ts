import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import { verifyServerSecret } from "@/lib/server/security";
import { VANGUARD_GENOME } from "@/lib/project/vanguardGenome";

export const runtime = "nodejs";

const getServerSupabase = getSupabaseAdmin;

export async function POST(req: Request) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { ok: false, code: "DEMO_ENDPOINT_DISABLED_IN_PRODUCTION", error: "Demo reset and fixture seeding endpoints are permanently disabled in production." },
      { status: 403 }
    );
  }
  const auth = verifyServerSecret(req, "ADMIN_API_SECRET", { allowPublicDemoResetHeader: true });
  if (!auth.allowed) {
    return NextResponse.json({ error: auth.reason || "Unauthorized demo reset request" }, { status: 401 });
  }
  const now = new Date().toISOString();
  const supabase = getServerSupabase();

  if (supabase) {
    try {
      await supabase.from("field_grounding_logs").delete().neq("id", "__keep_none__");
      await supabase.from("ncr_escrow_gates").upsert(
        {
          ncr_id: "NCR-2026-STR-042",
          project_id: VANGUARD_GENOME.projectId,
          bim_zone_id: "BIT-4-TG03",
          bit_id: "BIT-4",
          structural_element: "Tower A / BIT-4 – Level 3 Transfer Girder (M50)",
          concrete_grade: "M50",
          is_code_clause: "IS 456:2000 Cl. 17.4.3",
          gate_status: "LOCKED",
          withholding_lien_inr: 450000,
          blocking_reason:
            "28-day concrete cube compressive strength 41.2 MPa (< 46.0 MPa IS 456 acceptance) + post-deshuttering honeycombing on Primary Structural Girder.",
          core_readings_mpa: null,
          verified_mean_mpa: null,
          lab_certificate_ref: null,
          remediation_65b_hash: null,
          updated_at: now,
        },
        { onConflict: "ncr_id" }
      );
    } catch (err) { console.warn("[demo-reset] non-fatal error:", err instanceof Error ? err.message : String(err)); }
  }

  return NextResponse.json({ ok: true, reset_at: now });
}
