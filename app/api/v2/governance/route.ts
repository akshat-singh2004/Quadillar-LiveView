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
import {
  attachV2SessionCookie,
  clearV2SessionCookie,
  generateInviteToken,
  readV2SessionFromRequest,
} from "@/lib/v2/sessionAuth";
import { readAccountSessionFromRequest } from "@/lib/v2/accountAuth";
import { findDesignation } from "@/lib/v2/stakeholderRegistry";
import { appendProjectLedgerEntry } from "@/lib/v2/projectLedger";
import {
  ALL_PROJECT_CAPABILITIES,
  getContextualRoleLabel,
  normalizeCapabilitiesList,
  resolveMemberEffectiveCapabilities,
  validateDelegationRequest,
  type AuthorityTier,
  type MemberAuthorityRow,
  type ResolvedMemberAuthority,
} from "@/lib/v2/rbacEngine";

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
const BUCKET = "v2-evidence";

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

  // Tenant Isolation: Require valid HttpOnly signed session cookie to view project data
  const session = readV2SessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { ok: true, authenticated: false, projects: [], project: null },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const projectId = session.projectId;
  const actorId = session.actorId;

  const [{ data: project }, { data: members }, { data: gates }, { data: drawings }, { data: mediaRows }] =
    await Promise.all([
      supabase.from("v2_projects").select("*").eq("project_id", projectId).maybeSingle(),
      supabase.from("v2_project_members").select("*").eq("project_id", projectId).eq("active", true),
      supabase.from("v2_stage_gates").select("*").eq("project_id", projectId).order("stage_order", { ascending: true }),
      supabase.from("v2_drawing_revisions").select("*").eq("project_id", projectId).order("revision_no", { ascending: false }),
      supabase.from("v2_media_assets").select("*").eq("project_id", projectId).order("created_at", { ascending: false }),
    ]);

  if (!project) {
    const res = NextResponse.json(
      { ok: true, authenticated: false, projects: [], project: null },
      { headers: { "Cache-Control": "no-store" } }
    );
    clearV2SessionCookie(res);
    return res;
  }

  const member = (members || []).find((m: any) => m.actor_id === actorId);
  if (!member) {
    const res = NextResponse.json(
      { ok: true, authenticated: false, projects: [], project: null },
      { headers: { "Cache-Control": "no-store" } }
    );
    clearV2SessionCookie(res);
    return res;
  }

  // Generate short-lived private signed CDN URLs for all uploaded evidence
  const rawMedia = mediaRows || [];
  const mediaWithUrls = await Promise.all(
    rawMedia.map(async (m: any) => {
      const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrl(m.storage_path, 3600);
      return {
        ...m,
        signed_url: signed?.signedUrl || null,
      };
    })
  );

  const viewerRole = member.role as CollaboratorRole;
  const viewerResolved = resolveMemberEffectiveCapabilities(member as MemberAuthorityRow);
  const enrichedMembers = (members || []).map((m: any) => {
    const r = resolveMemberEffectiveCapabilities(m as MemberAuthorityRow);
    return {
      ...m,
      authorityTier: r.authorityTier,
      contextualRoleLabel: getContextualRoleLabel(m.role as CollaboratorRole, project.scale_tier, m.designation_label),
      effectiveCapabilities: r.effectiveCapabilitiesList,
      customGrants: r.customGrants,
      customRevokes: r.customRevokes,
    };
  });
  const formattedGates = ((gates || []) as StageGateRecord[]).map((g) => ({
    ...formatDualLensGate(g, viewerRole),
    media: mediaWithUrls.filter((m: any) => m.gate_id === g.gate_id),
  }));

  const totalProtectedInr = formattedGates.reduce(
    (s, g) => s + (g.laymanView.moneySafeInEscrow ? g.laymanView.moneyProtectedInr : 0),
    0
  );
  const redCount = formattedGates.filter((g) => g.laymanView.trafficLight === "RED").length;
  const greenCount = formattedGates.filter((g) => g.laymanView.trafficLight === "GREEN").length;

  // Owner's Permanent Wall X-Ray Vault: every concealed MEP / waterproofing photo indexed by room/zone
  const xrayVault = mediaWithUrls.filter(
    (m: any) => m.asset_kind === "XRAY_CONCEALED_MEP" || String(m.gate_id).includes("concealed-mep")
  );

  return NextResponse.json(
    {
      ok: true,
      authenticated: true,
      project,
      viewer: {
      consoleAccess: Boolean(session?.consoleAccess),
        actorId: member.actor_id,
        displayName: member.display_name,
        role: viewerRole,
        contextualRoleLabel: getContextualRoleLabel(viewerRole, project.scale_tier, member.designation_label),
        authorityTier: viewerResolved.authorityTier,
        effectiveCapabilities: viewerResolved.effectiveCapabilitiesList,
        canManageTeam: viewerResolved.effectiveCapabilities.has("MANAGE_TEAM_AND_ROLES"),
        licenseRef: member.license_ref || null,
        lens:
          viewerRole === "HOMEOWNER"
            ? "LAYMAN_TRAFFIC_LIGHT"
            : viewerRole === "CONTRACTOR" || viewerRole === "SUPERVISOR"
            ? "MOBILE_ACTION_QUEUE"
            : "PRO_TECHNICAL",
      },
      laymanSummary: {
        overallTrafficLight: redCount > 0 ? "RED" : greenCount === formattedGates.length ? "GREEN" : "AMBER",
        moneySafeInEscrowInr: totalProtectedInr,
        stagesCleared: `${greenCount} of ${formattedGates.length} checks verified`,
        plcOrHardwareRequired: project.scale_tier !== "HOME_VILLA",
      },
      members: enrichedMembers,
      availableCapabilities: ALL_PROJECT_CAPABILITIES,
      activeDrawings: (drawings || []).filter((d: any) => d.status === "ACTIVE_GFC"),
      drawingHistory: drawings || [],
      xrayVault,
      gates: formattedGates,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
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

    // ------------------------------------------------------------------
    // 1) BOOTSTRAP_PROJECT — Requires Verified Account Session & Initializes Clean Project
    // ------------------------------------------------------------------
    if (action === "BOOTSTRAP_PROJECT") {
      const account = await readAccountSessionFromRequest(req);
      if (!account) {
        return NextResponse.json(
          { ok: false, code: "ACCOUNT_REQUIRED", error: "Sign in with a verified stakeholder account before creating a project." },
          { status: 401 }
        );
      }

      const projectId = String(body.projectId || "").trim().toLowerCase();
      if (!projectId) {
        return NextResponse.json({ ok: false, error: "projectId is required." }, { status: 400 });
      }
      const scaleTier = String(body.scaleTier || "HOME_VILLA").toUpperCase() as ScaleTier;
      if (!VALID_TIERS.includes(scaleTier)) {
        return NextResponse.json({ ok: false, error: "Invalid scaleTier." }, { status: 400 });
      }
      const projectName = String(body.projectName || `Project ${projectId}`).trim();
      const contractValueInr = Number(body.contractValueInr ?? 0);

      const { data: existingProj } = await supabase
        .from("v2_projects")
        .select("project_id")
        .eq("project_id", projectId)
        .maybeSingle();
      if (existingProj) {
        return NextResponse.json({ ok: false, code: "PROJECT_ALREADY_EXISTS", error: `Project '${projectId}' already exists.` }, { status: 409 });
      }

      const founderActorId = `usr_${account.userId.replace(/[^a-z0-9]/gi, "").slice(-12)}`;
      const memberRows = [
        {
          project_id: projectId,
          actor_id: founderActorId,
          user_id: account.userId,
          display_name: account.fullName,
          role: account.mappedRole,
          designation_label: account.designationLabel,
          license_ref: account.credentialNumber || null,
          contact_email: account.email,
          contact_phone: account.phone,
          authority_tier: "PRIMARY_OWNER" as AuthorityTier,
          custom_grants: [],
          custom_revokes: [],
          active: true,
        },
      ];

      const { error: pErr } = await supabase.from("v2_projects").insert({
        project_id: projectId,
        project_name: projectName,
        scale_tier: scaleTier,
        contract_value_inr: Number.isFinite(contractValueInr) && contractValueInr >= 0 ? contractValueInr : 0,
        eway_threshold_inr: 50000,
        status: "ACTIVE",
      });
      if (pErr) return NextResponse.json({ ok: false, error: pErr.message }, { status: 500 });

      const { error: mErr } = await supabase.from("v2_project_members").insert(memberRows);
      if (mErr) return NextResponse.json({ ok: false, error: mErr.message }, { status: 500 });

      const defaultGates = buildDefaultStageGates(
        projectId,
        scaleTier,
        Number.isFinite(contractValueInr) ? contractValueInr : 0
      );
      const { error: gErr } = await supabase.from("v2_stage_gates").insert(defaultGates);
      if (gErr) return NextResponse.json({ ok: false, error: gErr.message }, { status: 500 });

      const founder = memberRows[0];
      const res = NextResponse.json({
        ok: true,
        projectId,
        scaleTier,
        sessionActorId: founder.actor_id,
        sessionRole: founder.role,
        membersRegistered: memberRows.length,
        gatesInitialized: defaultGates.map((g) => ({ gateId: g.gate_id, stageOrder: g.stage_order, gateType: g.gate_type })),
      });
      attachV2SessionCookie(res, {
        projectId,
        actorId: founder.actor_id,
        role: founder.role,
        displayName: founder.display_name,
        authorityTier: "PRIMARY_OWNER",
        consoleAccess: Boolean(account.consoleAccess),
      });
      return res;
    }

    // ------------------------------------------------------------------
    // ALL SUBSEQUENT MUTATIONS REQUIRE VALID SIGNED HttpOnly SESSION COOKIE
    // ------------------------------------------------------------------
    const session = readV2SessionFromRequest(req);
    if (!session) {
      return NextResponse.json(
        { ok: false, code: "SESSION_REQUIRED", error: "Active role-locked session required. Open your role invite link or initialize a project." },
        { status: 401 }
      );
    }

    // Strict Anti-Impersonation Check: Client body can NEVER claim another actorId or projectId
    if (body.actorId && String(body.actorId).trim() !== session.actorId) {
      return NextResponse.json(
        {
          ok: false,
          code: "SESSION_IMPERSONATION_BLOCKED",
          error: `Impersonation blocked: signed session belongs to '${session.actorId}' (${session.role}), not '${body.actorId}'.`,
        },
        { status: 403 }
      );
    }
    if (body.projectId && String(body.projectId).trim().toLowerCase() !== session.projectId) {
      return NextResponse.json(
        { ok: false, code: "CROSS_PROJECT_FORBIDDEN", error: "Signed session is locked to a different project." },
        { status: 403 }
      );
    }

    const projectId = session.projectId;
    const actorId = session.actorId;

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

    if (!project || !member) {
      return NextResponse.json({ ok: false, code: "INVALID_SESSION_MEMBER", error: "Project or member no longer active." }, { status: 403 });
    }
    const actorRole = member.role as CollaboratorRole;
    const actorResolved = resolveMemberEffectiveCapabilities(member as MemberAuthorityRow);
    const actorAuthority: ResolvedMemberAuthority = {
      session,
      member: member as MemberAuthorityRow,
      authorityTier: actorResolved.authorityTier,
      effectiveCapabilities: actorResolved.effectiveCapabilities,
      effectiveCapabilitiesList: actorResolved.effectiveCapabilitiesList,
      customGrants: actorResolved.customGrants,
      customRevokes: actorResolved.customRevokes,
      hasConsoleAccess: actorResolved.effectiveCapabilities.has("VIEW_PRO_CONSOLE"),
    };

    // ------------------------------------------------------------------
    // DELETE_PROJECT — Cleanly deletes project, media storage & clears session
    // ------------------------------------------------------------------
    if (action === "DELETE_PROJECT") {
      if (actorAuthority.authorityTier !== "PRIMARY_OWNER" && !actorAuthority.effectiveCapabilities.has("DELETE_PROJECT")) {
        return NextResponse.json({ ok: false, code: "DELETE_FORBIDDEN", error: "Only the Primary Project Owner can delete a project." }, { status: 403 });
      }
      const { data: assets } = await supabase.from("v2_media_assets").select("storage_path").eq("project_id", projectId);
      const paths = (assets || []).map((a: any) => a.storage_path).filter(Boolean);
      if (paths.length > 0) {
        await supabase.storage.from(BUCKET).remove(paths);
      }
      await supabase.from("v2_document_claims").delete().ilike("claim_key", `${projectId}:%`);
      await supabase.from("ncr_escrow_gates").delete().ilike("project_id", projectId);
      await supabase.from("governor_events").delete().ilike("project_id", projectId);
      await supabase.from("v2_projects").delete().eq("project_id", projectId);

      const res = NextResponse.json({ ok: true, deletedProjectId: projectId, storageFilesRemoved: paths.length });
      clearV2SessionCookie(res);
      return res;
    }

    // ------------------------------------------------------------------
    // ADD_MEMBER — Registers collaborator & immediately mints 1-tap role invite link
    // ------------------------------------------------------------------
    if (action === "ADD_MEMBER") {
      if (!actorAuthority.effectiveCapabilities.has("MANAGE_TEAM_AND_ROLES")) {
        return NextResponse.json(
          { ok: false, code: "TEAM_ADMIN_FORBIDDEN", error: `Role '${actorRole}' lacks MANAGE_TEAM_AND_ROLES authority.` },
          { status: 403 }
        );
      }
      const newActorId = String(body.newActorId || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "_");
      const displayName = String(body.displayName || "").trim();
      const desig = body.designationCode ? findDesignation(String(body.designationCode)) : undefined;
      const role = (desig ? desig.mappedRole : String(body.role || "").trim().toUpperCase()) as CollaboratorRole;
      const designationLabel = desig ? desig.label : String(body.designationLabel || role);
      const licenseRef = body.licenseRef ? String(body.licenseRef).trim() : null;
      const contactEmail = body.contactEmail ? String(body.contactEmail).trim().toLowerCase() : null;
      const contactPhone = body.contactPhone ? String(body.contactPhone).trim() : null;

      if (!newActorId || !displayName || !VALID_ROLES.includes(role)) {
        return NextResponse.json({ ok: false, error: "Provide displayName, valid designation/role, and actor ID." }, { status: 400 });
      }

      let matchedUserId: string | null = null;
      if (contactEmail) {
        const { data: u } = await supabase.from("v2_users").select("user_id").eq("email", contactEmail).maybeSingle();
        if (u?.user_id) matchedUserId = String(u.user_id);
      }

      const { error: addErr } = await supabase.from("v2_project_members").upsert(
        {
          project_id: projectId,
          actor_id: newActorId,
          user_id: matchedUserId,
          display_name: displayName,
          role,
          designation_label: designationLabel,
          license_ref: licenseRef,
          contact_email: contactEmail,
          contact_phone: contactPhone,
          active: true,
        },
        { onConflict: "project_id,actor_id" }
      );
      if (addErr) return NextResponse.json({ ok: false, error: addErr.message }, { status: 500 });

      const { rawToken, tokenHash } = generateInviteToken();
      const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString();
      await supabase.from("v2_invite_tokens").insert({
        token_hash: tokenHash,
        project_id: projectId,
        actor_id: newActorId,
        role,
        created_by_actor_id: actorId,
        expires_at: expiresAt,
      });

      return NextResponse.json({
        ok: true,
        projectId,
        addedMember: { actorId: newActorId, displayName, role, licenseRef },
        inviteToken: rawToken,
        invitePath: `/?invite=${encodeURIComponent(rawToken)}`,
        expiresAt,
      });
    }

    // ------------------------------------------------------------------
    // ENDORSE_ADMIN / DEMOTE_ADMIN — PRIMARY_OWNER grants or revokes Endorsed Admin tier
    // ------------------------------------------------------------------
    if (action === "ENDORSE_ADMIN" || action === "DEMOTE_ADMIN") {
      if (actorAuthority.authorityTier !== "PRIMARY_OWNER") {
        return NextResponse.json(
          { ok: false, code: "PRIMARY_OWNER_REQUIRED", error: "Only the Primary Project Owner can endorse or demote Project Admins." },
          { status: 403 }
        );
      }
      const targetActorId = String(body.targetActorId || "").trim();
      const reason = String(body.reason || (action === "ENDORSE_ADMIN" ? "Endorsed as Project Admin" : "Demoted to standard Member")).trim().slice(0, 240);
      if (!targetActorId || targetActorId === actorId) {
        return NextResponse.json({ ok: false, code: "INVALID_TARGET_MEMBER", error: "Provide another active team member's targetActorId." }, { status: 400 });
      }
      const { data: target } = await supabase
        .from("v2_project_members")
        .select("*")
        .eq("project_id", projectId)
        .eq("actor_id", targetActorId)
        .eq("active", true)
        .maybeSingle();
      if (!target) {
        return NextResponse.json({ ok: false, code: "MEMBER_NOT_FOUND", error: "Target team member not found or inactive." }, { status: 404 });
      }
      const prevTier = String(target.authority_tier || "MEMBER");
      const newTier: AuthorityTier = action === "ENDORSE_ADMIN" ? "ENDORSED_ADMIN" : "MEMBER";
      const nowIso = new Date().toISOString();
      const { data: updated, error: uErr } = await supabase
        .from("v2_project_members")
        .update({
          authority_tier: newTier,
          endorsed_by_actor_id: actorId,
          endorsed_at: nowIso,
          delegation_reason: reason,
        })
        .eq("project_id", projectId)
        .eq("actor_id", targetActorId)
        .select("*")
        .single();
      if (uErr) return NextResponse.json({ ok: false, error: uErr.message }, { status: 500 });

      const resolvedTarget = resolveMemberEffectiveCapabilities(updated as MemberAuthorityRow);
      const { entry } = await appendProjectLedgerEntry({
        projectId,
        actorId,
        actorRole,
        entryType: "AUTHORITY_DELEGATION",
        payload: {
          engine: "QUADILLAR_DELEGATED_RBAC_V1",
          delegationAction: action,
          actorId,
          actorTier: actorAuthority.authorityTier,
          targetActorId,
          previousTier: prevTier,
          newTier,
          customGrants: resolvedTarget.customGrants,
          customRevokes: resolvedTarget.customRevokes,
          effectiveCapabilities: resolvedTarget.effectiveCapabilitiesList,
          reason,
        },
      });

      return NextResponse.json({
        ok: true,
        projectId,
        targetActorId,
        previousTier: prevTier,
        authorityTier: newTier,
        effectiveCapabilities: resolvedTarget.effectiveCapabilitiesList,
        ledgerEntryId: entry.entryId,
        chainSha256: entry.chainSha256,
      });
    }

    // ------------------------------------------------------------------
    // UPDATE_MEMBER_PERMISSIONS — Fine-grained custom grants & revokes with anti-escalation
    // ------------------------------------------------------------------
    if (action === "UPDATE_MEMBER_PERMISSIONS") {
      const targetActorId = String(body.targetActorId || actorId).trim();
      const reason = String(body.reason || "Custom team capability update").trim().slice(0, 240);
      const grants = normalizeCapabilitiesList(body.grants ?? body.customGrants);
      const revokes = normalizeCapabilitiesList(body.revokes ?? body.customRevokes);
      const mode = String(body.mode || "REPLACE").toUpperCase(); // REPLACE or MERGE

      const { data: target } = await supabase
        .from("v2_project_members")
        .select("*")
        .eq("project_id", projectId)
        .eq("actor_id", targetActorId)
        .eq("active", true)
        .maybeSingle();
      if (!target) {
        return NextResponse.json({ ok: false, code: "MEMBER_NOT_FOUND", error: "Target member not found or inactive." }, { status: 404 });
      }

      const check = validateDelegationRequest({
        actor: actorAuthority,
        target: target as MemberAuthorityRow,
        requestedGrants: grants,
        requestedRevokes: revokes,
      });
      if (!check.ok) {
        return NextResponse.json({ ok: false, code: check.code, error: check.error }, { status: 403 });
      }

      const existingGrants = normalizeCapabilitiesList(target.custom_grants);
      const existingRevokes = normalizeCapabilitiesList(target.custom_revokes);
      const finalGrants =
        mode === "MERGE"
          ? Array.from(new Set([...existingGrants.filter((c) => !revokes.includes(c)), ...grants]))
          : grants.filter((c) => !revokes.includes(c));
      const finalRevokes =
        mode === "MERGE"
          ? Array.from(new Set([...existingRevokes.filter((c) => !grants.includes(c)), ...revokes]))
          : revokes;

      const nowIso = new Date().toISOString();
      const { data: updated, error: uErr } = await supabase
        .from("v2_project_members")
        .update({
          custom_grants: finalGrants,
          custom_revokes: finalRevokes,
          endorsed_by_actor_id: actorId,
          endorsed_at: nowIso,
          delegation_reason: reason,
        })
        .eq("project_id", projectId)
        .eq("actor_id", targetActorId)
        .select("*")
        .single();
      if (uErr) return NextResponse.json({ ok: false, error: uErr.message }, { status: 500 });

      const resolvedTarget = resolveMemberEffectiveCapabilities(updated as MemberAuthorityRow);
      const { entry } = await appendProjectLedgerEntry({
        projectId,
        actorId,
        actorRole,
        entryType: "AUTHORITY_DELEGATION",
        payload: {
          engine: "QUADILLAR_DELEGATED_RBAC_V1",
          delegationAction: "UPDATE_MEMBER_PERMISSIONS",
          actorId,
          actorTier: actorAuthority.authorityTier,
          targetActorId,
          previousTier: resolvedTarget.authorityTier,
          newTier: resolvedTarget.authorityTier,
          customGrants: resolvedTarget.customGrants,
          customRevokes: resolvedTarget.customRevokes,
          effectiveCapabilities: resolvedTarget.effectiveCapabilitiesList,
          reason,
        },
      });

      const res = NextResponse.json({
        ok: true,
        projectId,
        targetActorId,
        authorityTier: resolvedTarget.authorityTier,
        customGrants: resolvedTarget.customGrants,
        customRevokes: resolvedTarget.customRevokes,
        effectiveCapabilities: resolvedTarget.effectiveCapabilitiesList,
        ledgerEntryId: entry.entryId,
        chainSha256: entry.chainSha256,
      });

      // If PRIMARY_OWNER updated their own permissions (e.g. Turnkey Principal Mode), refresh session cookie immediately
      if (targetActorId === actorId) {
        attachV2SessionCookie(res, {
          projectId,
          actorId,
          role: actorRole,
          displayName: String(updated.display_name),
          authorityTier: resolvedTarget.authorityTier,
          consoleAccess: resolvedTarget.effectiveCapabilities.has("VIEW_PRO_CONSOLE"),
        });
      }
      return res;
    }

    // ------------------------------------------------------------------
    // REVOKE_MEMBER_ACCESS — Immediate live deactivation (invalidates unexpired cookies on next call)
    // ------------------------------------------------------------------
    if (action === "REVOKE_MEMBER_ACCESS") {
      if (actorAuthority.authorityTier === "MEMBER") {
        return NextResponse.json(
          { ok: false, code: "REVOKE_FORBIDDEN", error: "Only Primary Owner or Endorsed Admin can revoke team access." },
          { status: 403 }
        );
      }
      const targetActorId = String(body.targetActorId || "").trim();
      const reason = String(body.reason || "Access revoked by project governance").trim().slice(0, 240);
      if (!targetActorId) {
        return NextResponse.json({ ok: false, error: "targetActorId is required." }, { status: 400 });
      }
      if (targetActorId === actorId) {
        return NextResponse.json(
          { ok: false, code: "PRIMARY_OWNER_LOCKOUT_PREVENTED", error: "Cannot revoke your own access. Transfer primary ownership first." },
          { status: 403 }
        );
      }

      const { data: target } = await supabase
        .from("v2_project_members")
        .select("*")
        .eq("project_id", projectId)
        .eq("actor_id", targetActorId)
        .eq("active", true)
        .maybeSingle();
      if (!target) {
        return NextResponse.json({ ok: false, code: "MEMBER_NOT_FOUND", error: "Target member not found or already revoked." }, { status: 404 });
      }
      const targetTier = String(target.authority_tier || "MEMBER");
      if (actorAuthority.authorityTier === "ENDORSED_ADMIN" && targetTier !== "MEMBER") {
        return NextResponse.json(
          { ok: false, code: "AUTHORITY_HIERARCHY_VIOLATION", error: "Endorsed Admins cannot revoke the Primary Owner or peer Endorsed Admins." },
          { status: 403 }
        );
      }

      await supabase
        .from("v2_project_members")
        .update({ active: false, delegation_reason: reason })
        .eq("project_id", projectId)
        .eq("actor_id", targetActorId);
      await supabase
        .from("v2_invite_tokens")
        .delete()
        .eq("project_id", projectId)
        .eq("actor_id", targetActorId);

      const { entry } = await appendProjectLedgerEntry({
        projectId,
        actorId,
        actorRole,
        entryType: "AUTHORITY_DELEGATION",
        payload: {
          engine: "QUADILLAR_DELEGATED_RBAC_V1",
          delegationAction: "REVOKE_MEMBER_ACCESS",
          actorId,
          actorTier: actorAuthority.authorityTier,
          targetActorId,
          previousTier: targetTier,
          newTier: "REVOKED",
          customGrants: [],
          customRevokes: [],
          effectiveCapabilities: [],
          reason,
        },
      });

      return NextResponse.json({
        ok: true,
        projectId,
        revokedActorId: targetActorId,
        ledgerEntryId: entry.entryId,
        chainSha256: entry.chainSha256,
      });
    }

    // ------------------------------------------------------------------
    // TRANSFER_PRIMARY_OWNERSHIP — Hand over maximum project control cleanly
    // ------------------------------------------------------------------
    if (action === "TRANSFER_PRIMARY_OWNERSHIP") {
      if (actorAuthority.authorityTier !== "PRIMARY_OWNER") {
        return NextResponse.json(
          { ok: false, code: "PRIMARY_OWNER_REQUIRED", error: "Only the current Primary Owner can transfer project ownership." },
          { status: 403 }
        );
      }
      const targetActorId = String(body.targetActorId || "").trim();
      const reason = String(body.reason || "Primary ownership transfer").trim().slice(0, 240);
      if (!targetActorId || targetActorId === actorId) {
        return NextResponse.json({ ok: false, error: "Provide another active team member's targetActorId." }, { status: 400 });
      }
      const { data: target } = await supabase
        .from("v2_project_members")
        .select("*")
        .eq("project_id", projectId)
        .eq("actor_id", targetActorId)
        .eq("active", true)
        .maybeSingle();
      if (!target) {
        return NextResponse.json({ ok: false, code: "MEMBER_NOT_FOUND", error: "Target member not found or inactive." }, { status: 404 });
      }

      const nowIso = new Date().toISOString();
      await supabase
        .from("v2_project_members")
        .update({ authority_tier: "PRIMARY_OWNER", endorsed_by_actor_id: actorId, endorsed_at: nowIso, delegation_reason: reason })
        .eq("project_id", projectId)
        .eq("actor_id", targetActorId);
      await supabase
        .from("v2_project_members")
        .update({ authority_tier: "ENDORSED_ADMIN", delegation_reason: `Transferred ownership to ${targetActorId}` })
        .eq("project_id", projectId)
        .eq("actor_id", actorId);

      const { entry } = await appendProjectLedgerEntry({
        projectId,
        actorId,
        actorRole,
        entryType: "AUTHORITY_DELEGATION",
        payload: {
          engine: "QUADILLAR_DELEGATED_RBAC_V1",
          delegationAction: "TRANSFER_PRIMARY_OWNERSHIP",
          actorId,
          actorTier: "PRIMARY_OWNER",
          targetActorId,
          previousTier: String(target.authority_tier || "MEMBER"),
          newTier: "PRIMARY_OWNER",
          customGrants: normalizeCapabilitiesList(target.custom_grants),
          customRevokes: normalizeCapabilitiesList(target.custom_revokes),
          effectiveCapabilities: resolveMemberEffectiveCapabilities({
            ...(target as MemberAuthorityRow),
            authority_tier: "PRIMARY_OWNER",
          }).effectiveCapabilitiesList,
          reason,
        },
      });

      const res = NextResponse.json({
        ok: true,
        projectId,
        newPrimaryOwnerActorId: targetActorId,
        formerOwnerNewTier: "ENDORSED_ADMIN",
        ledgerEntryId: entry.entryId,
        chainSha256: entry.chainSha256,
      });
      attachV2SessionCookie(res, {
        projectId,
        actorId,
        role: actorRole,
        displayName: String(member.display_name),
        authorityTier: "ENDORSED_ADMIN",
        consoleAccess: true,
      });
      return res;
    }

    // ------------------------------------------------------------------
    // UPDATE_STAGE_BUDGET — Homeowner / QS sets real stage escrow allocation
    // ------------------------------------------------------------------
    if (action === "UPDATE_STAGE_BUDGET") {
      if (!actorAuthority.effectiveCapabilities.has("MANAGE_STAGE_BUDGETS")) {
        return NextResponse.json(
          { ok: false, code: "BUDGET_AUTHORITY_FORBIDDEN", error: "Missing MANAGE_STAGE_BUDGETS capability." },
          { status: 403 }
        );
      }
      const gateId = String(body.gateId || "").trim().toLowerCase();
      const stagePayoutInr = Number(body.stagePayoutInr);
      if (!gateId || !Number.isFinite(stagePayoutInr) || stagePayoutInr < 0 || stagePayoutInr > 500_000_000) {
        return NextResponse.json({ ok: false, error: "Provide valid gateId and stagePayoutInr." }, { status: 400 });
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
    // ADD_FLOOR_GATES — Dynamic Per-Floor / Wing Composer (Owner / Architect / SEOR)
    // ------------------------------------------------------------------
    if (action === "ADD_FLOOR_GATES") {
      if (!actorAuthority.effectiveCapabilities.has("MANAGE_STAGE_BUDGETS")) {
        return NextResponse.json(
          { ok: false, code: "FLOOR_COMPOSER_FORBIDDEN", error: `Role '${actorRole}' lacks MANAGE_STAGE_BUDGETS authority.` },
          { status: 403 }
        );
      }
      const floorLabel = String(body.floorLabel || "").trim().slice(0, 60);
      const stagePayoutInr = Number(body.stagePayoutInr ?? 0);
      if (!floorLabel) {
        return NextResponse.json({ ok: false, error: "Provide a floorLabel (e.g. 'Second Floor' or 'Wing B - Level 3')." }, { status: 400 });
      }
      const slug = floorLabel.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24) || "floor";

      // Pull active STR-S1 hash if already frozen so new floor gates inherit it automatically
      const { data: activeStr } = await supabase
        .from("v2_drawing_revisions")
        .select("file_sha256")
        .eq("project_id", projectId)
        .eq("drawing_code", "STR-S1")
        .eq("status", "ACTIVE_GFC")
        .maybeSingle();

      const safeAmt = Number.isFinite(stagePayoutInr) && stagePayoutInr > 0 ? Math.round(stagePayoutInr) : 0;
      const newGates = [
        {
          gate_id: `${projectId}:g2-${slug}-steel`,
          project_id: projectId,
          stage_order: 2,
          stage_name: `Stage 2 — Structure (${floorLabel})`,
          gate_type: "PRE_POUR_STEEL",
          title: `${floorLabel} — Steel Reinforcement & Pre-Pour Lock`,
          layman_summary: `Structural Engineer verifies steel bars and shuttering for ${floorLabel} before concrete is poured.`,
          required_approver_roles: ["SEOR"],
          owner_can_override: false,
          is_optional_variation: false,
          requires_drawing_code: "STR-S1",
          active_drawing_sha256: activeStr?.file_sha256 || null,
          stage_payout_inr: Math.round(safeAmt * 0.65),
          status: "PENDING_SUBMISSION",
          submission_actor_id: null,
          submission_proof_json: {},
          submission_sha256: null,
          rejection_reason: null,
          remediation_count: 0,
          approved_by_roles: [],
          approved_by_actors: [],
        },
        {
          gate_id: `${projectId}:g4-${slug}-mep`,
          project_id: projectId,
          stage_order: 4,
          stage_name: `Stage 4 — Concealed MEP (${floorLabel})`,
          gate_type: "CONCEALED_MEP_WATERPROOF",
          title: `${floorLabel} — Concealed Plumbing, Wiring & Waterproofing Lock`,
          layman_summary: `Blocks plastering/tiling on ${floorLabel} until concealed pipes and waterproofing pass tests (saved to Wall X-Ray Vault).`,
          required_approver_roles: ["MEP_ENGINEER"],
          owner_can_override: false,
          is_optional_variation: false,
          requires_drawing_code: null,
          active_drawing_sha256: null,
          stage_payout_inr: Math.round(safeAmt * 0.35),
          status: "PENDING_SUBMISSION",
          submission_actor_id: null,
          submission_proof_json: {},
          submission_sha256: null,
          rejection_reason: null,
          remediation_count: 0,
          approved_by_roles: [],
          approved_by_actors: [],
        },
      ];

      const { error: fgErr } = await supabase.from("v2_stage_gates").upsert(newGates, { onConflict: "gate_id" });
      if (fgErr) return NextResponse.json({ ok: false, error: fgErr.message }, { status: 500 });

      return NextResponse.json({
        ok: true,
        floorLabel,
        createdGates: newGates.map((g) => ({ gateId: g.gate_id, gateType: g.gate_type })),
      });
    }

    // ------------------------------------------------------------------
    // FREEZE_DRAWING — Dedicated licensed consultant freezes active GFC revision
    // ------------------------------------------------------------------
    if (action === "FREEZE_DRAWING") {
      const drawingCode = String(body.drawingCode || "").trim().toUpperCase();
      const discipline = String(body.discipline || "STRUCTURAL").trim().toUpperCase();
      const fileSha256 = String(body.fileSha256 || "").trim().toLowerCase();

      if (!drawingCode || !/^[0-9a-f]{64}$/.test(fileSha256)) {
        return NextResponse.json({ ok: false, error: "Upload a blueprint first (valid 64-char SHA-256 required)." }, { status: 400 });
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
            error: `Role '${actorRole}' cannot freeze '${discipline}' GFC drawings.`,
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
    // SUBMIT_PROOF — Contractor / Supervisor submits verified uploaded media
    // ------------------------------------------------------------------
    if (action === "SUBMIT_PROOF") {
      const gateId = String(body.gateId || "").trim().toLowerCase();
      const proof = (body.proof && typeof body.proof === "object" && !Array.isArray(body.proof)
        ? body.proof
        : {}) as Record<string, unknown>;

      const [{ data: allGates }, { data: gateMedia }] = await Promise.all([
        supabase.from("v2_stage_gates").select("*").eq("project_id", projectId).order("stage_order", { ascending: true }),
        supabase.from("v2_media_assets").select("sha256_hex").eq("project_id", projectId).eq("gate_id", gateId),
      ]);

      const gates = (allGates || []) as StageGateRecord[];
      const gate = gates.find((g) => g.gate_id === gateId);
      if (!gate) return NextResponse.json({ ok: false, error: `Gate '${gateId}' not found.` }, { status: 404 });

      const rule = GATE_AUTHORITY_MATRIX[gate.gate_type];
      if (!rule.allowedSubmitters.includes(actorRole)) {
        return NextResponse.json(
          {
            ok: false,
            code: "SUBMITTER_ROLE_FORBIDDEN",
            error: `Role '${actorRole}' cannot submit execution proof for '${gate.gate_type}'.`,
          },
          { status: 403 }
        );
      }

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

      if (gate.requires_drawing_code) {
        const submittedHash = String(proof.drawingSha256 || "").trim().toLowerCase();
        if (!gate.active_drawing_sha256) {
          return NextResponse.json(
            { ok: false, code: "NO_ACTIVE_GFC_DRAWING", error: `No active GFC drawing frozen for '${gate.requires_drawing_code}'.` },
            { status: 409 }
          );
        }
        if (submittedHash !== gate.active_drawing_sha256) {
          return NextResponse.json(
            { ok: false, code: "SUPERSEDED_DRAWING_USED", error: `Outdated drawing hash for '${gate.requires_drawing_code}'.` },
            { status: 409 }
          );
        }
      }

      // Merge any server-stored media hashes on this gate with submitted photoHashes
      const storedHashes = (gateMedia || []).map((m: any) => String(m.sha256_hex));
      const suppliedHashes = Array.isArray(proof.photoHashes) ? proof.photoHashes.map(String) : [];
      const mergedProof = {
        ...proof,
        photoHashes: Array.from(new Set([...storedHashes, ...suppliedHashes])),
      };

      const proofCheck = validateScaleProof(project.scale_tier as ScaleTier, gate.gate_type, mergedProof);
      if (!proofCheck.ok) {
        return NextResponse.json({ ok: false, code: "INSUFFICIENT_PROOF", error: proofCheck.error }, { status: 400 });
      }

      const submissionSha256 = sha256Canonical({ projectId, gateId, actorId, proof: mergedProof, at: new Date().toISOString() });
      const { error: uErr } = await supabase
        .from("v2_stage_gates")
        .update({
          status: "IN_REVIEW",
          submission_actor_id: actorId,
          submission_proof_json: mergedProof,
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
        reason: String(proof.notes || "Site proof submitted for review."),
        evidence_sha256: submissionSha256,
      });

      return NextResponse.json({
        ok: true,
        gateId,
        status: "IN_REVIEW",
        submissionSha256,
        verifiedPhotoCount: mergedProof.photoHashes.length,
        remediationCycle: gate.remediation_count,
        awaitingRoles: gate.required_approver_roles,
      });
    }

    // ------------------------------------------------------------------
    // REVIEW_GATE — Dedicated Professional APPROVE / REJECT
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
          reason: remarks || "Defect flagged.",
          evidence_sha256: reviewDigest,
        });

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
        summary: `[${nextStatus}] ${gate.title} signed off by ${member.display_name} (${actorRole}) (${updatedRoles.length}/${gate.required_approver_roles.length})`,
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
    // RELEASE_STAGE_PAYMENT — Fail-Closed Escrow Payout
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
      if (!targetGate) return NextResponse.json({ ok: false, error: `Gate '${gateId}' not found.` }, { status: 404 });

      if (targetGate.status !== "APPROVED") {
        return NextResponse.json(
          { ok: false, code: "GATE_NOT_APPROVED", decision: "BLOCKED_BY_ROLE_GATE", error: `Payment blocked: gate is '${targetGate.status}'.` },
          { status: 409 }
        );
      }

      if (!targetGate.is_optional_variation) {
        const blockingPrior = gates.filter(
          (g) => !g.is_optional_variation && g.stage_order <= targetGate.stage_order && g.status !== "APPROVED"
        );
        if (blockingPrior.length > 0) {
          return NextResponse.json(
            { ok: false, code: "PREREQUISITE_GATES_UNAPPROVED", decision: "BLOCKED_BY_ROLE_GATE", blockingGates: blockingPrior.map((b) => b.gate_id) },
            { status: 409 }
          );
        }
      }

      const { data: activeLiens } = await supabase
        .from("ncr_escrow_gates")
        .select("ncr_id, withholding_lien_inr")
        .ilike("project_id", projectId)
        .eq("gate_status", "LOCKED");

      if (Array.isArray(activeLiens) && activeLiens.length > 0) {
        return NextResponse.json(
          { ok: false, code: "ACTIVE_ESCROW_LIEN", decision: "BLOCKED_BY_ESCROW_GATE", openNcrIds: activeLiens.map((l) => l.ncr_id) },
          { status: 409 }
        );
      }

      const claimStatus = await claimV2DocumentLock({
        namespace: "v2_stage_payout",
        claimKey: gateId,
        ownerSignature: `${projectId}|${gateId}|${targetGate.stage_payout_inr}`,
        metadata: { projectId, gateId, requestedBy: actorId, amountInr: targetGate.stage_payout_inr },
      });

      if (claimStatus === "CONFLICT") {
        return NextResponse.json(
          { ok: false, code: "ALREADY_DISBURSED", decision: "ALREADY_DISBURSED_IDEMPOTENT", error: "Payment already disbursed." },
          { status: 409 }
        );
      }
      if (claimStatus === "ERROR") {
        return NextResponse.json({ ok: false, error: "Atomic payout lock failed; failing closed." }, { status: 503 });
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
