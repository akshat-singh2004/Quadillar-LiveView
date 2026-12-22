"use client";

import Link from "next/link";
import { SUPPORT_EMAIL, supportMailto } from "@/lib/brand/contact";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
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
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import {
  findDesignation,
  STAKEHOLDER_DESIGNATIONS,
  STAKEHOLDER_GROUPS,
} from "@/lib/v2/stakeholderRegistry";

export default function LoginAndVerificationPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"LOGIN" | "SIGNUP">("LOGIN");
  const [signupStep, setSignupStep] = useState<1 | 2>(1);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingInvite, setPendingInvite] = useState<string | null>(null);

  // Login fields
  const [loginEmail, setLoginEmail] = useState<string>("");
  const [loginPassword, setLoginPassword] = useState<string>("");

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
    const params = new URLSearchParams(window.location.search);
    const inv = params.get("invite");
    if (inv) {
      setPendingInvite(inv);
      setMode("SIGNUP");
    }
  }, []);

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
    router.replace("/projects");
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v2/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "LOGIN",
          email: loginEmail.trim(),
          password: loginPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Sign-in failed.");
        return;
      }
      await completePostAuthRedirect();
    } finally {
      setBusy(false);
    }
  };

  const handleContinueStep1 = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (fullName.trim().length < 2) {
      setError("Enter your full legal name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    if (password.length < 8) {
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
    try {
      const res = await fetch("/api/v2/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SIGNUP",
          fullName: fullName.trim(),
          email: email.trim(),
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
        setError(json.error || "Could not create verified account.");
        return;
      }
      await completePostAuthRedirect();
    } finally {
      setBusy(false);
    }
  };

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
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#F5F5F7] border border-black/[0.05]">
            <button
              type="button"
              onClick={() => {
                setMode("LOGIN");
                setError(null);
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
                setError(null);
              }}
              className={`py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                mode === "SIGNUP" ? "bg-white text-[#1D1D1F] shadow-sm" : "text-black/55 hover:text-black"
              }`}
            >
              Create Verified Account
            </button>
          </div>

          {error && (
            <div className="rounded-2xl bg-rose-50 border border-rose-500/25 px-3.5 py-3 text-xs text-rose-900 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* SIGN IN FORM */}
          {mode === "LOGIN" && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <div className="mb-4 inline-flex items-center justify-center rounded-2xl bg-[#09090B] p-3 shadow-sm"><QuadillarLogo size={48} mode="draw" className="text-white" strokeWidth={2.2} /></div>
          <h1 className="text-xl font-semibold tracking-tight">Sign in to Quadillar LiveView</h1>
                <p className="text-xs text-black/55 mt-1">
                  Access only the construction projects you own or are verified to collaborate on.
                </p>
              </div>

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
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-black/55 mb-1">
                    Password
                  </label>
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
                disabled={busy}
                className="w-full min-h-[46px] py-3 rounded-2xl bg-[#1D1D1F] hover:bg-black disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                {busy ? "Verifying Session…" : "Sign In"} <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* SIGNUP STEP 1 — IDENTITY & 29-DESIGNATION STAKEHOLDER DROPDOWN */}
          {mode === "SIGNUP" && signupStep === 1 && (
            <form onSubmit={handleContinueStep1} className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-xl font-semibold tracking-tight">Stakeholder Identity & Role</h1>
                  <p className="text-xs text-black/55 mt-1">
                    Step 1 of 2 — Your workspace, controls, and legal signing authority adapt strictly to your role.
                  </p>
                </div>
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-black/[0.05] text-black/70">
                  1 / 2
                </span>
              </div>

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
                  {busy ? "Creating Verified Profile…" : "Complete Verification & Enter Hub"}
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
