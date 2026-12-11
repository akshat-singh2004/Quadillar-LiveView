import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import { persistGovernanceEvent } from "@/lib/governance/supabaseGovernanceSink";
import {
  authorizeGateReview,
  buildDefaultStageGates,
  CollaboratorRole,
  formatDualLensGate,
  GATE_AUTHORITY_MATRIX,
  ScaleTier,
  sha256Canonical,
  StageGateRecord,
  validateScaleProof,
} from "@/lib/v2/authorityEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_TIERS: ScaleTier[] = ["HOME_VILLA", "COMMERCIAL_MIDRISE", "MEGA_EPC"];
const VALID_ROLES: CollaboratorRole[] = [
  "HOMEOWNER",
  "ARCHITECT",
  "SEOR",
  "MEP_ENGINEER",
  "QS_FINANCE",
  "CONTRACTOR",
  "SUPERVISOR",
];

async function claimV2DocumentLock(params: {
  namespace: string;
  claimKey: string;
  ownerSignature: string;
  metadata: Record<string, unknown>;
}): Promise<"CLAIMED" | "CONFLICT" | "ERROR"> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return "ERROR";
  const { error } = await supabase.from("v2_document_claims").insert({
    namespace: params.namespace,
    claim_key: params.claimKey.trim().toLowerCase(),
    owner_signature: params.ownerSignature,
    metadata: params.metadata,
  });
  if (!error) return "CLAIMED";
  if (error.code === "23505" || /duplicate key|unique constraint/i.test(error.message || "")) {
    return "CONFLICT";
  }
  return "ERROR";
}

export async function GET(req: NextRequest) {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, error: "Supabase admin unavailable." }, { status: 503 });
  }

  const projectId = (req.nextUrl.searchParams.get("projectId") || "").trim().toLowerCase();
  const actorId = (req.nextUrl.searchParams.get("actorId") || "").trim();
  if (!projectId) {
    const { data: projects, error } = await supabase
      .from("v2_projects")
      .select("project_id, project_name, scale_tier, contract_value_inr, status, created_at")
      .order("created_at", { ascending: false });
    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }
    return NextResponse.json(
      { ok: true, projects: projects || [] },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const [{ data: project }, { data: members }, { data: gates }, { data: drawings }] = await Promise.all([
    supabase.from("v2_projects").select("*").eq("project_id", projectId).maybeSingle(),
    supabase.from("v2_project_members").select("*").eq("project_id", projectId).eq("active", true),
    supabase.from("v2_stage_gates").select("*").eq("project_id", projectId).order("stage_order", { ascending: true }),
    supabase.from("v2_drawing_revisions").select("*").eq("project_id", projectId).order("revision_no", { ascending: false }),
  ]);

  if (!project) {
    return NextResponse.json({ ok: false, error: `v2 project '${projectId}' not found.` }, { status: 404 });
  }

  const member = (members || []).find((m: any) => m.actor_id === actorId);
  const viewerRole: CollaboratorRole = (member?.role as CollaboratorRole) || "HOMEOWNER";

  const formattedGates = ((gates || []) as StageGateRecord[]).map((g) => formatDualLensGate(g, viewerRole));
  const totalProtectedInr = formattedGates.reduce((s, g) => s + (g.laymanView.moneySafeInEscrow ? g.laymanView.moneyProtectedInr : 0), 0);
  const redCount = formattedGates.filter((g) => g.laymanView.trafficLight === "RED").length;
  const greenCount = formattedGates.filter((g) => g.laymanView.trafficLight === "GREEN").length;

  return NextResponse.json({
    ok: true,
    project,
    viewer: {
      actorId: actorId || "anonymous-viewer",
      role: viewerRole,
      lens: viewerRole === "HOMEOWNER" ? "LAYMAN_TRAFFIC_LIGHT" : viewerRole === "CONTRACTOR" || viewerRole === "SUPERVISOR" ? "MOBILE_ACTION_QUEUE" : "PRO_TECHNICAL",
    },
    laymanSummary: {
      overallTrafficLight: redCount > 0 ? "RED" : greenCount === formattedGates.length ? "GREEN" : "AMBER",
      moneySafeInEscrowInr: totalProtectedInr,
      stagesCleared: `${greenCount} of ${formattedGates.length} checks verified`,
      plcOrHardwareRequired: project.scale_tier !== "HOME_VILLA",
    },
    members: members || [],
    activeDrawings: (drawings || []).filter((d: any) => d.status === "ACTIVE_GFC"),
    drawingHistory: drawings || [],
    gates: formattedGates,
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  try {
    const parsed = await parseJsonObject(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ ok: false, error: "Supabase admin unavailable." }, { status: 503 });
    }

    const action = String(body.action || "").trim().toUpperCase();
    const projectId = String(body.projectId || "").trim().toLowerCase();
    if (!projectId) {
      return NextResponse.json({ ok: false, error: "projectId is required." }, { status: 400 });
    }

    // ------------------------------------------------------------------
    // 1) BOOTSTRAP_PROJECT — Create Adaptive Scale Project + Members + Gates
    // ------------------------------------------------------------------
    if (action === "BOOTSTRAP_PROJECT") {
      const scaleTier = String(body.scaleTier || "HOME_VILLA").toUpperCase() as ScaleTier;
      if (!VALID_TIERS.includes(scaleTier)) {
        return NextResponse.json({ ok: false, error: "Invalid scaleTier." }, { status: 400 });
      }
      const projectName = String(body.projectName || `Project ${projectId}`).trim();
      const contractValueInr = Number(body.contractValueInr ?? 0);
      const rawMembers = Array.isArray(body.members) ? body.members : [];
      if (rawMembers.length === 0) {
        return NextResponse.json({ ok: false, error: "Provide at least 1 project member." }, { status: 400 });
      }

      const { error: pErr } = await supabase.from("v2_projects").upsert(
        {
          project_id: projectId,
          project_name: projectName,
          scale_tier: scaleTier,
          contract_value_inr: Number.isFinite(contractValueInr) ? contractValueInr : 0,
          eway_threshold_inr: 50000,
          status: "ACTIVE",
        },
        { onConflict: "project_id" }
      );
      if (pErr) return NextResponse.json({ ok: false, error: pErr.message }, { status: 500 });

      const memberRows = rawMembers.map((m: any) => {
        const role = String(m?.role || "").toUpperCase() as CollaboratorRole;
        if (!VALID_ROLES.includes(role) || !m?.actorId) {
          throw new Error(`Invalid member entry: ${JSON.stringify(m)}`);
        }
        return {
          project_id: projectId,
          actor_id: String(m.actorId).trim(),
          display_name: String(m.displayName || m.actorId).trim(),
          role,
          license_ref: m.licenseRef ? String(m.licenseRef) : null,
          active: true,
        };
      });

      const { error: mErr } = await supabase
        .from("v2_project_members")
        .upsert(memberRows, { onConflict: "project_id,actor_id" });
      if (mErr) return NextResponse.json({ ok: false, error: mErr.message }, { status: 500 });

      const defaultGates = buildDefaultStageGates(projectId, scaleTier, Number.isFinite(contractValueInr) ? contractValueInr : 0);
      const { error: gErr } = await supabase
        .from("v2_stage_gates")
        .upsert(defaultGates, { onConflict: "gate_id" });
      if (gErr) return NextResponse.json({ ok: false, error: gErr.message }, { status: 500 });

      return NextResponse.json({
        ok: true,
        projectId,
        scaleTier,
        membersRegistered: memberRows.length,
        gatesInitialized: defaultGates.map((g) => ({ gateId: g.gate_id, stageOrder: g.stage_order, gateType: g.gate_type })),
      });
    }

    // All subsequent actions require an active verified member on this project
    const actorId = String(body.actorId || "").trim();
    if (!actorId) {
      return NextResponse.json({ ok: false, error: "actorId is required." }, { status: 400 });
    }

    const [{ data: project }, { data: member }] = await Promise.all([
      supabase.from("v2_projects").select("*").eq("project_id", projectId).maybeSingle(),
      supabase
        .from("v2_project_members")
        .select("*")
        .eq("project_id", projectId)
        .eq("actor_id", actorId)
        .eq("active", true)
        .maybeSingle(),
    ]);

    if (!project) {
      return NextResponse.json({ ok: false, error: `Project '${projectId}' not found.` }, { status: 404 });
    }
    if (!member) {
      return NextResponse.json(
        { ok: false, code: "UNREGISTERED_ACTOR", error: `Actor '${actorId}' is not an active member of '${projectId}'.` },
        { status: 403 }
      );
    }
    const actorRole = member.role as CollaboratorRole;

    // ------------------------------------------------------------------
    // 1B) ADD_MEMBER — Owner / Architect / QS registers real collaborators
    // ------------------------------------------------------------------
    if (action === "ADD_MEMBER") {
      if (!["HOMEOWNER", "ARCHITECT", "QS_FINANCE"].includes(actorRole)) {
        return NextResponse.json(
          { ok: false, code: "TEAM_ADMIN_FORBIDDEN", error: `Role '${actorRole}' cannot modify project team memberships.` },
          { status: 403 }
        );
      }
      const newActorId = String(body.newActorId || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "_");
      const displayName = String(body.displayName || "").trim();
      const role = String(body.role || "").trim().toUpperCase() as CollaboratorRole;
      const licenseRef = body.licenseRef ? String(body.licenseRef).trim() : null;

      if (!newActorId || !displayName || !VALID_ROLES.includes(role)) {
        return NextResponse.json({ ok: false, error: "Provide displayName, valid role, and actor ID." }, { status: 400 });
      }
      const { error: addErr } = await supabase.from("v2_project_members").upsert(
        {
          project_id: projectId,
          actor_id: newActorId,
          display_name: displayName,
          role,
          license_ref: licenseRef,
          active: true,
        },
        { onConflict: "project_id,actor_id" }
      );
      if (addErr) return NextResponse.json({ ok: false, error: addErr.message }, { status: 500 });
      return NextResponse.json({ ok: true, projectId, addedMember: { actorId: newActorId, displayName, role, licenseRef } });
    }

    // ------------------------------------------------------------------
    // 1C) UPDATE_STAGE_BUDGET — Homeowner / QS allocates real stage escrow
    // ------------------------------------------------------------------
    if (action === "UPDATE_STAGE_BUDGET") {
      if (!["HOMEOWNER", "QS_FINANCE"].includes(actorRole)) {
        return NextResponse.json(
          { ok: false, code: "BUDGET_AUTHORITY_FORBIDDEN", error: "Only Homeowner or QS/Finance can allocate stage escrow budgets." },
          { status: 403 }
        );
      }
      const gateId = String(body.gateId || "").trim().toLowerCase();
      const stagePayoutInr = Number(body.stagePayoutInr);
      if (!gateId || !Number.isFinite(stagePayoutInr) || stagePayoutInr < 0 || stagePayoutInr > 500_000_000) {
        return NextResponse.json({ ok: false, error: "Provide valid gateId and stagePayoutInr (0 to 50 Cr)." }, { status: 400 });
      }
      const { error: bErr } = await supabase
        .from("v2_stage_gates")
        .update({ stage_payout_inr: Math.round(stagePayoutInr), updated_at: new Date().toISOString() })
        .eq("project_id", projectId)
        .eq("gate_id", gateId);
      if (bErr) return NextResponse.json({ ok: false, error: bErr.message }, { status: 500 });
      return NextResponse.json({ ok: true, gateId, stagePayoutInr: Math.round(stagePayoutInr) });
    }

    // ------------------------------------------------------------------
    // 2) FREEZE_DRAWING — Only ARCHITECT / SEOR can issue GFC Revisions
    // ------------------------------------------------------------------
    if (action === "FREEZE_DRAWING") {
      const drawingCode = String(body.drawingCode || "").trim().toUpperCase();
      const discipline = String(body.discipline || "STRUCTURAL").trim().toUpperCase();
      const fileSha256 = String(body.fileSha256 || "").trim().toLowerCase();

      if (!drawingCode || !/^[0-9a-f]{64}$/.test(fileSha256)) {
        return NextResponse.json({ ok: false, error: "Provide drawingCode and valid 64-char fileSha256." }, { status: 400 });
      }
      const allowedForDiscipline =
        discipline === "STRUCTURAL"
          ? actorRole === "SEOR"
          : discipline === "ARCHITECTURAL"
          ? actorRole === "ARCHITECT"
          : actorRole === "MEP_ENGINEER" || actorRole === "ARCHITECT";

      if (!allowedForDiscipline) {
        return NextResponse.json(
          {
            ok: false,
            code: "DRAWING_AUTHORITY_FORBIDDEN",
            error: `Role '${actorRole}' cannot freeze '${discipline}' GFC drawings. Dedicated licensed consultant required.`,
          },
          { status: 403 }
        );
      }

      const { data: prevRevs } = await supabase
        .from("v2_drawing_revisions")
        .select("id, revision_no")
        .eq("project_id", projectId)
        .eq("drawing_code", drawingCode)
        .order("revision_no", { ascending: false });

      const nextRev = prevRevs && prevRevs.length > 0 ? Number(prevRevs[0].revision_no) + 1 : 1;

      // Supersede any existing active revision first (satisfies partial unique index)
      await supabase
        .from("v2_drawing_revisions")
        .update({ status: "SUPERSEDED" })
        .eq("project_id", projectId)
        .eq("drawing_code", drawingCode)
        .eq("status", "ACTIVE_GFC");

      const { error: insErr } = await supabase.from("v2_drawing_revisions").insert({
        project_id: projectId,
        drawing_code: drawingCode,
        discipline,
        revision_no: nextRev,
        file_sha256: fileSha256,
        status: "ACTIVE_GFC",
        issued_by_actor_id: actorId,
      });
      if (insErr) return NextResponse.json({ ok: false, error: insErr.message }, { status: 500 });

      // Bind new active drawing hash to all dependent gates and mark GFC_DRAWING_FREEZE gate APPROVED
      await supabase
        .from("v2_stage_gates")
        .update({ active_drawing_sha256: fileSha256, updated_at: new Date().toISOString() })
        .eq("project_id", projectId)
        .eq("requires_drawing_code", drawingCode);

      await supabase
        .from("v2_stage_gates")
        .update({
          status: "APPROVED",
          approved_by_roles: [actorRole],
          approved_by_actors: [{ actorId, role: actorRole, signedAtUtc: new Date().toISOString() }],
          updated_at: new Date().toISOString(),
        })
        .eq("project_id", projectId)
        .eq("gate_type", "GFC_DRAWING_FREEZE")
        .eq("requires_drawing_code", drawingCode);

      await supabase.from("v2_gate_events").insert({
        project_id: projectId,
        gate_id: `${projectId}:g0-gfc-struct`,
        actor_id: actorId,
        actor_role: actorRole,
        action: "FREEZE_DRAWING",
        verdict: "ACTIVE_GFC",
        reason: `${drawingCode} Rev ${nextRev} frozen; prior revisions auto-superseded.`,
        evidence_sha256: fileSha256,
      });

      return NextResponse.json({
        ok: true,
        drawingCode,
        revisionNo: nextRev,
        status: "ACTIVE_GFC",
        fileSha256,
        supersededPreviousCount: prevRevs?.length || 0,
      });
    }

    // ------------------------------------------------------------------
    // 3) SUBMIT_PROOF — Contractor / Supervisor Submits Field Proof or Fix
    // ------------------------------------------------------------------
    if (action === "SUBMIT_PROOF") {
      const gateId = String(body.gateId || "").trim().toLowerCase();
      const proof = (body.proof && typeof body.proof === "object" && !Array.isArray(body.proof)
        ? body.proof
        : {}) as Record<string, unknown>;

      const { data: allGates } = await supabase
        .from("v2_stage_gates")
        .select("*")
        .eq("project_id", projectId)
        .order("stage_order", { ascending: true });

      const gates = (allGates || []) as StageGateRecord[];
      const gate = gates.find((g) => g.gate_id === gateId);
      if (!gate) return NextResponse.json({ ok: false, error: `Gate '${gateId}' not found.` }, { status: 404 });

      const rule = GATE_AUTHORITY_MATRIX[gate.gate_type];
      if (!rule.allowedSubmitters.includes(actorRole)) {
        return NextResponse.json(
          {
            ok: false,
            code: "SUBMITTER_ROLE_FORBIDDEN",
            error: `Role '${actorRole}' cannot submit execution proof for '${gate.gate_type}'. Allowed: ${rule.allowedSubmitters.join(", ")}.`,
          },
          { status: 403 }
        );
      }

      // Enforce Non-Skipping Stage Sequence: all mandatory prior-stage gates must be APPROVED
      if (!gate.is_optional_variation) {
        const unapprovedPrior = gates.filter(
          (g) => !g.is_optional_variation && g.stage_order < gate.stage_order && g.status !== "APPROVED"
        );
        if (unapprovedPrior.length > 0) {
          return NextResponse.json(
            {
              ok: false,
              code: "STAGE_SEQUENCE_LOCKED",
              error: `Cannot skip construction stages. Complete earlier mandatory gate(s) first: ${unapprovedPrior.map((u) => u.gate_id).join(", ")}.`,
              blockingGates: unapprovedPrior.map((u) => u.gate_id),
            },
            { status: 409 }
          );
        }
      }

      // Enforce Active GFC Drawing Revision (prevents building from old WhatsApp PDFs)
      if (gate.requires_drawing_code) {
        const submittedHash = String(proof.drawingSha256 || "").trim().toLowerCase();
        if (!gate.active_drawing_sha256) {
          return NextResponse.json(
            {
              ok: false,
              code: "NO_ACTIVE_GFC_DRAWING",
              error: `No active GFC drawing frozen for '${gate.requires_drawing_code}'. Wait for Architect/SEOR drawing freeze.`,
            },
            { status: 409 }
          );
        }
        if (submittedHash !== gate.active_drawing_sha256) {
          return NextResponse.json(
            {
              ok: false,
              code: "SUPERSEDED_DRAWING_USED",
              error: `Outdated or mismatched drawing hash for '${gate.requires_drawing_code}'. Site must build strictly from active GFC hash ${gate.active_drawing_sha256.slice(0, 12)}...`,
              expectedDrawingSha256: gate.active_drawing_sha256,
              submittedDrawingSha256: submittedHash || null,
            },
            { status: 409 }
          );
        }
      }

      // Enforce Scale-Tier Proof Requirements (no PLC demanded for HOME_VILLA!)
      const proofCheck = validateScaleProof(project.scale_tier as ScaleTier, gate.gate_type, proof);
      if (!proofCheck.ok) {
        return NextResponse.json({ ok: false, code: "INSUFFICIENT_PROOF", error: proofCheck.error }, { status: 400 });
      }

      const submissionSha256 = sha256Canonical({ projectId, gateId, actorId, proof, at: new Date().toISOString() });
      const { error: uErr } = await supabase
        .from("v2_stage_gates")
        .update({
          status: "IN_REVIEW",
          submission_actor_id: actorId,
          submission_proof_json: proof,
          submission_sha256: submissionSha256,
          approved_by_roles: [],
          approved_by_actors: [],
          updated_at: new Date().toISOString(),
        })
        .eq("gate_id", gateId);
      if (uErr) return NextResponse.json({ ok: false, error: uErr.message }, { status: 500 });

      await supabase.from("v2_gate_events").insert({
        project_id: projectId,
        gate_id: gateId,
        actor_id: actorId,
        actor_role: actorRole,
        action: gate.remediation_count > 0 ? "RESUBMIT_REMEDIATION" : "SUBMIT_PROOF",
        verdict: "IN_REVIEW",
        reason: String(proof.notes || "Site proof submitted for dedicated professional review."),
        evidence_sha256: submissionSha256,
      });

      return NextResponse.json({
        ok: true,
        gateId,
        status: "IN_REVIEW",
        submissionSha256,
        remediationCycle: gate.remediation_count,
        awaitingRoles: gate.required_approver_roles,
      });
    }

    // ------------------------------------------------------------------
    // 4) REVIEW_GATE — Dedicated Professional APPROVE or REJECT (+ Auto Lien Lock/Unlock)
    // ------------------------------------------------------------------
    if (action === "REVIEW_GATE") {
      const gateId = String(body.gateId || "").trim().toLowerCase();
      const decision = String(body.decision || "").trim().toUpperCase() as "APPROVE" | "REJECT";
      const remarks = String(body.remarks || "").trim();
      if (decision !== "APPROVE" && decision !== "REJECT") {
        return NextResponse.json({ ok: false, error: "decision must be APPROVE or REJECT." }, { status: 400 });
      }

      const { data: gateRow } = await supabase
        .from("v2_stage_gates")
        .select("*")
        .eq("project_id", projectId)
        .eq("gate_id", gateId)
        .maybeSingle();

      if (!gateRow) return NextResponse.json({ ok: false, error: `Gate '${gateId}' not found.` }, { status: 404 });
      const gate = gateRow as StageGateRecord;

      const auth = authorizeGateReview({ gate, actorId, actorRole, decision });
      if (!auth.ok) {
        return NextResponse.json({ ok: false, code: auth.code, error: auth.error }, { status: auth.httpStatus });
      }

      const ncrId = `NCR-V2-${gateId.replace(/[^a-z0-9]/gi, "").slice(-14).toUpperCase()}`;
      const reviewDigest = sha256Canonical({ projectId, gateId, actorId, actorRole, decision, remarks, at: new Date().toISOString() });

      if (decision === "REJECT") {
        const nextRemCount = Number(gate.remediation_count || 0) + 1;
        await supabase
          .from("v2_stage_gates")
          .update({
            status: "REJECTED_REMEDIATION",
            rejection_reason: remarks || "Failed technical verification — contractor rectification required.",
            remediation_count: nextRemCount,
            approved_by_roles: [],
            approved_by_actors: [],
            updated_at: new Date().toISOString(),
          })
          .eq("gate_id", gateId);

        await supabase.from("v2_gate_events").insert({
          project_id: projectId,
          gate_id: gateId,
          actor_id: actorId,
          actor_role: actorRole,
          action: "REJECT_GATE",
          verdict: "REJECTED_REMEDIATION",
          reason: remarks || "Defect flagged by dedicated professional.",
          evidence_sha256: reviewDigest,
        });

        // Seal into BSA-63 hash chain AND lock Supabase ncr_escrow_gates
        const persistence = await persistGovernanceEvent({
          projectId,
          governor: `V2-ROLE-GATE-${actorRole}`,
          summary: `[REJECTED_REMEDIATION] ${gate.title} rejected by ${member.display_name} (${actorRole}) • ${remarks}`,
          evidenceSha256: reviewDigest,
          lockEscrow: true,
          ncrId,
          bimZoneId: gateId,
          bitId: `STAGE-${gate.stage_order}`,
          structuralElement: gate.title,
          isCodeClause: `LiveView v2 Role-Authority Lock (${gate.gate_type})`,
          withholdingLienInr: Number(gate.stage_payout_inr || 0),
          blockingReason: remarks || "Rejected by dedicated technical authority.",
        });

        return NextResponse.json({
          ok: true,
          gateId,
          status: "REJECTED_REMEDIATION",
          remediationCount: nextRemCount,
          ncrId,
          escrowLockedInr: Number(gate.stage_payout_inr || 0),
          persistence,
        });
      }

      // APPROVE branch (supports single-approver AND dual-approver gates like ARCHITECT + HOMEOWNER)
      const existingRoles = Array.isArray(gate.approved_by_roles) ? gate.approved_by_roles : [];
      const existingActors = Array.isArray(gate.approved_by_actors) ? gate.approved_by_actors : [];
      const updatedRoles = Array.from(new Set([...existingRoles, actorRole]));
      const updatedActors = [
        ...existingActors.filter((a) => a.role !== actorRole),
        { actorId, role: actorRole, signedAtUtc: new Date().toISOString() },
      ];
      const missingRoles = gate.required_approver_roles.filter((r) => !updatedRoles.includes(r));
      const fullyApproved = missingRoles.length === 0;
      const nextStatus = fullyApproved ? "APPROVED" : "IN_REVIEW";

      await supabase
        .from("v2_stage_gates")
        .update({
          status: nextStatus,
          approved_by_roles: updatedRoles,
          approved_by_actors: updatedActors,
          rejection_reason: fullyApproved ? null : gate.rejection_reason,
          updated_at: new Date().toISOString(),
        })
        .eq("gate_id", gateId);

      await supabase.from("v2_gate_events").insert({
        project_id: projectId,
        gate_id: gateId,
        actor_id: actorId,
        actor_role: actorRole,
        action: "APPROVE_GATE",
        verdict: nextStatus,
        reason: remarks || `Signed off by ${member.display_name} (${actorRole}).`,
        evidence_sha256: reviewDigest,
      });

      // If fully approved after remediation, automatically CLEAR the Supabase escrow lien!
      let lienCleared = false;
      if (fullyApproved) {
        const { data: clearedRows } = await supabase
          .from("ncr_escrow_gates")
          .update({ gate_status: "CLEARED", withholding_lien_inr: 0 })
          .ilike("project_id", projectId)
          .eq("ncr_id", ncrId)
          .select("ncr_id");
        lienCleared = Array.isArray(clearedRows) && clearedRows.length > 0;
      }

      const persistence = await persistGovernanceEvent({
        projectId,
        governor: `V2-ROLE-GATE-${actorRole}`,
        summary: `[${nextStatus}] ${gate.title} signed off by ${member.display_name} (${actorRole}) (${updatedRoles.length}/${gate.required_approver_roles.length} approvals)`,
        evidenceSha256: reviewDigest,
        lockEscrow: false,
        bimZoneId: gateId,
        bitId: `STAGE-${gate.stage_order}`,
        structuralElement: gate.title,
        isCodeClause: `LiveView v2 Role-Authority Sign-Off (${gate.gate_type})`,
      });

      return NextResponse.json({
        ok: true,
        gateId,
        status: nextStatus,
        fullyApproved,
        approvedByRoles: updatedRoles,
        missingRoles,
        lienCleared,
        persistence,
      });
    }

    // ------------------------------------------------------------------
    // 5) RELEASE_STAGE_PAYMENT — Fail-Closed Escrow Payout + Atomic v2_document_claims Lock
    // ------------------------------------------------------------------
    if (action === "RELEASE_STAGE_PAYMENT") {
      const gateId = String(body.gateId || "").trim().toLowerCase();
      const { data: allGates } = await supabase
        .from("v2_stage_gates")
        .select("*")
        .eq("project_id", projectId)
        .order("stage_order", { ascending: true });

      const gates = (allGates || []) as StageGateRecord[];
      const targetGate = gates.find((g) => g.gate_id === gateId);
      if (!targetGate) {
        return NextResponse.json({ ok: false, error: `Gate '${gateId}' not found.` }, { status: 404 });
      }

      // Check 1: Target gate itself MUST be fully APPROVED
      if (targetGate.status !== "APPROVED") {
        return NextResponse.json(
          {
            ok: false,
            code: "GATE_NOT_APPROVED",
            decision: "BLOCKED_BY_ROLE_GATE",
            error: `Payment blocked: '${targetGate.title}' is '${targetGate.status}'. Missing approval(s): ${targetGate.required_approver_roles.filter((r) => !(targetGate.approved_by_roles || []).includes(r)).join(", ")}.`,
          },
          { status: 409 }
        );
      }

      // Check 2: All earlier mandatory stage gates must also be APPROVED
      if (!targetGate.is_optional_variation) {
        const blockingPrior = gates.filter(
          (g) => !g.is_optional_variation && g.stage_order <= targetGate.stage_order && g.status !== "APPROVED"
        );
        if (blockingPrior.length > 0) {
          return NextResponse.json(
            {
              ok: false,
              code: "PREREQUISITE_GATES_UNAPPROVED",
              decision: "BLOCKED_BY_ROLE_GATE",
              blockingGates: blockingPrior.map((b) => b.gate_id),
            },
            { status: 409 }
          );
        }
      }

      // Check 3: Zero LOCKED liens in live Supabase ncr_escrow_gates
      const { data: activeLiens } = await supabase
        .from("ncr_escrow_gates")
        .select("ncr_id, withholding_lien_inr")
        .ilike("project_id", projectId)
        .eq("gate_status", "LOCKED");

      if (Array.isArray(activeLiens) && activeLiens.length > 0) {
        return NextResponse.json(
          {
            ok: false,
            code: "ACTIVE_ESCROW_LIEN",
            decision: "BLOCKED_BY_ESCROW_GATE",
            openNcrIds: activeLiens.map((l) => l.ncr_id),
          },
          { status: 409 }
        );
      }

      // Check 4: Atomic single-spend lock in dedicated v2_document_claims table
      const claimStatus = await claimV2DocumentLock({
        namespace: "v2_stage_payout",
        claimKey: gateId,
        ownerSignature: `${projectId}|${gateId}|${targetGate.stage_payout_inr}`,
        metadata: { projectId, gateId, requestedBy: actorId, amountInr: targetGate.stage_payout_inr },
      });

      if (claimStatus === "CONFLICT") {
        return NextResponse.json(
          {
            ok: false,
            code: "ALREADY_DISBURSED",
            decision: "ALREADY_DISBURSED_IDEMPOTENT",
            error: `Double-spend blocked: payment for '${gateId}' was already disbursed.`,
          },
          { status: 409 }
        );
      }
      if (claimStatus === "ERROR") {
        return NextResponse.json({ ok: false, error: "Atomic payout claim lock failed; failing closed." }, { status: 503 });
      }

      const payoutRef = `QDLV2-${sha256Canonical({ projectId, gateId, amount: targetGate.stage_payout_inr }).slice(0, 12).toUpperCase()}`;
      const payoutDigest = sha256Canonical({ projectId, gateId, payoutRef, amountInr: targetGate.stage_payout_inr });

      const persistence = await persistGovernanceEvent({
        projectId,
        governor: "V2-ESCROW-DISBURSEMENT",
        summary: `[DISBURSED] ${targetGate.title} • INR ${Number(targetGate.stage_payout_inr).toLocaleString("en-IN")} • Ref=${payoutRef}`,
        evidenceSha256: payoutDigest,
        lockEscrow: false,
        bimZoneId: gateId,
        bitId: `STAGE-${targetGate.stage_order}`,
        structuralElement: targetGate.title,
        isCodeClause: "LiveView v2 Role-Locked Escrow Disbursement",
      });

      return NextResponse.json({
        ok: true,
        decision: "DISBURSED_ESCROW_RELEASED",
        gateId,
        amountInr: Number(targetGate.stage_payout_inr),
        payoutRef,
        persistence,
      });
    }

    return NextResponse.json({ ok: false, error: `Unsupported v2 action '${action}'.` }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "LiveView v2 governance error." },
      { status: 500 }
    );
  }
}
