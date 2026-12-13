import { NextRequest, NextResponse } from "next/server";
import { readV2SessionFromRequest } from "@/lib/v2/sessionAuth";
import { getLedgerEntryById } from "@/lib/v2/projectLedger";
import { buildRaBillPdf, buildRaBillTallyXml, buildRaBillXlsx } from "@/lib/v2/ledgerExporters";
import type { RaBillCascadeResult } from "@/lib/v2/cpwdBillingEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { ok: false, code: "SESSION_REQUIRED", error: "Active project session required to download ledger exports." },
      { status: 401 }
    );
  }

  const entryId = (req.nextUrl.searchParams.get("entryId") || "").trim();
  const format = (req.nextUrl.searchParams.get("format") || "pdf").trim().toLowerCase();
  if (!entryId) {
    return NextResponse.json({ ok: false, error: "Query parameter 'entryId' is required." }, { status: 400 });
  }

  const entry = await getLedgerEntryById(session.projectId, entryId);
  if (!entry) {
    return NextResponse.json({ ok: false, error: `Ledger entry '${entryId}' not found for active project.` }, { status: 404 });
  }
  if (entry.entryType !== "RA_BILL") {
    return NextResponse.json(
      { ok: false, error: `Export currently supports RA_BILL entries (found '${entry.entryType}').` },
      { status: 400 }
    );
  }

  const bill = entry.payload as RaBillCascadeResult;
  const meta = {
    projectId: entry.projectId,
    entryId: entry.entryId,
    seq: entry.seq,
    recordedAt: entry.recordedAt,
    recordedByRole: entry.recordedByRole,
    prevChainSha256: entry.prevChainSha256,
    chainSha256: entry.chainSha256,
    interlockSummary: entry.interlockSummary,
  };
  const safeName = `${entry.projectId}-${bill.raBillNumber}`.replace(/[^a-zA-Z0-9._-]/g, "_");

  if (format === "pdf") {
    const pdfBuf = buildRaBillPdf(bill, meta);
    return new NextResponse(new Uint8Array(pdfBuf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeName}-BSA63.pdf"`,
        "X-Quadillar-Chain-SHA256": entry.chainSha256,
        "Cache-Control": "no-store",
      },
    });
  }

  if (format === "xlsx") {
    const xlsxBuf = buildRaBillXlsx(bill, meta);
    return new NextResponse(new Uint8Array(xlsxBuf), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${safeName}-eMB.xlsx"`,
        "X-Quadillar-Chain-SHA256": entry.chainSha256,
        "Cache-Control": "no-store",
      },
    });
  }

  if (format === "tally-xml" || format === "tally") {
    const tally = buildRaBillTallyXml(bill, meta);
    return new NextResponse(tally.xml, {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeName}-TallyPrime.xml"`,
        "X-Tally-Balanced": String(tally.balanced),
        "X-Tally-Debit-INR": String(tally.totalDebitInr),
        "X-Tally-Credit-INR": String(tally.totalCreditInr),
        "X-Quadillar-Chain-SHA256": entry.chainSha256,
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.json({ ok: false, error: "Unsupported format. Use pdf, xlsx, or tally-xml." }, { status: 400 });
}
