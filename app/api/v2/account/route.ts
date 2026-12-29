import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import { createClient as createSupabaseSsrClient } from "@/lib/supabase/server";
import { parseJsonObject } from "@/lib/governance/parseJsonBody";
import {
  attachAccountCookie,
  clearAccountCookie,
  readAccountSessionFromRequest,
} from "@/lib/v2/accountAuth";
import { hashPassword, verifyPassword } from "@/lib/v2/passwordHash";
import { findDesignation } from "@/lib/v2/stakeholderRegistry";
import { attachV2SessionCookie, clearV2SessionCookie } from "@/lib/v2/sessionAuth";
import type { CollaboratorRole } from "@/lib/v2/authorityEngine";
import { resolveMemberEffectiveCapabilities, type MemberAuthorityRow } from "@/lib/v2/rbacEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const account = await readAccountSessionFromRequest(req);
  if (!account) {
    let pendingOAuthUser: { email: string; fullName: string; provider: string; emailVerified: boolean } | null = null;
    try {
      const sbAuth = await createSupabaseSsrClient();
      const { data: { user } } = await sbAuth.auth.getUser();
      if (user?.email) {
        const meta = (user.user_metadata || {}) as Record<string, unknown>;
        const appMeta = (user.app_metadata || {}) as Record<string, unknown>;
        pendingOAuthUser = {
          email: user.email.trim().toLowerCase(),
          fullName: String(meta.full_name || meta.name || "").trim(),
          provider: String(appMeta.provider || "email"),
          emailVerified: Boolean(user.email_confirmed_at),
        };
      }
    } catch {
      // Supabase SSR not configured or no active OAuth cookie
    }
    return NextResponse.json(
      { ok: true, authenticated: false, account: null, projects: [], pendingOAuthUser },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, error: "Supabase admin unavailable." }, { status: 503 });
  }

  // Fetch ONLY real projects where this authenticated user is an active member (zero leakage)
  const { data: memberships } = await supabase
    .from("v2_project_members")
    .select("project_id, actor_id, display_name, role, designation_label, license_ref")
    .or(`user_id.eq.${account.userId},contact_email.eq.${account.email}`)
    .eq("active", true);

  const memList = memberships || [];
  const projectIds = Array.from(new Set(memList.map((m: any) => m.project_id)));

  let projects: any[] = [];
  if (projectIds.length > 0) {
    const { data: projRows } = await supabase
      .from("v2_projects")
      .select("project_id, project_name, scale_tier, contract_value_inr, status, created_at")
      .in("project_id", projectIds)
      .order("created_at", { ascending: false });

    projects = (projRows || []).map((p: any) => {
      const m = memList.find((x: any) => x.project_id === p.project_id);
      return {
        ...p,
        myActorId: m?.actor_id || null,
        myRole: m?.role || account.mappedRole,
        myDesignation: m?.designation_label || account.designationLabel,
      };
    });
  }

  return NextResponse.json(
    { ok: true, authenticated: true, account, projects },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  try {
    const parsed = await parseJsonObject(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    const action = String(body.action || "").trim().toUpperCase();

    if (action === "LOGOUT") {
      try {
        const sbAuth = await createSupabaseSsrClient();
        await sbAuth.auth.signOut();
      } catch {
        // Ignore if Supabase SSR is unavailable
      }
      const res = NextResponse.json({ ok: true, loggedOut: true });
      clearAccountCookie(res);
      clearV2SessionCookie(res);
      return res;
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ ok: false, error: "Supabase admin unavailable." }, { status: 503 });
    }

    // ------------------------------------------------------------------
    // SIGNUP — Verified Account Creation with 29-Role Designation & Credentials
    // ------------------------------------------------------------------
    if (action === "SIGNUP") {
      const fullName = String(body.fullName || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const phone = String(body.phone || "").trim();
      const designationCode = String(body.designationCode || "").trim().toUpperCase();
      const organizationName = String(body.organizationName || "").trim() || null;
      const cityState = String(body.cityState || "").trim() || null;
      const credentialNumber = String(body.credentialNumber || "").trim() || null;

      if (fullName.length < 2) {
        return NextResponse.json({ ok: false, error: "Enter your full name." }, { status: 400 });
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json({ ok: false, error: "Enter a valid email address." }, { status: 400 });
      }
      if (password.length < 8) {
        return NextResponse.json({ ok: false, error: "Password must be at least 8 characters." }, { status: 400 });
      }
      if (phone.replace(/\D/g, "").length < 10) {
        return NextResponse.json({ ok: false, error: "Enter a valid 10+ digit contact phone number for verification." }, { status: 400 });
      }

      const designation = findDesignation(designationCode);
      if (!designation) {
        return NextResponse.json({ ok: false, error: "Select a valid stakeholder designation from the directory." }, { status: 400 });
      }
      if (designation.requiresOrganization && !organizationName) {
        return NextResponse.json(
          { ok: false, error: `Firm / Organization name is required for '${designation.label}'.` },
          { status: 400 }
        );
      }
      if (designation.credentialRequired && !credentialNumber) {
        return NextResponse.json(
          { ok: false, error: `${designation.credentialLabel} is required to verify '${designation.label}'.` },
          { status: 400 }
        );
      }

      const requireEmailVerification = Boolean(body.requireEmailVerification);
      const { data: existing } = await supabase
        .from("v2_users")
        .select("user_id, verification_status")
        .eq("email", email)
        .maybeSingle();
      if (existing) {
        if (existing.verification_status === "PENDING_VERIFICATION") {
          return NextResponse.json(
            {
              ok: false,
              code: "EMAIL_PENDING_VERIFICATION",
              error: "This email is already registered and awaiting verification. Check your inbox or click Resend Verification.",
            },
            { status: 409 }
          );
        }
        return NextResponse.json(
          { ok: false, code: "EMAIL_ALREADY_REGISTERED", error: "An account with this email already exists. Please sign in." },
          { status: 409 }
        );
      }

      const userId = `u_${Date.now().toString(36)}_${crypto.randomBytes(5).toString("hex")}`;
      const verificationStatus = requireEmailVerification
        ? "PENDING_VERIFICATION"
        : credentialNumber
        ? "VERIFIED_PRO"
        : "VERIFIED_CONTACT";

      const { error: insErr } = await supabase.from("v2_users").insert({
        user_id: userId,
        email,
        password_hash: hashPassword(password),
        full_name: fullName,
        phone,
        designation_code: designation.code,
        designation_label: designation.label,
        stakeholder_group: designation.group,
        mapped_governance_role: designation.mappedRole,
        organization_name: organizationName,
        city_state: cityState,
        credential_type: designation.credentialLabel,
        credential_number: credentialNumber,
        verification_status: verificationStatus,
        profile_completed: true,
      });
      if (insErr) {
        return NextResponse.json({ ok: false, error: insErr.message }, { status: 500 });
      }

      if (requireEmailVerification) {
        return NextResponse.json({
          ok: true,
          requiresEmailVerification: true,
          email,
          userId,
        });
      }

      const sessionPayload = {
        userId,
        email,
        fullName,
        phone,
        designationCode: designation.code,
        designationLabel: designation.label,
        mappedRole: designation.mappedRole,
        consoleAccess: designation.consoleAccess,
        organizationName,
        credentialNumber,
        verificationStatus: verificationStatus as "VERIFIED_PRO" | "VERIFIED_CONTACT",
      };

      const res = NextResponse.json({ ok: true, account: sessionPayload });
      await attachAccountCookie(res, sessionPayload);
      return res;
    }

    // ------------------------------------------------------------------
    // LOGIN — Email + Password Verification
    // ------------------------------------------------------------------
    if (action === "LOGIN") {
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      if (!email || !password) {
        return NextResponse.json({ ok: false, error: "Enter email and password." }, { status: 400 });
      }

      const { data: user } = await supabase.from("v2_users").select("*").eq("email", email).maybeSingle();
      if (!user || !verifyPassword(password, String(user.password_hash || ""))) {
        return NextResponse.json({ ok: false, code: "INVALID_CREDENTIALS", error: "Invalid email or password." }, { status: 401 });
      }

      let effectiveVerificationStatus = String(user.verification_status || "VERIFIED_CONTACT") as
        | "PENDING_VERIFICATION"
        | "VERIFIED_CONTACT"
        | "VERIFIED_PRO";

      if (effectiveVerificationStatus === "PENDING_VERIFICATION") {
        let confirmedInSupabase = false;
        try {
          const sbAuth = await createSupabaseSsrClient();
          const { data: authData, error: authErr } = await sbAuth.auth.signInWithPassword({ email, password });
          if (!authErr && authData.user?.email_confirmed_at) {
            confirmedInSupabase = true;
          }
        } catch {
          confirmedInSupabase = false;
        }
        if (!confirmedInSupabase) {
          return NextResponse.json(
            {
              ok: false,
              code: "EMAIL_NOT_VERIFIED",
              error: "Please verify your email address before signing in. Check your inbox or click Resend Verification.",
            },
            { status: 403 }
          );
        }
        effectiveVerificationStatus = user.credential_number ? "VERIFIED_PRO" : "VERIFIED_CONTACT";
        await supabase
          .from("v2_users")
          .update({ verification_status: effectiveVerificationStatus })
          .eq("user_id", user.user_id);
      }

      const designation = findDesignation(user.designation_code);
      const sessionPayload = {
        userId: String(user.user_id),
        email: String(user.email),
        fullName: String(user.full_name),
        phone: String(user.phone),
        designationCode: String(user.designation_code),
        designationLabel: String(user.designation_label),
        mappedRole: user.mapped_governance_role as CollaboratorRole,
        consoleAccess: designation ? designation.consoleAccess : !["HOMEOWNER", "SUPERVISOR"].includes(user.mapped_governance_role),
        organizationName: user.organization_name || null,
        credentialNumber: user.credential_number || null,
        verificationStatus: effectiveVerificationStatus,
      };

      const res = NextResponse.json({ ok: true, account: sessionPayload });
      await attachAccountCookie(res, sessionPayload);
      return res;
    }

    // ------------------------------------------------------------------
    // SELECT_PROJECT — Switches Active Scoped Project Cookie After Membership Check
    // ------------------------------------------------------------------
    // ------------------------------------------------------------------
    // COMPLETE_OAUTH_SIGNUP — First-Time Google OAuth Profile Completion
    // ------------------------------------------------------------------
    if (action === "COMPLETE_OAUTH_SIGNUP") {
      let authEmail = "";
      let authConfirmed = false;
      try {
        const sbAuth = await createSupabaseSsrClient();
        const { data: { user: sbUser } } = await sbAuth.auth.getUser();
        if (sbUser?.email) {
          authEmail = sbUser.email.trim().toLowerCase();
          authConfirmed = Boolean(sbUser.email_confirmed_at);
        }
      } catch {
        // handled below
      }
      if (!authEmail || !authConfirmed) {
        return NextResponse.json(
          { ok: false, code: "OAUTH_SESSION_REQUIRED", error: "Please sign in with Google first to verify your email." },
          { status: 401 }
        );
      }

      const { data: existing } = await supabase.from("v2_users").select("*").eq("email", authEmail).maybeSingle();
      if (existing) {
        const existingDesig = findDesignation(existing.designation_code);
        const existingPayload = {
          userId: String(existing.user_id),
          email: String(existing.email),
          fullName: String(existing.full_name),
          phone: String(existing.phone),
          designationCode: String(existing.designation_code),
          designationLabel: String(existing.designation_label),
          mappedRole: existing.mapped_governance_role as CollaboratorRole,
          consoleAccess: existingDesig
            ? existingDesig.consoleAccess
            : !["HOMEOWNER", "SUPERVISOR"].includes(existing.mapped_governance_role),
          organizationName: existing.organization_name || null,
          credentialNumber: existing.credential_number || null,
          verificationStatus: (existing.credential_number ? "VERIFIED_PRO" : "VERIFIED_CONTACT") as "VERIFIED_PRO" | "VERIFIED_CONTACT",
        };
        const res = NextResponse.json({ ok: true, account: existingPayload });
        await attachAccountCookie(res, existingPayload);
        return res;
      }

      const fullName = String(body.fullName || "").trim();
      const phone = String(body.phone || "").trim();
      const designationCode = String(body.designationCode || "").trim().toUpperCase();
      const organizationName = String(body.organizationName || "").trim() || null;
      const cityState = String(body.cityState || "").trim() || null;
      const credentialNumber = String(body.credentialNumber || "").trim() || null;

      if (fullName.length < 2) {
        return NextResponse.json({ ok: false, error: "Enter your full name." }, { status: 400 });
      }
      if (phone.replace(/\D/g, "").length < 10) {
        return NextResponse.json({ ok: false, error: "Enter a valid 10+ digit contact phone number for verification." }, { status: 400 });
      }

      const designation = findDesignation(designationCode);
      if (!designation) {
        return NextResponse.json({ ok: false, error: "Select a valid stakeholder designation from the directory." }, { status: 400 });
      }
      if (designation.requiresOrganization && !organizationName) {
        return NextResponse.json(
          { ok: false, error: `Firm / Organization name is required for '${designation.label}'.` },
          { status: 400 }
        );
      }
      if (designation.credentialRequired && !credentialNumber) {
        return NextResponse.json(
          { ok: false, error: `${designation.credentialLabel} is required to verify '${designation.label}'.` },
          { status: 400 }
        );
      }

      const userId = `u_${Date.now().toString(36)}_${crypto.randomBytes(5).toString("hex")}`;
      const verificationStatus = (credentialNumber ? "VERIFIED_PRO" : "VERIFIED_CONTACT") as "VERIFIED_PRO" | "VERIFIED_CONTACT";
      const randomOAuthPassword = crypto.randomBytes(32).toString("hex");

      const { error: insErr } = await supabase.from("v2_users").insert({
        user_id: userId,
        email: authEmail,
        password_hash: hashPassword(randomOAuthPassword),
        full_name: fullName,
        phone,
        designation_code: designation.code,
        designation_label: designation.label,
        stakeholder_group: designation.group,
        mapped_governance_role: designation.mappedRole,
        organization_name: organizationName,
        city_state: cityState,
        credential_type: designation.credentialLabel,
        credential_number: credentialNumber,
        verification_status: verificationStatus,
        profile_completed: true,
      });
      if (insErr) {
        return NextResponse.json({ ok: false, error: insErr.message }, { status: 500 });
      }

      const sessionPayload = {
        userId,
        email: authEmail,
        fullName,
        phone,
        designationCode: designation.code,
        designationLabel: designation.label,
        mappedRole: designation.mappedRole,
        consoleAccess: designation.consoleAccess,
        organizationName,
        credentialNumber,
        verificationStatus,
      };
      const res = NextResponse.json({ ok: true, account: sessionPayload });
      await attachAccountCookie(res, sessionPayload);
      return res;
    }

    // ------------------------------------------------------------------
    // SYNC_PASSWORD_RESET — Syncs New Password After Supabase Recovery Link
    // ------------------------------------------------------------------
    if (action === "SYNC_PASSWORD_RESET") {
      const newPassword = String(body.password || "");
      if (newPassword.length < 8) {
        return NextResponse.json({ ok: false, error: "Password must be at least 8 characters." }, { status: 400 });
      }
      const sbAuth = await createSupabaseSsrClient();
      const { data: { user: sbUser } } = await sbAuth.auth.getUser();
      if (!sbUser?.email) {
        return NextResponse.json(
          { ok: false, code: "RECOVERY_SESSION_EXPIRED", error: "Password reset link expired. Request a new reset email." },
          { status: 401 }
        );
      }
      const { error: updErr } = await sbAuth.auth.updateUser({ password: newPassword });
      if (updErr) {
        return NextResponse.json({ ok: false, error: updErr.message }, { status: 400 });
      }

      const authEmail = sbUser.email.trim().toLowerCase();
      const { data: v2User } = await supabase.from("v2_users").select("*").eq("email", authEmail).maybeSingle();
      if (v2User) {
        const nextStatus =
          v2User.verification_status === "PENDING_VERIFICATION"
            ? v2User.credential_number
              ? "VERIFIED_PRO"
              : "VERIFIED_CONTACT"
            : v2User.verification_status;
        await supabase
          .from("v2_users")
          .update({ password_hash: hashPassword(newPassword), verification_status: nextStatus })
          .eq("user_id", v2User.user_id);

        const desig = findDesignation(v2User.designation_code);
        const sessionPayload = {
          userId: String(v2User.user_id),
          email: String(v2User.email),
          fullName: String(v2User.full_name),
          phone: String(v2User.phone),
          designationCode: String(v2User.designation_code),
          designationLabel: String(v2User.designation_label),
          mappedRole: v2User.mapped_governance_role as CollaboratorRole,
          consoleAccess: desig
            ? desig.consoleAccess
            : !["HOMEOWNER", "SUPERVISOR"].includes(v2User.mapped_governance_role),
          organizationName: v2User.organization_name || null,
          credentialNumber: v2User.credential_number || null,
          verificationStatus: nextStatus as "PENDING_VERIFICATION" | "VERIFIED_CONTACT" | "VERIFIED_PRO",
        };
        const res = NextResponse.json({ ok: true, account: sessionPayload });
        await attachAccountCookie(res, sessionPayload);
        return res;
      }
      return NextResponse.json({ ok: true, passwordUpdated: true });
    }

    if (action === "SELECT_PROJECT") {
      const account = await readAccountSessionFromRequest(req);
      if (!account) {
        return NextResponse.json({ ok: false, code: "ACCOUNT_REQUIRED", error: "Sign in first." }, { status: 401 });
      }
      const projectId = String(body.projectId || "").trim().toLowerCase();
      if (!projectId) {
        return NextResponse.json({ ok: false, error: "projectId is required." }, { status: 400 });
      }

      const { data: member } = await supabase
        .from("v2_project_members")
        .select("*")
        .eq("project_id", projectId)
        .or(`user_id.eq.${account.userId},contact_email.eq.${account.email}`)
        .eq("active", true)
        .maybeSingle();

      if (!member) {
        return NextResponse.json(
          { ok: false, code: "NOT_A_PROJECT_MEMBER", error: "You are not a verified collaborator on this project." },
          { status: 403 }
        );
      }

      const resolvedAuth = resolveMemberEffectiveCapabilities(member as MemberAuthorityRow);
      const hasConsoleAccess = resolvedAuth.effectiveCapabilities.has("VIEW_PRO_CONSOLE");
      const res = NextResponse.json({
        ok: true,
        projectId,
        actorId: member.actor_id,
        role: member.role,
        authorityTier: resolvedAuth.authorityTier,
        consoleAccess: hasConsoleAccess,
      });
      attachV2SessionCookie(res, {
        projectId,
        actorId: String(member.actor_id),
        role: member.role as CollaboratorRole,
        displayName: String(member.display_name),
        authorityTier: resolvedAuth.authorityTier,
        consoleAccess: hasConsoleAccess,
      });
      return res;
    }

    // ------------------------------------------------------------------
    // LEAVE_PROJECT — Clears active project cookie to return cleanly to /projects
    // ------------------------------------------------------------------
    if (action === "LEAVE_PROJECT") {
      const res = NextResponse.json({ ok: true });
      clearV2SessionCookie(res);
      return res;
    }

    // ------------------------------------------------------------------
    // DELETE_ACCOUNT — Self-delete own verified account (clean teardown support)
    // ------------------------------------------------------------------
    if (action === "DELETE_ACCOUNT") {
      const account = await readAccountSessionFromRequest(req);
      if (!account) {
        return NextResponse.json({ ok: false, code: "ACCOUNT_REQUIRED", error: "Sign in first." }, { status: 401 });
      }
      await supabase.from("v2_users").delete().eq("user_id", account.userId);
      const res = NextResponse.json({ ok: true, deletedUserId: account.userId });
      clearAccountCookie(res);
      clearV2SessionCookie(res);
      return res;
    }

    return NextResponse.json({ ok: false, error: `Unsupported account action '${action}'.` }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Account service error." },
      { status: 500 }
    );
  }
}
