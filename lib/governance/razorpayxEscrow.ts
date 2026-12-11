import crypto from "node:crypto";

export interface EscrowPayoutGateInput {
  projectId: string;
  milestoneId: string;
  milestoneLabel: string;
  contractorName: string;
  fundAccountId: string; // RazorpayX fund_account_id (e.g. fa_xxxx)
  amountInr: number;
  mode?: "IMPS" | "NEFT" | "RTGS" | "UPI";
  gateStatus: "LOCKED" | "CLEARED";
  withholdingLienInr: number;
  openNcrIds: string[];
  evidenceSha256: string;
  rfc3161TokenSha256?: string | null;
}

export interface EscrowDisbursementReceipt {
  ok: boolean;
  timestampUtc: string;
  decision: "BLOCKED_BY_ESCROW_GATE" | "DISBURSED_LIVE_RAZORPAYX" | "DISBURSED_SANDBOX_SIMULATED" | "PROVIDER_ERROR";
  executionMode: "LIVE_RAZORPAYX" | "SANDBOX_SIMULATED" | "BLOCKED";
  projectId: string;
  milestoneId: string;
  milestoneLabel: string;
  contractorName: string;
  amountInr: number;
  amountPaise: number;
  withholdingLienInr: number;
  idempotencyKey: string;
  payoutId: string | null;
  utr: string | null;
  blockingReasons: string[];
  evidenceSha256: string;
  rfc3161TokenSha256: string | null;
  auditReceiptSha256: string;
}

function sealReceipt(base: Omit<EscrowDisbursementReceipt, "auditReceiptSha256">): EscrowDisbursementReceipt {
  const auditReceiptSha256 = crypto
    .createHash("sha256")
    .update(JSON.stringify(base))
    .digest("hex");
  return { ...base, auditReceiptSha256 };
}

export async function executeGovernedRazorpayXPayout(
  input: EscrowPayoutGateInput
): Promise<EscrowDisbursementReceipt> {
  const nowIso = new Date().toISOString();
  const amountInr = Number(input.amountInr);
  const amountPaise = Math.round(amountInr * 100);
  const idempotencyKey = crypto
    .createHash("sha256")
    .update(`${input.projectId}:${input.milestoneId}:${input.fundAccountId}:${amountPaise}:${input.evidenceSha256}`)
    .digest("hex")
    .slice(0, 32);

  // Fail-Closed Financial Governance Pre-Flight Checks
  const blockingReasons: string[] = [];
  if (!Number.isFinite(amountInr) || amountPaise < 100) {
    blockingReasons.push("Disbursement amount must be at least INR 1.00 (100 paise RazorpayX minimum).");
  }
  if (!Number.isSafeInteger(amountPaise) || amountInr > 500_000_000) {
    blockingReasons.push("Disbursement exceeds INR 50 Cr single-tranche escrow ceiling or safe-integer bounds.");
  }
  if (!/^fa_[a-zA-Z0-9_]{6,}$/.test(input.fundAccountId || "")) {
    blockingReasons.push("Invalid or missing RazorpayX fundAccountId (must match fa_xxxxxx format).");
  }
  if (input.gateStatus !== "CLEARED") {
    blockingReasons.push(`Escrow gate is ${input.gateStatus}; milestone cannot disburse until remediated and CLEARED.`);
  }
  if (!Number.isFinite(input.withholdingLienInr) || input.withholdingLienInr < 0) {
    blockingReasons.push("Invalid negative or non-finite withholdingLienInr value.");
  } else if (input.withholdingLienInr > 0) {
    blockingReasons.push(`Active withholding lien of INR ${input.withholdingLienInr.toLocaleString("en-IN")} blocks payout.`);
  }
  if (input.openNcrIds.length > 0) {
    blockingReasons.push(`Open NCR hold(s) active: ${input.openNcrIds.join(", ")}.`);
  }
  if (!/^[0-9a-f]{64}$/i.test(input.evidenceSha256 || "") || /^0{64}$/.test(input.evidenceSha256 || "")) {
    blockingReasons.push("Missing or all-zero dummy SHA-256 verification digest (BSA Sec. 63 / IS 456 audit required).");
  }

  if (blockingReasons.length > 0) {
    return sealReceipt({
      ok: false,
      timestampUtc: nowIso,
      decision: "BLOCKED_BY_ESCROW_GATE",
      executionMode: "BLOCKED",
      projectId: input.projectId,
      milestoneId: input.milestoneId,
      milestoneLabel: input.milestoneLabel,
      contractorName: input.contractorName,
      amountInr,
      amountPaise,
      withholdingLienInr: input.withholdingLienInr,
      idempotencyKey,
      payoutId: null,
      utr: null,
      blockingReasons,
      evidenceSha256: input.evidenceSha256,
      rfc3161TokenSha256: input.rfc3161TokenSha256 ?? null,
    });
  }

  const keyId = process.env.RAZORPAYX_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAYX_KEY_SECRET?.trim();
  const accountNumber = process.env.RAZORPAYX_ACCOUNT_NUMBER?.trim();

  // Live RazorpayX Payouts API if credentials are configured in .env.local
  if (keyId && keySecret && accountNumber) {
    try {
      const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
      const res = await fetch("https://api.razorpay.com/v1/payouts", {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/json",
          "X-Payout-Idempotency": idempotencyKey,
        },
        body: JSON.stringify({
          account_number: accountNumber,
          fund_account_id: input.fundAccountId,
          amount: amountPaise,
          currency: "INR",
          mode: input.mode || "NEFT",
          purpose: "vendor_bill",
          queue_if_low_balance: true,
          reference_id: `${input.projectId}-${input.milestoneId}`.slice(0, 40),
          narration: `Quadillar ${input.milestoneLabel}`.slice(0, 30),
          notes: {
            project_id: input.projectId,
            milestone_id: input.milestoneId,
            evidence_sha256: input.evidenceSha256,
            rfc3161_token_sha256: input.rfc3161TokenSha256 || "NONE",
          },
        }),
      });

      const data = (await res.json()) as {
        id?: string;
        utr?: string | null;
        error?: { description?: string };
      };

      if (!res.ok) {
        return sealReceipt({
          ok: false,
          timestampUtc: nowIso,
          decision: "PROVIDER_ERROR",
          executionMode: "LIVE_RAZORPAYX",
          projectId: input.projectId,
          milestoneId: input.milestoneId,
          milestoneLabel: input.milestoneLabel,
          contractorName: input.contractorName,
          amountInr,
          amountPaise,
          withholdingLienInr: 0,
          idempotencyKey,
          payoutId: null,
          utr: null,
          blockingReasons: [data?.error?.description || `RazorpayX HTTP ${res.status}`],
          evidenceSha256: input.evidenceSha256,
          rfc3161TokenSha256: input.rfc3161TokenSha256 ?? null,
        });
      }

      return sealReceipt({
        ok: true,
        timestampUtc: nowIso,
        decision: "DISBURSED_LIVE_RAZORPAYX",
        executionMode: "LIVE_RAZORPAYX",
        projectId: input.projectId,
        milestoneId: input.milestoneId,
        milestoneLabel: input.milestoneLabel,
        contractorName: input.contractorName,
        amountInr,
        amountPaise,
        withholdingLienInr: 0,
        idempotencyKey,
        payoutId: data.id || null,
        utr: data.utr || null,
        blockingReasons: [],
        evidenceSha256: input.evidenceSha256,
        rfc3161TokenSha256: input.rfc3161TokenSha256 ?? null,
      });
    } catch (err) {
      return sealReceipt({
        ok: false,
        timestampUtc: nowIso,
        decision: "PROVIDER_ERROR",
        executionMode: "LIVE_RAZORPAYX",
        projectId: input.projectId,
        milestoneId: input.milestoneId,
        milestoneLabel: input.milestoneLabel,
        contractorName: input.contractorName,
        amountInr,
        amountPaise,
        withholdingLienInr: 0,
        idempotencyKey,
        payoutId: null,
        utr: null,
        blockingReasons: [err instanceof Error ? err.message : "RazorpayX network error"],
        evidenceSha256: input.evidenceSha256,
        rfc3161TokenSha256: input.rfc3161TokenSha256 ?? null,
      });
    }
  }

  // Deterministic Sandbox Mode (when RAZORPAYX_* env vars are not yet provisioned)
  const simPayoutId = `pout_sim_${idempotencyKey.slice(0, 14)}`;
  const simUtr = `QDLX${nowIso.slice(2, 10).replace(/-/g, "")}${idempotencyKey.slice(0, 8).toUpperCase()}`;

  return sealReceipt({
    ok: true,
    timestampUtc: nowIso,
    decision: "DISBURSED_SANDBOX_SIMULATED",
    executionMode: "SANDBOX_SIMULATED",
    projectId: input.projectId,
    milestoneId: input.milestoneId,
    milestoneLabel: input.milestoneLabel,
    contractorName: input.contractorName,
    amountInr,
    amountPaise,
    withholdingLienInr: 0,
    idempotencyKey,
    payoutId: simPayoutId,
    utr: simUtr,
    blockingReasons: [],
    evidenceSha256: input.evidenceSha256,
    rfc3161TokenSha256: input.rfc3161TokenSha256 ?? null,
  });
}
