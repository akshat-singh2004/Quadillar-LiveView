import type { Metadata } from "next";
import React from "react";
import Link from "next/link";
import { ArrowLeft, Mail, ShieldCheck } from "lucide-react";
import { QuadillarLogo } from "@/components/brand/QuadillarLogo";
import { SUPPORT_EMAIL, supportMailto } from "@/lib/brand/contact";

export const metadata: Metadata = {
  title: "Privacy & Cookie Policy",
  description:
    "How Quadillar ConTech Pvt. Ltd. handles personal data, essential cookies, tenant isolation, and DPDP Act 2023 rights on Quadillar LiveView.",
};

export default function PrivacyPolicyPage() {
  return (
    <div className="ql-mkt-root min-h-[100dvh] antialiased">
      <header className="sticky top-0 z-30 ql-mkt-nav-solid ql-mkt-border-b">
        <div className="max-w-4xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/sandbox" className="flex items-center gap-2.5 group">
            <span className="ql-brand-tile inline-flex h-9 w-9 items-center justify-center rounded-xl border">
              <QuadillarLogo size={26} mode="mark" />
            </span>
            <span className="ql-mkt-ink text-sm font-semibold tracking-tight">
              Quadillar LiveView
            </span>
          </Link>
          <div className="flex items-center gap-3 text-xs">
            <Link href="/terms" className="ql-mkt-nav-link">
              Terms of Service
            </Link>
            <Link
              href="/sandbox"
              className="ql-mkt-btn-secondary inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-medium"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-4xl mx-auto px-4 sm:px-8 py-12 sm:py-16 space-y-8">
        <div className="space-y-3">
          <div className="ql-mkt-muted inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.2em]">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            Legal & Data Governance • DPDP Act, 2023
          </div>
          <h1 className="ql-mkt-ink text-3xl sm:text-4xl font-semibold tracking-[-0.03em]">
            Privacy & Cookie Policy
          </h1>
          <p className="ql-mkt-muted text-sm">
            Effective Date: December 2026 • Data Fiduciary: Quadillar ConTech Pvt. Ltd. (CIN:
            U43299UP2026PTC247112), Lucknow, Uttar Pradesh, India.
          </p>
        </div>

        <div className="ql-mkt-card rounded-3xl border p-6 sm:p-10 space-y-8 text-sm leading-relaxed">
          <section className="space-y-2.5">
            <h2 className="ql-mkt-ink text-lg font-semibold">1. Data Minimization & Scope</h2>
            <p className="ql-mkt-muted">
              Quadillar ConTech Pvt. Ltd. (“Quadillar”) collects only the minimum
              information strictly required to provision tenant-isolated construction governance
              workspaces, authenticate role-based access (RBAC), and generate tamper-evident
              engineering and commercial audit trails (including cryptographic hashes and
              user-attributed sign-offs).
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="ql-mkt-ink text-lg font-semibold">2. Information We Process</h2>
            <ul className="ql-mkt-muted list-disc pl-5 space-y-1.5">
              <li>
                <strong className="ql-mkt-ink">Account & Role Profile:</strong> Name, work
                email, organization, designation, and optional professional registration identifiers
                submitted during onboarding.
              </li>
              <li>
                <strong className="ql-mkt-ink">Project Governance Artifacts:</strong> Drawings,
                measurement entries, inspection logs, site photos, and voice notes uploaded by
                authorized workspace members within their isolated tenant.
              </li>
              <li>
                <strong className="ql-mkt-ink">Privacy-First Telemetry:</strong> Aggregated,
                cookie-free page performance and error diagnostics used strictly to keep the
                platform reliable. We do not sell personal data or deploy third-party advertising
                trackers.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="ql-mkt-ink text-lg font-semibold">
              3. Strictly Essential Cookies & Local Storage
            </h2>
            <p className="ql-mkt-muted">
              Quadillar LiveView uses strictly necessary session cookies for authenticated
              workspaces and browser local storage for interface preferences (such as Light/Dark
              theme selection and offline field queue resilience). Because we do not use
              cross-site marketing or behavioral tracking cookies, no invasive advertising trackers
              are loaded.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="ql-mkt-ink text-lg font-semibold">
              4. Tenant Isolation & Security Controls
            </h2>
            <p className="ql-mkt-muted">
              Every production workspace is logically isolated at the database layer using
              row-level access policies and starts strictly empty until an organization initializes
              or joins a project. Interactive demo sandboxes run in isolated ephemeral environments
              and do not mix with production tenant records.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="ql-mkt-ink text-lg font-semibold">
              5. Your Rights Under India's DPDP Act, 2023
            </h2>
            <p className="ql-mkt-muted">
              As a Data Principal, you have the right to request confirmation and access to your
              personal data, seek correction or completion of inaccurate profile records, withdraw
              consent where applicable, and request erasure of personal account data (subject to
              statutory retention obligations for sealed commercial and safety records).
            </p>
          </section>

          <section className="pt-4 ql-mkt-border-t space-y-2">
            <h2 className="ql-mkt-ink text-base font-semibold">
              6. Data Protection & Grievance Contact
            </h2>
            <p className="ql-mkt-muted">
              For privacy inquiries, data access/deletion requests, or grievance redressal, write to
              us directly:
            </p>
            <a
              href={supportMailto("Privacy / DPDP Request — Quadillar LiveView")}
              className="ql-mkt-btn-secondary inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-mono"
            >
              <Mail className="h-3.5 w-3.5" /> {SUPPORT_EMAIL}
            </a>
          </section>
        </div>
      </main>
    </div>
  );
}
