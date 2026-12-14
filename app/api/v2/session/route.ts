import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import {
  attachV2SessionCookie,
  clearV2SessionCookie,
  generateInviteToken,
  hashInviteToken,
  readV2SessionFromRequest,
} from "@/lib/v2/sessionAuth";
import { readAccountSessionFromRequest } from "@/lib/v2/accountAuth";
import type { CollaboratorRole } from "@/lib/v2/authorityEngine";
import { resolveMemberEffectiveCapabilities, type MemberAuthorityRow } from "@/lib/v2/rbacEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = readV2SessionFromRequest(req);
  return NextResponse.json(
    { ok: true, authenticated: Boolean(session), session },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const parsed = await parseJsonObject(req);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;
  const action = String(body.action || "").trim().toUpperCase();

  if (action === "LOGOUT") {
    const res = NextResponse.json({ ok: true, loggedOut: true });
    clearV2SessionCookie(res);
    return res;
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, error: "Supabase admin unavailable." }, { status: 503 });
  }

  // CLAIM_INVITE — Exchanges 1-tap role invite link for an HttpOnly role-locked session cookie
  if (action === "CLAIM_INVITE") {
    const rawToken = String(body.token || "").trim();
    if (rawToken.length < 16) {
      return NextResponse.json({ ok: false, code: "INVALID_INVITE", error: "Invalid invite link or token." }, { status: 400 });
    }
    const tokenHash = hashInviteToken(rawToken);
    const { data: invite } = await supabase
      .from("v2_invite_tokens")
      .select("*")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (!invite) {
      return NextResponse.json({ ok: false, code: "INVITE_NOT_FOUND", error: "Invite link is invalid or revoked." }, { status: 404 });
    }
    if (new Date(invite.expires_at).getTime() < Date.now()) {
      return NextResponse.json({ ok: false, code: "INVITE_EXPIRED", error: "This invite link has expired. Ask the project owner for a fresh link." }, { status: 410 });
    }

    const { data: member } = await supabase
      .from("v2_project_members")
      .select("*")
      .eq("project_id", invite.project_id)
      .eq("actor_id", invite.actor_id)
      .eq("active", true)
      .maybeSingle();

    if (!member) {
      return NextResponse.json({ ok: false, code: "MEMBER_INACTIVE", error: "Collaborator account is no longer active on this project." }, { status: 403 });
    }

    const account = await readAccountSessionFromRequest(req);
    if (account) {
      await supabase
        .from("v2_project_members")
        .update({
          user_id: account.userId,
          contact_email: account.email,
          contact_phone: account.phone,
        })
        .eq("project_id", member.project_id)
        .eq("actor_id", member.actor_id);
    }
    await supabase
      .from("v2_invite_tokens")
      .update({ claimed_at: new Date().toISOString() })
      .eq("token_hash", tokenHash);

    const resolvedAuth = resolveMemberEffectiveCapabilities(member as MemberAuthorityRow);
    const sessionPayload = {
      projectId: String(member.project_id),
      actorId: String(member.actor_id),
      role: member.role as CollaboratorRole,
      displayName: String(member.display_name),
      authorityTier: resolvedAuth.authorityTier,
      consoleAccess: resolvedAuth.effectiveCapabilities.has("VIEW_PRO_CONSOLE"),
    };
    const res = NextResponse.json({ ok: true, session: sessionPayload });
    attachV2SessionCookie(res, sessionPayload);
    return res;
  }

  // REFRESH_SESSION — Re-signs session cookie with latest live DB authorityTier & consoleAccess
  if (action === "REFRESH_SESSION") {
    const session = readV2SessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ ok: false, code: "SESSION_REQUIRED", error: "No active project session." }, { status: 401 });
    }
    const { data: liveMember } = await supabase
      .from("v2_project_members")
      .select("*")
      .eq("project_id", session.projectId)
      .eq("actor_id", session.actorId)
      .eq("active", true)
      .maybeSingle();
    if (!liveMember) {
      const res = NextResponse.json({ ok: false, code: "MEMBER_REVOKED_OR_INACTIVE", error: "Access revoked." }, { status: 403 });
      clearV2SessionCookie(res);
      return res;
    }
    const resolvedAuth = resolveMemberEffectiveCapabilities(liveMember as MemberAuthorityRow);
    const sessionPayload = {
      projectId: String(liveMember.project_id),
      actorId: String(liveMember.actor_id),
      role: liveMember.role as CollaboratorRole,
      displayName: String(liveMember.display_name),
      authorityTier: resolvedAuth.authorityTier,
      consoleAccess: resolvedAuth.effectiveCapabilities.has("VIEW_PRO_CONSOLE"),
    };
    const res = NextResponse.json({
      ok: true,
      session: sessionPayload,
      effectiveCapabilities: resolvedAuth.effectiveCapabilitiesList,
    });
    attachV2SessionCookie(res, sessionPayload);
    return res;
  }

  // CREATE_INVITE — Primary Owner / Endorsed Admin / MANAGE_TEAM_AND_ROLES mints invite link
  if (action === "CREATE_INVITE") {
    const session = readV2SessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ ok: false, code: "SESSION_REQUIRED", error: "Sign in first to generate invite links." }, { status: 401 });
    }
    if (!["HOMEOWNER", "ARCHITECT", "QS_FINANCE"].includes(session.role)) {
      return NextResponse.json({ ok: false, code: "INVITE_FORBIDDEN", error: `Role '${session.role}' cannot generate team invite links.` }, { status: 403 });
    }
    const targetActorId = String(body.targetActorId || "").trim();
    if (!targetActorId) {
      return NextResponse.json({ ok: false, error: "targetActorId is required." }, { status: 400 });
    }

    const { data: target } = await supabase
      .from("v2_project_members")
      .select("*")
      .eq("project_id", session.projectId)
      .eq("actor_id", targetActorId)
      .eq("active", true)
      .maybeSingle();

    if (!target) {
      return NextResponse.json({ ok: false, error: "Collaborator not found on this project." }, { status: 404 });
    }

    const { rawToken, tokenHash } = generateInviteToken();
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString(); // 7 days
    const { error } = await supabase.from("v2_invite_tokens").insert({
      token_hash: tokenHash,
      project_id: session.projectId,
      actor_id: target.actor_id,
      role: target.role,
      created_by_actor_id: session.actorId,
      expires_at: expiresAt,
    });
    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      targetActorId: target.actor_id,
      displayName: target.display_name,
      role: target.role,
      inviteToken: rawToken,
      invitePath: `/?invite=${encodeURIComponent(rawToken)}`,
      expiresAt,
    });
  }

  return NextResponse.json({ ok: false, error: `Unsupported session action '${action}'.` }, { status: 400 });
}
