import { NextRequest, NextResponse } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { getSupabaseAdmin } from "@/lib/server/supabaseAdmin";
import { attachAccountCookie } from "@/lib/v2/accountAuth";
import { findDesignation } from "@/lib/v2/stakeholderRegistry";
import type { CollaboratorRole } from "@/lib/v2/authorityEngine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeNextPath(raw: string | null): string {
  if (!raw) return "/projects";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/login")) {
    return "/projects";
  }
  return trimmed;
}

export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const typeParam = (url.searchParams.get("type") || "").trim().toLowerCase();
  const invite = (url.searchParams.get("invite") || "").trim();
  const nextPath = safeNextPath(url.searchParams.get("next"));

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

  const failRedirect = (reason: string) => {
    const dest = new URL("/login", url.origin);
    dest.searchParams.set("authError", reason);
    if (invite) dest.searchParams.set("invite", invite);
    return NextResponse.redirect(dest);
  };

  if (!supabaseUrl || !supabaseAnonKey) {
    return failRedirect("supabase_not_configured");
  }

  const pendingCookies: Array<{ name: string; value: string; options: CookieOptions }> = [];
  const supabaseAuth = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      get(name: string) {
        return req.cookies.get(name)?.value;
      },
      set(name: string, value: string, options: CookieOptions) {
        pendingCookies.push({ name, value, options });
      },
      remove(name: string, options: CookieOptions) {
        pendingCookies.push({ name, value: "", options: { ...options, maxAge: 0 } });
      },
    },
  });

  const applyPendingCookies = (res: NextResponse) => {
    for (const c of pendingCookies) {
      res.cookies.set({ name: c.name, value: c.value, ...c.options });
    }
    return res;
  };

  try {
    if (code) {
      const { error } = await supabaseAuth.auth.exchangeCodeForSession(code);
      if (error) return applyPendingCookies(failRedirect("code_exchange_failed"));
    } else if (tokenHash && typeParam) {
      const allowedTypes = ["signup", "email", "recovery", "magiclink", "invite", "email_change"] as const;
      type OtpType = (typeof allowedTypes)[number];
      if (!allowedTypes.includes(typeParam as OtpType)) {
        return applyPendingCookies(failRedirect("invalid_token_type"));
      }
      const { error } = await supabaseAuth.auth.verifyOtp({
        token_hash: tokenHash,
        type: typeParam as OtpType,
      });
      if (error) return applyPendingCookies(failRedirect("verification_expired"));
    } else {
      return failRedirect("missing_auth_code");
    }

    const {
      data: { user },
      error: userErr,
    } = await supabaseAuth.auth.getUser();
    if (userErr || !user || !user.email) {
      return applyPendingCookies(failRedirect("session_lookup_failed"));
    }

    if (typeParam === "recovery") {
      const resetDest = new URL("/login", url.origin);
      resetDest.searchParams.set("mode", "reset");
      return applyPendingCookies(NextResponse.redirect(resetDest));
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      return applyPendingCookies(failRedirect("account_service_unavailable"));
    }

    const normalizedEmail = user.email.trim().toLowerCase();
    const { data: v2User } = await admin
      .from("v2_users")
      .select("*")
      .eq("email", normalizedEmail)
      .maybeSingle();

    if (v2User) {
      let verificationStatus = String(v2User.verification_status || "VERIFIED_CONTACT") as
        | "PENDING_VERIFICATION"
        | "VERIFIED_CONTACT"
        | "VERIFIED_PRO";

      if (verificationStatus === "PENDING_VERIFICATION" && user.email_confirmed_at) {
        verificationStatus = v2User.credential_number ? "VERIFIED_PRO" : "VERIFIED_CONTACT";
        await admin
          .from("v2_users")
          .update({ verification_status: verificationStatus })
          .eq("user_id", v2User.user_id);
      }

      const designation = findDesignation(v2User.designation_code);
      const sessionPayload = {
        userId: String(v2User.user_id),
        email: String(v2User.email),
        fullName: String(v2User.full_name),
        phone: String(v2User.phone),
        designationCode: String(v2User.designation_code),
        designationLabel: String(v2User.designation_label),
        mappedRole: v2User.mapped_governance_role as CollaboratorRole,
        consoleAccess: designation
          ? designation.consoleAccess
          : !["HOMEOWNER", "SUPERVISOR"].includes(v2User.mapped_governance_role),
        organizationName: v2User.organization_name || null,
        credentialNumber: v2User.credential_number || null,
        verificationStatus,
      };

      const dest = invite
        ? new URL(`/login?invite=${encodeURIComponent(invite)}&autoClaim=1`, url.origin)
        : new URL(nextPath, url.origin);
      const res = NextResponse.redirect(dest);
      await attachAccountCookie(res, sessionPayload);
      return applyPendingCookies(res);
    }

    const onboardDest = new URL("/login", url.origin);
    onboardDest.searchParams.set("oauth", "complete");
    if (invite) onboardDest.searchParams.set("invite", invite);
    return applyPendingCookies(NextResponse.redirect(onboardDest));
  } catch {
    return applyPendingCookies(failRedirect("callback_error"));
  }
}
