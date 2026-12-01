import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { jsonError, jsonOk, readJsonBody } from "@/lib/server/http";
import { PHYSICAL_BOUNDS } from "@/lib/domain/signalTriage";
import {
  authorizeOperatorAction,
  buildRateLimitHeaders,
  checkRateLimit,
  extractClientIp,
  rateLimitExceededResponse,
} from "@/lib/server/securityGuard";
import {
  formatStampedActor,
  getAuthPolicySummary,
  resolveOperatorIdentity,
  type ResolvedOperatorIdentity,
} from "@/lib/server/authSession";
import {
  VERNACULAR_FIELD_PRESETS,
  evaluateVernacularGrounding,
} from "@/lib/domain/vernacularGroundingEngine";
import {
  extractVernacularFieldReport,
  getVernacularExtractorStatus,
} from "@/lib/server/vernacularExtractor";
import {
  getPortfolioProjectBaseline,
  resolvePortfolioProject,
} from "@/lib/domain/portfolioRegistry";
import { ingestFieldEvidencePacket } from "@/lib/repositories/fieldEvidenceRepo";
import { appendGovernorEvent } from "@/lib/repositories/eventLedgerRepo";
import { EXTREME_TG03_FIXTURE } from "@/lib/engines/molecularGovernor";
import { getGovernorState, saveGovernorState } from "@/lib/repositories/governorRepo";
import { evaluateWindLatch } from "@/lib/server/windLatchStore";
import { syncMilestoneFromVoiceGrounding, type MilestoneSyncResult } from "@/lib/server/milestoneVoiceSync";

function extractSpokenWindSpeedMs(text: string): number | undefined {
  const t = text || "";
  const msMatch = t.match(/(?:wind|hawa|gust|anemometer|हवा)[^\d.;\n]{0,20}(\d+(?:\.\d+)?)\s*(?:m\/?s|mps)/i)
    || t.match(/(\d+(?:\.\d+)?)\s*(?:m\/?s|mps)/i);
  if (msMatch) return Number(msMatch[1]);
  const kmhMatch = t.match(/(?:wind|hawa|gust|हवा)[^\d.;\n]{0,20}(\d+(?:\.\d+)?)\s*(?:km\/?h|kmph)/i);
  if (kmhMatch) return Math.round((Number(kmhMatch[1]) / 3.6) * 10) / 10;
  if (/(?:hawa\s*tez|tez\s*hawa|aandhi|toofan|crane\s*roko|crane\s*band|wind\s*lockout|आंधी|तेज़\s*हवा|क्रेन\s*रोको)/i.test(t)) {
    return 19.2;
  }
  return undefined;
}

export const dynamic = "force-dynamic";

const GROUNDING_RATE_POLICY = {
  bucket: "vernacular_field_ground",
  limit: 20,
  windowSec: 60,
};

export async function GET() {
  return jsonOk({
    ok: true,
    service: "quadillar-vernacular-to-bim-grounding",
    authPolicy: getAuthPolicySummary(),
    ...getVernacularExtractorStatus(),
    rateLimitPolicy: GROUNDING_RATE_POLICY,
    presets: VERNACULAR_FIELD_PRESETS,
  });
}

export async function POST(req: NextRequest) {
  const rl = await checkRateLimit(extractClientIp(req), GROUNDING_RATE_POLICY);
  if (!rl.allowed) return rateLimitExceededResponse(rl);
  const rlHeaders = buildRateLimitHeaders(rl);

  const body = await readJsonBody<{
    projectId?: string;
    transcript?: string;
    presetId?: string;
    challanImageDataUrl?: string | null;
    audioDataUrl?: string | null;
    commitToLedger?: boolean;
    useAi?: boolean;
    role?: string;
    pin?: string;
    actor?: string;
  }>(req);

  if (!body) {
    return jsonError("Invalid JSON request body.", 400);
  }

  let effectiveTranscript = (body.transcript || "").trim();
  if (!effectiveTranscript && body.presetId) {
    const preset = VERNACULAR_FIELD_PRESETS.find((p) => p.presetId === body.presetId);
    if (preset) effectiveTranscript = preset.transcript;
  }

  if (!effectiveTranscript && !body.challanImageDataUrl && !body.audioDataUrl) {
    return jsonError(
      "Provide a Hindi/Hinglish/English 'transcript', 'presetId', 'challanImageDataUrl', or 'audioDataUrl'.",
      400
    );
  }

  if (effectiveTranscript.length > PHYSICAL_BOUNDS.MAX_TRANSCRIPT_CHARS) {
    return jsonOk(
      {
        ok: false,
        quarantined: true,
        error: `Transcript exceeds maximum ${PHYSICAL_BOUNDS.MAX_TRANSCRIPT_CHARS} character limit (${effectiveTranscript.length} chars received).`,
      },
      413,
      rlHeaders
    );
  }

  const commitToLedger = body.commitToLedger === true;
  let resolvedIdentity: ResolvedOperatorIdentity | null = null;
  let operatorRole: string = "PREVIEW_MODE";

  if (commitToLedger) {
    const fallbackRole = req.headers.get("x-operator-role") || body.role || "SITE_ENGINEER";
    const suppliedPin =
      req.headers.get("x-operator-pin") ||
      req.headers.get("x-director-pin") ||
      body.pin;

    const identity = await resolveOperatorIdentity(req, fallbackRole);
    if (!identity.ok) {
      return jsonOk(
        { ok: false, code: identity.code, error: identity.error },
        identity.httpStatus,
        rlHeaders
      );
    }

    const authN = authorizeOperatorAction({
      role: identity.role,
      suppliedPin,
      actionType: null,
    });
    if (!authN.authorized) {
      return jsonOk(
        {
          ok: false,
          error: authN.reason || "Operator PIN required to seal field grounding.",
          role: identity.role,
          authSource: identity.authSource,
        },
        authN.httpStatus,
        rlHeaders
      );
    }
    if (identity.role === "AUDITOR") {
      return jsonOk(
        {
          ok: false,
          rbacDenied: true,
          role: "AUDITOR",
          authSource: identity.authSource,
          error: "RBAC FORBIDDEN: Role AUDITOR is read-only and cannot commit vernacular records to the ledger.",
        },
        403,
        rlHeaders
      );
    }
    resolvedIdentity = identity;
    operatorRole = identity.role;
  }

  const project = resolvePortfolioProject(body.projectId);
  const baseline = getPortfolioProjectBaseline(project.projectId);

  const extracted = await extractVernacularFieldReport({
    transcript: effectiveTranscript,
    challanImageDataUrl: body.challanImageDataUrl,
    audioDataUrl: body.audioDataUrl,
    projectId: project.projectId,
    defaultZoneId: baseline.input.zoneId,
    useAi: body.useAi,
  });

  const grounded = evaluateVernacularGrounding({
    projectId: project.projectId,
    extraction: extracted.extraction,
    extractorMode: extracted.extractorMode,
    modelUsed: extracted.modelUsed,
  });

  let evidenceReceipt: {
    id: string;
    sha256: string;
    mediaStorageMode: string;
    mediaUrl: string | null;
    storageMode: string;
  } | null = null;

  let backendSync: {
    updated: boolean;
    action: string;
    storageMode?: string;
    revision?: number;
    snapshotHttpStatus?: number;
    frozenInr?: number;
    windLatchActive: boolean;
    latchedWindMs: number;
    reason?: string;
  } | null = null;

  let milestoneSync: MilestoneSyncResult | null = null;

  let ledgerReceipt: {
    seq: number;
    chainHash: string;
    storageMode: string;
    eventType: string;
  } | null = null;

  if (commitToLedger && resolvedIdentity) {
    const nowIso = new Date().toISOString();
    const evidenceHash = crypto
      .createHash("sha256")
      .update(
        JSON.stringify({
          projectId: project.projectId,
          transcript: effectiveTranscript,
          challanNo: grounded.extraction.challanNo,
          zoneId: grounded.ifcRecord.zoneId,
          ts: nowIso,
          hasImage: Boolean(body.challanImageDataUrl),
        })
      )
      .digest("hex");

    if (body.challanImageDataUrl) {
      const stored = await ingestFieldEvidencePacket({
        id: `VERN-${Date.now()}`,
        projectId: project.projectId,
        recordedAtUtc: nowIso,
        zoneId: grounded.ifcRecord.zoneId,
        bimGlobalId: grounded.ifcRecord.globalId,
        noteText: grounded.extraction.englishSummary,
        sha256: evidenceHash,
        bandwidthProfile: "field_grounding",
        thumbDataUrl: body.challanImageDataUrl,
      });
      evidenceReceipt = {
        id: stored.id,
        sha256: stored.sha256,
        mediaStorageMode: stored.mediaStorageMode,
        mediaUrl: stored.mediaUrl,
        storageMode: stored.storageMode,
      };
    }

    const stampedActor = formatStampedActor(resolvedIdentity, body.actor, "Field Grounding");
    const appended = await appendGovernorEvent({
      projectId: project.projectId,
      eventType: "VERNACULAR_GROUNDING",
      actor: stampedActor,
      source: "/api/field/ground",
      mode: grounded.ifcRecord.complianceStatus,
      httpStatus: grounded.triangulation.httpStatus,
      frozenInr: grounded.triangulation.recommendedEscrowHoldInr,
      netReleaseInr: 0,
      violationCount: grounded.triangulation.discrepancies.length,
      diffJson: {
        authSource: resolvedIdentity.authSource,
        roleSource: resolvedIdentity.roleSource,
        userId: resolvedIdentity.userId,
        userEmail: resolvedIdentity.email,
        detectedLanguage: grounded.extraction.detectedLanguage,
        extractorMode: grounded.extractorMode,
        modelUsed: grounded.modelUsed,
        ifcClass: grounded.ifcRecord.ifcClass,
        bimGlobalId: grounded.ifcRecord.globalId,
        zoneId: grounded.ifcRecord.zoneId,
        challanNo: grounded.extraction.challanNo,
        trustScorePct: grounded.triangulation.trustScorePct,
        discrepancyCodes: grounded.ifcRecord.discrepancyCodes,
        evidenceUrl: evidenceReceipt?.mediaUrl ?? null,
      },
      snapshotHash: evidenceHash,
    });

    ledgerReceipt = {
      seq: appended.event.seq,
      chainHash: appended.event.chainHash,
      storageMode: appended.storageMode,
      eventType: appended.event.eventType,
    };

    // Fail-safe backend dispatch: auto-freeze escrow & trip crane wind latch on hazards,
    // never auto-release money or clear safety interlocks from voice alone.
    const spokenWindMs = extractSpokenWindSpeedMs(effectiveTranscript);
    const windEval = evaluateWindLatch(project.projectId, spokenWindMs, false);
    const shouldEscalate =
      grounded.triangulation.httpStatus === 422 || windEval.latch.active;

    if (shouldEscalate) {
      const currentGov = await getGovernorState(project.projectId);
      const nextWindMs = Math.max(
        Number(currentGov.input.windSpeedMs || 0),
        Number(windEval.effectiveWindMs || 0),
        windEval.latch.active ? 19.2 : EXTREME_TG03_FIXTURE.windSpeedMs
      );
      const savedGov = await saveGovernorState({
        projectId: project.projectId,
        mode: "stress-test",
        revision: Date.now(),
        input: {
          ...EXTREME_TG03_FIXTURE,
          projectId: project.projectId,
          zoneId: grounded.ifcRecord.zoneId,
          windSpeedMs: nextWindMs,
        },
      });
      backendSync = {
        updated: true,
        action: windEval.latch.active
          ? "AUTO_CRANE_LOCKOUT_AND_ESCROW_HOLD"
          : "AUTO_ESCROW_HOLD_422",
        storageMode: savedGov.storageMode,
        revision: savedGov.revision,
        snapshotHttpStatus: savedGov.snapshot.escrow.httpStatus,
        frozenInr: savedGov.snapshot.escrow.frozenInr,
        windLatchActive: windEval.latch.active,
        latchedWindMs: windEval.latch.latchedPeakWindMs,
      };
    } else {
      backendSync = {
        updated: false,
        action: "LEDGER_LOGGED_NO_AUTO_RELEASE",
        windLatchActive: windEval.latch.active,
        latchedWindMs: windEval.latch.latchedPeakWindMs,
        reason:
          "Fail-safe policy: voice logs compliant pours to BSA Sec 63 ledger, but never auto-releases active holds or safety latches without Director sign-off.",
      };
    }

    milestoneSync = await syncMilestoneFromVoiceGrounding({
      rawProjectId: String(body.projectId || "GOMTI-NAGAR-PH1-FITOUT"),
      ifcClass: grounded.ifcRecord.ifcClass,
      zoneId: grounded.ifcRecord.zoneId,
      httpStatus: grounded.triangulation.httpStatus,
      recommendedEscrowHoldInr: grounded.triangulation.recommendedEscrowHoldInr,
      discrepancyCodes: grounded.ifcRecord.discrepancyCodes,
      windLatchActive: windEval.latch.active,
      latchedWindMs: windEval.latch.latchedPeakWindMs,
      chainHash: appended.event.chainHash,
    });
  }

  return jsonOk(
    {
      ok: true,
      committed: commitToLedger,
      operatorRole,
      authSource: resolvedIdentity?.authSource ?? "preview_unauthenticated",
      userEmail: resolvedIdentity?.email ?? null,
      projectName: project.name,
      grounded,
      evidenceReceipt,
      ledgerReceipt,
      backendSync,
      milestoneSync,
    },
    commitToLedger ? 201 : 200,
    {
      ...rlHeaders,
      ...(ledgerReceipt ? { "X-BSA-Sec63-Hash": ledgerReceipt.chainHash } : {}),
    }
  );
}
