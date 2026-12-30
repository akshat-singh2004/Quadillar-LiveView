"use client";

import Link from "next/link";
import { SUPPORT_EMAIL, supportMailto } from "@/lib/brand/contact";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
import { supabase, hasSupabaseConfig } from "@/lib/supabaseClient";
import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Building2,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import {
  findDesignation,
  STAKEHOLDER_DESIGNATIONS,
  STAKEHOLDER_GROUPS,
} from "@/lib/v2/stakeholderRegistry";

type AuthMode = "LOGIN" | "SIGNUP" | "VERIFY_EMAIL" | "FORGOT" | "RESET";

interface PendingOAuthUser {
  email: string;
  fullName: string;
  provider: string;
  emailVerified: boolean;
}

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  code_exchange_failed: "Google or email sign-in link could not be verified. Please try again.",
  verification_expired: "This verification or reset link has expired. Request a fresh link below.",
  missing_auth_code: "Incomplete authentication callback. Please sign in again.",
  session_lookup_failed: "Could not read your verified session. Please try signing in again.",
  supabase_not_configured: "Supabase Auth is not configured in this environment.",
  account_service_unavailable: "Account service is temporarily unavailable. Please retry in a moment.",
  invalid_token_type: "Unsupported verification link type.",
  callback_error: "Authentication callback encountered an error. Please try again.",
};

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.29 14.29A7.2 7.2 0 0 1 4.91 12c0-.79.14-1.56.38-2.29v-3.1H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61l4 3.1c.94-2.84 3.59-4.95 6.71-4.95Z"
      />
    </svg>
  );
}

function safeRedirectTarget(raw: string | null): string {
  if (!raw) return "/projects";
  const t = raw.trim();
  if (!t.startsWith("/") || t.startsWith("//") || t.startsWith("/login")) return "/projects";
  return t;
}

export default function LoginAndVerificationPage() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("LOGIN");
  const [signupStep, setSignupStep] = useState<1 | 2>(1);
  const [busy, setBusy] = useState<boolean>(false);
  const [googleBusy, setGoogleBusy] = useState<boolean>(false);
  const [resendBusy, setResendBusy] = useState<boolean>(false);
  const [resendCooldown, setResendCooldown] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [unverifiedLoginEmail, setUnverifiedLoginEmail] = useState<string | null>(null);
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState<string>("");
  const [pendingInvite, setPendingInvite] = useState<string | null>(null);
  const [nextPath, setNextPath] = useState<string>("/projects");
  const [oauthPending, setOauthPending] = useState<PendingOAuthUser | null>(null);

  // Login fields
  const [loginEmail, setLoginEmail] = useState<string>("");
  const [loginPassword, setLoginPassword] = useState<string>("");

  // Forgot / Reset password fields
  const [forgotEmail, setForgotEmail] = useState<string>("");
  const [newPassword, setNewPassword] = useState<string>("");
  const [confirmNewPassword, setConfirmNewPassword] = useState<string>("");

  // Signup Step 1 — Identity & Comprehensive Role Designation
  const [fullName, setFullName] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [designationCode, setDesignationCode] = useState<string>("");

  // Signup Step 2 — Contact & Credential Verification
  const [phone, setPhone] = useState<string>("");
  const [cityState, setCityState] = useState<string>("");
  const [organizationName, setOrganizationName] = useState<string>("");
  const [credentialNumber, setCredentialNumber] = useState<string>("");
  const [acceptedLegal, setAcceptedLegal] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const inv = params.get("invite");
    const autoClaim = params.get("autoClaim") === "1";
    const authErr = params.get("authError");
    const oauthFlag = params.get("oauth");
    const modeParam = (params.get("mode") || "").toLowerCase();
    const nextParam = params.get("next");

    if (nextParam) setNextPath(safeRedirectTarget(nextParam));

    if (inv) {
      setPendingInvite(inv);
      if (autoClaim) {
        setBusy(true);
        fetch("/api/v2/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "CLAIM_INVITE", token: inv }),
        })
          .then((res) => {
            router.replace(res.ok ? "/" : "/projects");
          })
          .catch(() => router.replace("/projects"))
          .finally(() => setBusy(false));
        return;
      }
      setMode("SIGNUP");
    }

    if (authErr) {
      setError(AUTH_ERROR_MESSAGES[authErr] || "Authentication could not be completed. Please try again.");
    }

    if (modeParam === "reset") {
      setMode("RESET");
      setNotice("Recovery link verified. Choose a new password (at least 8 characters) to finish.");
      return;
    }

    if (oauthFlag === "complete") {
      fetch("/api/v2/account", { cache: "no-store" })
        .then((r) => r.json())
        .then((data) => {
          if (data?.authenticated) {
            router.replace(safeRedirectTarget(nextParam));
            return;
          }
          if (data?.pendingOAuthUser?.email) {
            const pending: PendingOAuthUser = data.pendingOAuthUser;
            setOauthPending(pending);
            setEmail(pending.email);
            if (pending.fullName) setFullName(pending.fullName);
            setMode("SIGNUP");
            setSignupStep(1);
            setNotice("Google email verified. Complete your stakeholder role and contact details to unlock your workspace.");
          } else {
            setError("Google sign-in session expired. Click Continue with Google again.");
          }
        })
        .catch(() => {
          setError("Could not verify Google sign-in session. Please try again.");
        });
    }
  }, [router]);

  const selectedDesignation = useMemo(
    () => (designationCode ? findDesignation(designationCode) : undefined),
    [designationCode]
  );

  const completePostAuthRedirect = async () => {
    if (pendingInvite) {
      const claimRes = await fetch("/api/v2/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "CLAIM_INVITE", token: pendingInvite }),
      });
      if (claimRes.ok) {
        router.replace("/");
        return;
      }
    }
    router.replace(nextPath || "/projects");
  };

  const handleGoogleSignIn = async () => {
    if (!hasSupabaseConfig) {
      setError("Google Sign-In requires Supabase Auth environment variables.");
      return;
    }
    setGoogleBusy(true);
    setError(null);
    setNotice(null);
    setUnverifiedLoginEmail(null);
    try {
      const cb = new URL("/auth/callback", window.location.origin);
      if (pendingInvite) cb.searchParams.set("invite", pendingInvite);
      if (nextPath && nextPath !== "/projects") cb.searchParams.set("next", nextPath);

      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: cb.toString(),
          queryParams: { prompt: "select_account" },
        },
      });
      if (oauthErr) {
        setError(oauthErr.message || "Could not start Google Sign-In.");
        setGoogleBusy(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start Google Sign-In.");
      setGoogleBusy(false);
    }
  };

  const handleSwitchOAuthAccount = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (hasSupabaseConfig) {
        await supabase.auth.signOut();
      }
      setOauthPending(null);
      setEmail("");
      setFullName("");
      setSignupStep(1);
      setMode("LOGIN");
      router.replace(pendingInvite ? `/login?invite=${encodeURIComponent(pendingInvite)}` : "/login");
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async (targetEmail: string) => {
    const cleanEmail = targetEmail.trim().toLowerCase();
    if (!cleanEmail || !hasSupabaseConfig || resendCooldown > 0) return;
    setResendBusy(true);
    setError(null);
    setNotice(null);
    try {
      const cb = new URL("/auth/callback", window.location.origin);
      if (pendingInvite) cb.searchParams.set("invite", pendingInvite);
      const { error: resendErr } = await supabase.auth.resend({
        type: "signup",
        email: cleanEmail,
        options: { emailRedirectTo: cb.toString() },
      });
      if (resendErr) {
        setError(resendErr.message || "Could not resend verification email. Please wait a minute and try again.");
      } else {
        setNotice(`Verification link sent to ${cleanEmail}. Check your inbox and spam folder.`);
        setResendCooldown(45);
      }
    } finally {
      setResendBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    setUnverifiedLoginEmail(null);
    try {
      const cleanEmail = loginEmail.trim().toLowerCase();
      const res = await fetch("/api/v2/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "LOGIN",
          email: cleanEmail,
          password: loginPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.code === "EMAIL_NOT_VERIFIED") {
          setUnverifiedLoginEmail(cleanEmail);
        }
        setError(json.error || "Sign-in failed.");
        return;
      }
      await completePostAuthRedirect();
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = (forgotEmail || loginEmail).trim().toLowerCase();
    setError(null);
    setNotice(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (!hasSupabaseConfig) {
      setError("Password reset email requires Supabase Auth configuration.");
      return;
    }
    setBusy(true);
    try {
      const cb = new URL("/auth/callback", window.location.origin);
      cb.searchParams.set("type", "recovery");
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: cb.toString(),
      });
      if (resetErr) {
        setError(resetErr.message || "Could not send password reset email.");
        return;
      }
      setNotice(`If an account exists for ${cleanEmail}, a password reset link is on its way.`);
    } finally {
      setBusy(false);
    }
  };

  const handleCompletePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/v2/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SYNC_PASSWORD_RESET", password: newPassword }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not update password.");
        return;
      }
      if (json.account) {
        await completePostAuthRedirect();
        return;
      }
      setNotice("Password updated successfully. Sign in with your new password.");
      setMode("LOGIN");
      setNewPassword("");
      setConfirmNewPassword("");
    } finally {
      setBusy(false);
    }
  };

  const handleContinueStep1 = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (fullName.trim().length < 2) {
      setError("Enter your full legal name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    if (!oauthPending && password.length < 8) {
      setError("Create a password of at least 8 characters.");
      return;
    }
    if (!designationCode || !selectedDesignation) {
      setError("Select your primary construction stakeholder designation to continue.");
      return;
    }
    setSignupStep(2);
  };

  const handleCompleteSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const cleanEmail = email.trim().toLowerCase();

      // Path A: First-time Google OAuth user (email already verified by Google)
      if (oauthPending) {
        const res = await fetch("/api/v2/account", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "COMPLETE_OAUTH_SIGNUP",
            fullName: fullName.trim(),
            designationCode,
            phone: phone.trim(),
            cityState: cityState.trim(),
            organizationName: organizationName.trim(),
            credentialNumber: credentialNumber.trim(),
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || "Could not complete Google profile setup.");
          return;
        }
        await completePostAuthRedirect();
        return;
      }

      // Path B: Standard Email + Password Sign-Up with Verification
      const res = await fetch("/api/v2/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SIGNUP",
          requireEmailVerification: hasSupabaseConfig,
          fullName: fullName.trim(),
          email: cleanEmail,
          password,
          designationCode,
          phone: phone.trim(),
          cityState: cityState.trim(),
          organizationName: organizationName.trim(),
          credentialNumber: credentialNumber.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.code === "EMAIL_PENDING_VERIFICATION") {
          setPendingVerifyEmail(cleanEmail);
          setMode("VERIFY_EMAIL");
          setError(json.error || "This email is awaiting verification.");
          return;
        }
        setError(json.error || "Could not create verified account.");
        return;
      }

      if (json.requiresEmailVerification && hasSupabaseConfig) {
        const cb = new URL("/auth/callback", window.location.origin);
        if (pendingInvite) cb.searchParams.set("invite", pendingInvite);
        if (nextPath && nextPath !== "/projects") cb.searchParams.set("next", nextPath);

        const { data: sbData, error: sbErr } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: cb.toString(),
            data: { full_name: fullName.trim() },
          },
        });

        if (sbErr) {
          setPendingVerifyEmail(cleanEmail);
          setMode("VERIFY_EMAIL");
          setError(
            `Account created, but verification email could not be sent yet (${sbErr.message}). Click Resend Verification once SMTP is ready.`
          );
          return;
        }

        // If Confirm Email is disabled in Supabase Auth settings, auto-promote & enter immediately
        if (sbData.session && sbData.user?.email_confirmed_at) {
          const loginRes = await fetch("/api/v2/account", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "LOGIN", email: cleanEmail, password }),
          });
          if (loginRes.ok) {
            await completePostAuthRedirect();
            return;
          }
        }

        setPendingVerifyEmail(cleanEmail);
        setResendCooldown(45);
        setMode("VERIFY_EMAIL");
        return;
      }

      await completePostAuthRedirect();
    } finally {
      setBusy(false);
    }
  };

  const showModeTabs = mode === "LOGIN" || (mode === "SIGNUP" && !oauthPending);

  return (
    <div className="min-h-[100dvh] bg-[#F5F5F7] text-[#1D1D1F] flex flex-col justify-between px-3.5 py-4 sm:p-8 pt-safe pb-safe">
      {/* Minimal Brand Header — Zero Navigation Tabs */}
      <div className="max-w-5xl w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-2xl bg-[#1D1D1F] text-white flex items-center justify-center font-semibold text-base shadow-sm">
            Q
          </div>
          <div>
            <div className="font-semibold text-[15px] tracking-tight">Quadillar LiveView</div>
            <div className="text-[11px] text-black/50">Universal Construction Governance OS</div>
          </div>
        </div>
        <div className="hidden sm:flex text-[11px] text-black/50 items-center gap-1.5">
          <Lock className="w-3.5 h-3.5" /> Verified Identity Required
        </div>
      </div>

      {/* Center Auth & Role-Verification Card */}
      <main className="max-w-xl w-full mx-auto my-8">
        {pendingInvite && (
          <div className="mb-4 rounded-2xl bg-emerald-50 border border-emerald-500/30 px-4 py-3 text-xs text-emerald-950 flex items-start gap-2.5">
            <KeyRound className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Project Invite Detected</div>
              <div className="opacity-85 mt-0.5">
                Sign in or create your verified stakeholder profile below to unlock your assigned project workspace immediately.
              </div>
            </div>
          </div>
        )}

        <div className="rounded-3xl bg-white/95 backdrop-blur-xl border border-black/[0.08] p-4 sm:p-8 shadow-[0_12px_40px_rgba(0,0,0,0.05)] space-y-5 sm:space-y-6">
          {/* Mode Switch */}
          {showModeTabs && (
            <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#F5F5F7] border border-black/[0.05]">
              <button
                type="button"
                onClick={() => {
                  setMode("LOGIN");
                  setError(null);
                  setNotice(null);
                  setUnverifiedLoginEmail(null);
                }}
                className={`py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  mode === "LOGIN" ? "bg-white text-[#1D1D1F] shadow-sm" : "text-black/55 hover:text-black"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("SIGNUP");
                  setSignupStep(1);
                  setError(null);
                  setNotice(null);
                  setUnverifiedLoginEmail(null);
                }}
                className={`py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  mode === "SIGNUP" ? "bg-white text-[#1D1D1F] shadow-sm" : "text-black/55 hover:text-black"
                }`}
              >
                Create Verified Account
              </button>
            </div>
          )}

          {notice && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-500/25 px-3.5 py-3 text-xs text-emerald-950 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          {error && (
            <div className="rounded-2xl bg-rose-50 border border-rose-500/25 px-3.5 py-3 text-xs text-rose-900 space-y-2">
              <div className="flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              {unverifiedLoginEmail && hasSupabaseConfig && (
                <div className="pl-6">
                  <button
                    type="button"
                    disabled={resendBusy || resendCooldown > 0}
                    onClick={() => handleResendVerification(unverifiedLoginEmail)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-950 disabled:opacity-50 px-3 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${resendBusy ? "animate-spin" : ""}`} />
                    {resendCooldown > 0
                      ? `Resend available in ${resendCooldown}s`
                      : resendBusy
                      ? "Sending…"
                      : "Resend Verification Email"}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* SIGN IN FORM */}
          {mode === "LOGIN" && (
            <div className="space-y-4">
              <div>
                <div className="ql-brand-tile mb-4 inline-flex items-center justify-center rounded-2xl bg-[#09090B] p-3 shadow-sm">
                  <QuadillarLogo size={48} mode="draw" className="text-white" strokeWidth={2.2} />
                </div>
                <h1 className="text-xl font-semibold tracking-tight">Sign in to Quadillar LiveView</h1>
                <p className="text-xs text-black/55 mt-1">
                  Access only the construction projects you own or are verified to collaborate on.
                </p>
              </div>

              {hasSupabaseConfig && (
                <>
                  <button
                    type="button"
                    disabled={googleBusy || busy}
                    onClick={handleGoogleSignIn}
                    className="w-full min-h-[46px] py-2.5 px-4 rounded-2xl bg-white hover:bg-[#F5F5F7] border border-black/15 disabled:opacity-50 text-[#1D1D1F] text-xs font-semibold flex items-center justify-center gap-2.5 cursor-pointer shadow-xs transition"
                  >
                    <GoogleIcon />
                    <span>{googleBusy ? "Connecting to Google…" : "Continue with Google"}</span>
                  </button>

                  <div className="relative flex items-center py-0.5">
                    <div className="flex-grow border-t border-black/10" />
                    <span className="shrink-0 mx-3 text-[11px] font-medium uppercase tracking-wider text-black/40">
                      or sign in with email
                    </span>
                    <div className="flex-grow border-t border-black/10" />
                  </div>
                </>
              )}

              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-black/35 absolute left-3.5 top-3" />
                      <input
                        required
                        type="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="name@company.com"
                        className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-sm min-h-[44px] focus:outline-none focus:border-black/40"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55">
                        Password
                      </label>
                      {hasSupabaseConfig && (
                        <button
                          type="button"
                          onClick={() => {
                            setForgotEmail(loginEmail);
                            setMode("FORGOT");
                            setError(null);
                            setNotice(null);
                          }}
                          className="text-[11px] font-medium text-black/55 hover:text-black underline underline-offset-2 cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-black/35 absolute left-3.5 top-3" />
                      <input
                        required
                        type="password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-sm min-h-[44px] focus:outline-none focus:border-black/40"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy || googleBusy}
                  className="w-full min-h-[46px] py-3 rounded-2xl bg-[#1D1D1F] hover:bg-black disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                >
                  {busy ? "Verifying Session…" : "Sign In"} <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}

          {/* CHECK YOUR EMAIL — VERIFICATION HOLDING SCREEN */}
          {mode === "VERIFY_EMAIL" && (
            <div className="space-y-5 py-2">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-500/25 text-emerald-700">
                <Mail className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl font-semibold tracking-tight">Verify your email address</h1>
                <p className="text-xs text-black/60 leading-relaxed">
                  We sent a verification link to{" "}
                  <strong className="text-[#1D1D1F] font-mono">{pendingVerifyEmail}</strong>. Open the link in your
                  inbox to activate your stakeholder profile and enter your workspace automatically.
                </p>
              </div>

              <div className="rounded-2xl bg-[#F5F5F7] border border-black/[0.06] p-3.5 text-[11px] text-black/65 space-y-1">
                <div className="font-semibold text-[#1D1D1F]">Didn't receive the email?</div>
                <p>Check your spam or promotions folder, or send a fresh link below.</p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  disabled={resendBusy || resendCooldown > 0 || !hasSupabaseConfig}
                  onClick={() => handleResendVerification(pendingVerifyEmail)}
                  className="flex-1 min-h-[46px] py-3 px-4 rounded-2xl bg-[#1D1D1F] hover:bg-black disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${resendBusy ? "animate-spin" : ""}`} />
                  {resendCooldown > 0
                    ? `Resend in ${resendCooldown}s`
                    : resendBusy
                    ? "Sending…"
                    : "Resend Verification Email"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginEmail(pendingVerifyEmail);
                    setMode("LOGIN");
                    setError(null);
                    setNotice(null);
                  }}
                  className="px-4 min-h-[46px] py-3 rounded-2xl bg-black/[0.05] hover:bg-black/[0.09] text-xs font-semibold cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>
            </div>
          )}

          {/* FORGOT PASSWORD FORM */}
          {mode === "FORGOT" && (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div>
                <h1 className="text-xl font-semibold tracking-tight">Reset your password</h1>
                <p className="text-xs text-black/55 mt-1">
                  Enter the email address associated with your account and we'll send a secure reset link.
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-black/35 absolute left-3.5 top-3" />
                  <input
                    required
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-sm min-h-[44px] focus:outline-none focus:border-black/40"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setMode("LOGIN");
                    setError(null);
                    setNotice(null);
                  }}
                  className="px-4 min-h-[46px] py-3 rounded-2xl bg-black/[0.05] hover:bg-black/[0.09] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 min-h-[46px] py-3 rounded-2xl bg-[#1D1D1F] hover:bg-black disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                >
                  {busy ? "Sending Reset Link…" : "Send Reset Link"} <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}

          {/* SET NEW PASSWORD FORM (?mode=reset AFTER RECOVERY CALLBACK) */}
          {mode === "RESET" && (
            <form onSubmit={handleCompletePasswordReset} className="space-y-4">
              <div>
                <h1 className="text-xl font-semibold tracking-tight">Set a new password</h1>
                <p className="text-xs text-black/55 mt-1">
                  Choose a strong password of at least 8 characters for your Quadillar LiveView account.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                    New Password (8+ chars)
                  </label>
                  <input
                    required
                    minLength={8}
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-sm min-h-[44px] focus:outline-none focus:border-black/40"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                    Confirm New Password
                  </label>
                  <input
                    required
                    minLength={8}
                    type="password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-sm min-h-[44px] focus:outline-none focus:border-black/40"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[46px] py-3 rounded-2xl bg-[#1D1D1F] hover:bg-black disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                {busy ? "Updating Password…" : "Save Password & Sign In"} <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* SIGNUP STEP 1 — IDENTITY & 29-DESIGNATION STAKEHOLDER DROPDOWN */}
          {mode === "SIGNUP" && signupStep === 1 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-xl font-semibold tracking-tight">
                    {oauthPending ? "Complete Your Stakeholder Profile" : "Stakeholder Identity & Role"}
                  </h1>
                  <p className="text-xs text-black/55 mt-1">
                    Step 1 of 2 — Your workspace, controls, and legal signing authority adapt strictly to your role.
                  </p>
                </div>
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-black/[0.05] text-black/70">
                  1 / 2
                </span>
              </div>

              {oauthPending ? (
                <div className="rounded-2xl bg-[#F5F5F7] border border-black/10 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <GoogleIcon />
                    <span className="truncate font-medium text-[#1D1D1F]">{oauthPending.email}</span>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSwitchOAuthAccount}
                    className="shrink-0 text-[11px] font-semibold text-black/60 hover:text-black underline underline-offset-2 cursor-pointer"
                  >
                    Switch account
                  </button>
                </div>
              ) : (
                hasSupabaseConfig && (
                  <>
                    <button
                      type="button"
                      disabled={googleBusy || busy}
                      onClick={handleGoogleSignIn}
                      className="w-full min-h-[46px] py-2.5 px-4 rounded-2xl bg-white hover:bg-[#F5F5F7] border border-black/15 disabled:opacity-50 text-[#1D1D1F] text-xs font-semibold flex items-center justify-center gap-2.5 cursor-pointer shadow-xs transition"
                    >
                      <GoogleIcon />
                      <span>{googleBusy ? "Connecting to Google…" : "Continue with Google"}</span>
                    </button>

                    <div className="relative flex items-center py-0.5">
                      <div className="flex-grow border-t border-black/10" />
                      <span className="shrink-0 mx-3 text-[11px] font-medium uppercase tracking-wider text-black/40">
                        or register with email
                      </span>
                      <div className="flex-grow border-t border-black/10" />
                    </div>
                  </>
                )
              )}

              <form onSubmit={handleContinueStep1} className="space-y-4">
                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                      Full Name
                    </label>
                    <input
                      required
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-sm min-h-[44px] focus:outline-none focus:border-black/40"
                    />
                  </div>

                  {!oauthPending && (
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                          Email Address
                        </label>
                        <input
                          required
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@firm.com"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-sm min-h-[44px] focus:outline-none focus:border-black/40"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                          Password (8+ chars)
                        </label>
                        <input
                          required
                          minLength={8}
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Create strong password"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-sm min-h-[44px] focus:outline-none focus:border-black/40"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                      Primary Stakeholder Designation (All Construction Disciplines)
                    </label>
                    <select
                      required
                      value={designationCode}
                      onChange={(e) => setDesignationCode(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-sm min-h-[44px] focus:outline-none focus:border-black/40"
                    >
                      <option value="">— Select your exact role in construction —</option>
                      {STAKEHOLDER_GROUPS.map((group) => (
                        <optgroup key={group} label={group}>
                          {STAKEHOLDER_DESIGNATIONS.filter((d) => d.group === group).map((d) => (
                            <option key={d.code} value={d.code}>
                              {d.label}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>

                  {/* Live Role Capability Preview */}
                  {selectedDesignation && (
                    <div className="rounded-2xl bg-[#F5F5F7] border border-black/[0.07] p-3.5 text-xs space-y-1">
                      <div className="font-semibold flex items-center gap-1.5 text-[#1D1D1F]">
                        <UserCheck className="w-4 h-4 text-emerald-600" />
                        {selectedDesignation.label}
                      </div>
                      <p className="text-black/65 leading-relaxed">{selectedDesignation.workspaceSummary}</p>
                      <div className="text-[11px] text-black/50 pt-1">
                        Authority Rail: <strong className="text-black/80">{selectedDesignation.mappedRole}</strong>
                        {selectedDesignation.credentialRequired
                          ? ` • Requires ${selectedDesignation.credentialLabel}`
                          : " • Fast Contact Verification"}
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[46px] py-3 rounded-2xl bg-[#1D1D1F] hover:bg-black text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                >
                  Continue to Contact & Credential Verification <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}

          {/* SIGNUP STEP 2 — CONTACT & ROLE CREDENTIAL VERIFICATION */}
          {mode === "SIGNUP" && signupStep === 2 && selectedDesignation && (
            <form onSubmit={handleCompleteSignup} className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-xl font-semibold tracking-tight">Contact & Credential Verification</h1>
                  <p className="text-xs text-black/55 mt-1">
                    Step 2 of 2 — Verifying <strong className="text-black/80">{selectedDesignation.label}</strong>
                  </p>
                </div>
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-500/12 text-emerald-800">
                  2 / 2
                </span>
              </div>

              <div className="space-y-3">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                      Mobile / WhatsApp Number
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-black/35 absolute left-3.5 top-3" />
                      <input
                        required
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 98XXXXXXXX"
                        className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-sm min-h-[44px] focus:outline-none focus:border-black/40"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                      City & State
                    </label>
                    <input
                      required
                      type="text"
                      value={cityState}
                      onChange={(e) => setCityState(e.target.value)}
                      placeholder="e.g. Lucknow, UP"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-sm min-h-[44px] focus:outline-none focus:border-black/40"
                    />
                  </div>
                </div>

                {selectedDesignation.requiresOrganization && (
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                      Firm / Company / Practice Name
                    </label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-black/35 absolute left-3.5 top-3" />
                      <input
                        required
                        type="text"
                        value={organizationName}
                        onChange={(e) => setOrganizationName(e.target.value)}
                        placeholder="Registered firm, studio, or agency name"
                        className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-sm min-h-[44px] focus:outline-none focus:border-black/40"
                      />
                    </div>
                  </div>
                )}

                {selectedDesignation.credentialLabel && (
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                      {selectedDesignation.credentialLabel}
                      {selectedDesignation.credentialRequired ? " *" : " (Optional)"}
                    </label>
                    <div className="relative">
                      <BadgeCheck className="w-4 h-4 text-black/35 absolute left-3.5 top-3" />
                      <input
                        required={selectedDesignation.credentialRequired}
                        type="text"
                        value={credentialNumber}
                        onChange={(e) => setCredentialNumber(e.target.value)}
                        placeholder={selectedDesignation.credentialPlaceholder}
                        className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#F5F5F7] border border-black/10 text-[16px] sm:text-sm font-mono min-h-[44px] focus:outline-none focus:border-black/40"
                      />
                    </div>
                  </div>
                )}

                <div className="rounded-2xl bg-emerald-50/75 border border-emerald-500/20 p-3 text-[11px] text-emerald-950 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span>
                    Your verified details stamp automatically onto every stage approval, fault pin, and BSA Section 63 inspection certificate you sign.
                  </span>
                </div>

                <label className="flex items-start gap-2.5 rounded-2xl border border-black/10 bg-black/[0.02] p-3 text-[11px] text-black/70 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    required
                    checked={acceptedLegal}
                    onChange={(e) => setAcceptedLegal(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-black/30 accent-[#1D1D1F] shrink-0 cursor-pointer"
                  />
                  <span>
                    I agree to the{" "}
                    <Link href="/terms" className="underline underline-offset-2 font-medium text-black hover:opacity-75">
                      Terms of Service
                    </Link>{" "}
                    and{" "}
                    <Link href="/privacy" className="underline underline-offset-2 font-medium text-black hover:opacity-75">
                      Privacy Policy
                    </Link>{" "}
                    (DPDP Act, 2023) and consent to essential workspace & audit-trail processing.
                  </span>
                </label>
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setSignupStep(1)}
                  className="px-4 min-h-[46px] py-3 rounded-2xl bg-black/[0.05] hover:bg-black/[0.09] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
                <button
                  type="submit"
                  disabled={busy || !acceptedLegal}
                  className="flex-1 min-h-[46px] py-3 rounded-2xl bg-[#1D1D1F] hover:bg-black disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {busy
                    ? oauthPending
                      ? "Activating Workspace…"
                      : "Creating Verified Profile…"
                    : oauthPending
                    ? "Activate Verified Profile & Enter Hub"
                    : hasSupabaseConfig
                    ? "Create Profile & Send Verification Email"
                    : "Complete Verification & Enter Hub"}
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-xs text-black/55">
          <Link href="/deck" className="hover:text-black underline underline-offset-4">Interactive Pitch Deck</Link>
          <span>•</span>
          <Link href="/manual" className="hover:text-black underline underline-offset-4">Operator Manual</Link>
          <span>•</span>
          <Link href="/changelog" className="hover:text-black underline underline-offset-4">Patch Notes & Roadmap</Link>
          <span>•</span>
          <a href={supportMailto("Workspace Access & Support")} className="hover:text-black underline underline-offset-4">Contact Support</a>
          <span>•</span>
          <Link href="/privacy" className="hover:text-black underline underline-offset-4">Privacy</Link>
          <span>•</span>
          <Link href="/terms" className="hover:text-black underline underline-offset-4">Terms</Link>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="max-w-5xl w-full mx-auto text-center text-[11px] text-black/40">
        Tenant-isolated workspaces (verified by automated negative-isolation tests) • Every workspace starts strictly empty until you initialize or join a project. • Support:{" "}
        <a href={supportMailto("Quadillar LiveView Support")} className="underline underline-offset-2 hover:text-black/75 font-mono">
          {SUPPORT_EMAIL}
        </a>
      </footer>
    </div>
  );
}
