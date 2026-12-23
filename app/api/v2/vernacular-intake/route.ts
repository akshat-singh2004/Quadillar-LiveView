import { NextRequest, NextResponse } from "next/server";
import { authorizeProjectMemberCapability } from "@/lib/v2/rbacEngine";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import { analyzeFieldIngressSemantic } from "@/lib/v2/semanticFieldIntake";
import {
  computeOfflineCaptureCanonicalHash,
  ingestOfflineFieldBatch,
} from "@/lib/v2/projectLedger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WRITE_ROLES = new Set(["SEOR", "ARCHITECT", "MEP_ENGINEER", "QS_FINANCE", "CONTRACTOR"]);

export async function POST(req: NextRequest) {
  const authz = await authorizeProjectMemberCapability(req, "LOG_FIELD_DPR_WHATSAPP", "VERNACULAR_INTAKE_FORBIDDEN");
  if (!authz.ok) return authz.response;
  const session = authz.authority.session;

  const parsedBody = await parseJsonObject(req);
  if (!parsedBody.ok) return parsedBody.response;

  const text = String(parsedBody.data.text || "").trim();
  const defaultZone = typeof parsedBody.data.defaultZone === "string" ? parsedBody.data.defaultZone : undefined;
  const commitToLedger = parsedBody.data.commitToLedger !== false;
  const clientEventId =
    typeof parsedBody.data.clientEventId === "string" && parsedBody.data.clientEventId.trim().length >= 4
      ? parsedBody.data.clientEventId.trim()
      : `VERN-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  try {
    const parsedUpdate = await analyzeFieldIngressSemantic({ text, defaultZone });
    if (commitToLedger && parsedUpdate.withholdingLienInr > 0 && !authz.authority.effectiveCapabilities.has("ISSUE_NCR_AND_LIEN")) {
      return NextResponse.json(
        { ok: false, code: "LIEN_CAPABILITY_FORBIDDEN", error: "Your account can log field updates, but lacks ISSUE_NCR_AND_LIEN to impose commercial holds." },
        { status: 403 }
      );
    }

    if (!commitToLedger) {
      return NextResponse.json({
        ok: true,
        projectId: session.projectId,
        committed: false,
        parsed: parsedUpdate,
      });
    }

    const capturedAtIso =
      typeof parsedBody.data.capturedAtIso === "string" && parsedBody.data.capturedAtIso.trim()
        ? parsedBody.data.capturedAtIso.trim()
        : new Date().toISOString();

    const clientPayloadSha256 = computeOfflineCaptureCanonicalHash({
      clientEventId,
      captureType: parsedUpdate.captureType,
      capturedAtIso,
      zoneRef: parsedUpdate.zoneRef,
      summary: parsedUpdate.normalizedSummary,
      withholdingLienInr: parsedUpdate.withholdingLienInr,
    });

    const metrics: Record<string, string | number | boolean> = {
      detectedLanguage: parsedUpdate.detectedLanguage,
      severity: parsedUpdate.severity,
      indianCodeRef: parsedUpdate.indianCodeRef,
      confidenceScore: parsedUpdate.confidenceScore,
      scopeClassification: parsedUpdate.scopeClassification || "IN_SCOPE",
      ingressMode: parsedUpdate.ingressMode || "DETERMINISTIC_OFFLINE_FALLBACK",
      rippleTargets: (parsedUpdate.rippleTargets || []).join(","),
    };
    if (parsedUpdate.workforceCount !== null) metrics.workforceCount = parsedUpdate.workforceCount;
    if (parsedUpdate.measuredQty !== null) metrics.measuredQty = parsedUpdate.measuredQty;
    if (parsedUpdate.measuredUnit) metrics.measuredUnit = parsedUpdate.measuredUnit;
    if (parsedUpdate.boqCodeHint) metrics.boqCodeHint = parsedUpdate.boqCodeHint;

    const syncResult = await ingestOfflineFieldBatch({
      projectId: session.projectId,
      actorId: session.actorId,
      actorRole: session.role,
      events: [
        {
          clientEventId,
          captureType: parsedUpdate.captureType,
          capturedAtIso,
          zoneRef: parsedUpdate.zoneRef,
          summary: parsedUpdate.normalizedSummary,
          metrics,
          withholdingLienInr: parsedUpdate.withholdingLienInr,
          deviceId: String(parsedBody.data.channel || "WHATSAPP-HINGLISH-INTAKE").slice(0, 64),
          clientPayloadSha256,
        },
      ],
    });

    return NextResponse.json({
      ok: true,
      projectId: session.projectId,
      committed: true,
      parsed: parsedUpdate,
      sync: syncResult,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Vernacular intake failed." },
      { status: 400 }
    );
  }
}
