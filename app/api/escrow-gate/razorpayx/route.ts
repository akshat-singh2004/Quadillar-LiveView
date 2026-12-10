import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import {
  EscrowPayoutGateInput,
  executeGovernedRazorpayXPayout,
} from "@/lib/governance/razorpayxEscrow";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<EscrowPayoutGateInput> & {
      enforceSupabaseCheck?: boolean;
    };

    const projectId = String(body.projectId || "vanguard-tower-a").trim();
    const milestoneId = String(body.milestoneId || "MS-04-SLAB").trim();
    const milestoneLabel = String(body.milestoneLabel || "Level 3 Transfer Girder & Core").trim();
    const contractorName = String(body.contractorName || "Anandeshwar Enterprises").trim();
    const fundAccountId = String(body.fundAccountId || "fa_quadillar_demo_001").trim();
    const amountInr = Number(body.amountInr ?? 450000);
    const mode = body.mode === "IMPS" || body.mode === "RTGS" || body.mode === "UPI" ? body.mode : "NEFT";

    let gateStatus: "LOCKED" | "CLEARED" = body.gateStatus === "CLEARED" ? "CLEARED" : "LOCKED";
    let withholdingLienInr = Number(body.withholdingLienInr ?? (gateStatus === "LOCKED" ? 450000 : 0));
    let openNcrIds: string[] = Array.isArray(body.openNcrIds) ? body.openNcrIds.map(String) : [];

    // Optional live Supabase gate override (fail-closed if DB reports an active LOCKED gate)
    const supabase = getSupabaseAdmin();
    if (supabase && body.enforceSupabaseCheck === true) {
      const { data } = await supabase
        .from("ncr_escrow_gates")
        .select("ncr_id, gate_status, withholding_lien_inr")
        .eq("project_id", projectId)
        .eq("gate_status", "LOCKED");

      if (Array.isArray(data) && data.length > 0) {
        gateStatus = "LOCKED";
        withholdingLienInr = data.reduce((sum, r) => sum + Number(r.withholding_lien_inr || 0), 0);
        openNcrIds = Array.from(new Set([...openNcrIds, ...data.map((r) => String(r.ncr_id))]));
      }
    }

    const receipt = await executeGovernedRazorpayXPayout({
      projectId,
      milestoneId,
      milestoneLabel,
      contractorName,
      fundAccountId,
      amountInr,
      mode,
      gateStatus,
      withholdingLienInr,
      openNcrIds,
      evidenceSha256: String(body.evidenceSha256 || ""),
      rfc3161TokenSha256: body.rfc3161TokenSha256 ?? null,
    });

    if (supabase) {
      try {
        await supabase.from("section_65b_audit_ledger").insert({
          project_id: projectId,
          primary_governor: "MIDAS-RAZORPAYX-ESCROW",
          synthesis_report: `[${receipt.decision}] ${milestoneLabel} • INR ${amountInr.toLocaleString("en-IN")} (${receipt.executionMode}) • Payout=${receipt.payoutId || "BLOCKED"}`,
          merkle_root_hash: receipt.auditReceiptSha256,
          timestamp: receipt.timestampUtc,
          notarized_by: "QUADILLAR-ESCROW-ADAPTER",
        });
      } catch {
        // Non-fatal if local Supabase ledger schema differs
      }
    }

    return NextResponse.json(receipt, { status: receipt.ok ? 200 : 409 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "RazorpayX escrow execution failed." },
      { status: 500 }
    );
  }
}
