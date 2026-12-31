import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import { loadProjectLedgerSnapshot } from "@/lib/v2/projectLedger";
import { buildRaBillTallyXml } from "@/lib/v2/ledgerExporters";
import type { RaBillCascadeResult } from "@/lib/v2/cpwdBillingEngine";
import {
  buildTallyLedgerMasterRequestXml,
  buildTallyVoucherPushEnvelope,
  parseTallyLedgerMasters,
  parseTallyPushResponse,
  validateTallyEndpointUrl,
  verifyTallyVoucherBalance,
} from "@/lib/v2/tallyPrimeConnector";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_ROLES = new Set(["QS_FINANCE", "CONTRACTOR", "SEOR", "ARCHITECT"]);

export async function GET(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project session required for TallyPrime sync." },
      { status: 401 }
    );
  }
  return NextResponse.json(
    {
      ok: true,
      projectId: session.projectId,
      role: session.role,
      defaultPort: 9000,
      relayScript: "scripts/edge/tally-prime-bridge.mjs",
      supportedActions: ["verify-xml", "pull-ledgers", "push-voucher"],
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project session required for TallyPrime sync." },
      { status: 401 }
    );
  }
  if (!ALLOWED_ROLES.has(session.role)) {
    return NextResponse.json(
      {
        ok: false,
        code: "TALLY_SYNC_FORBIDDEN",
        error: `Role '${session.role}' cannot execute TallyPrime ERP postings. Restricted to QS/Commercial & technical leads.`,
      },
      { status: 403 }
    );
  }

  const parsed = await parseJsonObject(req);
  if (!parsed.ok) return parsed.response;

  const action = String(parsed.data.action || "verify-xml").trim();
  const companyName = typeof parsed.data.companyName === "string" ? parsed.data.companyName.trim() : "";
  const entryId = typeof parsed.data.entryId === "string" ? parsed.data.entryId.trim() : "";
  const rawXmlInput = typeof parsed.data.xml === "string" ? parsed.data.xml.trim() : "";
  const gatewayUrl = typeof parsed.data.gatewayUrl === "string" ? parsed.data.gatewayUrl.trim() : "http://127.0.0.1:9000";

  try {
    let resolvedXml = rawXmlInput;
    if (!resolvedXml && entryId) {
      const { snapshot } = await loadProjectLedgerSnapshot(session.projectId);
      const entry = snapshot.entries.find((e) => e.entryId === entryId && e.entryType === "RA_BILL");
      if (!entry) {
        return NextResponse.json(
          { ok: false, error: `Certified RA_BILL ledger entry '${entryId}' not found in project ${session.projectId}.` },
          { status: 404 }
        );
      }
      const rawPayload = entry.payload as unknown as Record<string, unknown> | undefined;
      const bill = (
        rawPayload && "bill" in rawPayload && rawPayload.bill ? rawPayload.bill : entry.payload
      ) as RaBillCascadeResult | undefined;
      if (!bill) {
        return NextResponse.json({ ok: false, error: "Ledger entry missing RA Bill payload." }, { status: 400 });
      }
      const built = buildRaBillTallyXml(bill, {
        projectId: entry.projectId,
        entryId: entry.entryId,
        seq: entry.seq,
        recordedAt: entry.recordedAt,
        recordedByRole: entry.recordedByRole,
        prevChainSha256: entry.prevChainSha256,
        chainSha256: entry.chainSha256,
        interlockSummary: entry.interlockSummary,
      });
      resolvedXml = built.xml;
    }

    if (action === "verify-xml") {
      if (!resolvedXml) {
        return NextResponse.json({ ok: false, error: "Provide an entryId or Tally XML payload to verify." }, { status: 400 });
      }
      const envelope = buildTallyVoucherPushEnvelope(resolvedXml, companyName);
      const check = verifyTallyVoucherBalance(envelope);
      return NextResponse.json({
        ok: check.balanced,
        action: "verify-xml",
        balance: check,
        envelopeXml: envelope,
      });
    }

    const endpoint = validateTallyEndpointUrl(gatewayUrl);
    if (!endpoint.ok) {
      return NextResponse.json({ ok: false, error: endpoint.reason }, { status: 400 });
    }

    if (action === "pull-ledgers") {
      const reqXml = buildTallyLedgerMasterRequestXml(companyName);
      const res = await fetch(endpoint.normalizedUrl, {
        method: "POST",
        headers: { "Content-Type": "application/xml" },
        body: reqXml,
        signal: AbortSignal.timeout(7000),
      });
      const responseXml = await res.text();
      const { ok: mastersOk, ...mastersRest } = parseTallyLedgerMasters(responseXml, companyName);
      return NextResponse.json({
        ok: res.ok && mastersOk,
        action: "pull-ledgers",
        httpStatus: res.status,
        ...mastersRest,
      });
    }

    if (action === "push-voucher") {
      if (!resolvedXml) {
        return NextResponse.json({ ok: false, error: "Provide an entryId or balanced Tally XML voucher to push." }, { status: 400 });
      }
      const envelope = buildTallyVoucherPushEnvelope(resolvedXml, companyName);
      const check = verifyTallyVoucherBalance(envelope);
      if (!check.balanced) {
        return NextResponse.json(
          {
            ok: false,
            code: "UNBALANCED_TALLY_VOUCHER",
            error: `Refusing to post unbalanced voucher (Dr ₹${check.debitTotalInr} vs Cr ₹${check.creditTotalInr}, drift ₹${check.netDriftInr}).`,
            balance: check,
          },
          { status: 422 }
        );
      }
      const res = await fetch(endpoint.normalizedUrl, {
        method: "POST",
        headers: { "Content-Type": "application/xml" },
        body: envelope,
        signal: AbortSignal.timeout(8000),
      });
      const responseXml = await res.text();
      const receipt = parseTallyPushResponse(responseXml);
      return NextResponse.json(
        {
          ok: res.ok && receipt.ok,
          action: "push-voucher",
          httpStatus: res.status,
          balance: check,
          receipt,
        },
        { status: res.ok && receipt.ok ? 200 : 502 }
      );
    }

    return NextResponse.json({ ok: false, error: `Unsupported action '${action}'.` }, { status: 400 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to reach TallyPrime XML-over-HTTP gateway.";
    return NextResponse.json(
      {
        ok: false,
        code: "TALLY_GATEWAY_UNREACHABLE",
        error: `Could not reach ${gatewayUrl} (${msg}). If TallyPrime runs on a local Windows PC behind NAT, run 'node scripts/edge/tally-prime-bridge.mjs' on the accounting workstation.`,
      },
      { status: 502 }
    );
  }
}
